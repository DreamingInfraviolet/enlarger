#include "enlarger/ApiRouter.h"
#include "enlarger/EnlargerController.h"
#include "enlarger/HttpProtocol.h"
#include "enlarger/InMemoryStore.h"
#include "enlarger/WebAssets.h"

#include <cstdlib>
#include <iostream>
#include <string>

namespace {

using namespace enlarger;

constexpr RgbLevels rgbPercent(unsigned red, unsigned green, unsigned blue) {
  return {pwmFromPercent(red), pwmFromPercent(green), pwmFromPercent(blue)};
}

class FakeClock final : public IClock {
 public:
  std::uint32_t nowMs() const override { return now_; }
  void advance(std::uint32_t milliseconds) { now_ += milliseconds; }

 private:
  std::uint32_t now_ = 0;
};

class FakeLight final : public ILightOutput {
 public:
  void set(const RgbLevels& levels) override {
    current = levels;
    ++writes;
  }
  bool armAutoOff(std::uint32_t durationMs) override {
    armedForMs = durationMs;
    return armSucceeds;
  }
  void disarmAutoOff() override { armedForMs = 0; }

  RgbLevels current{};
  int writes = 0;
  std::uint32_t armedForMs = 0;
  bool armSucceeds = true;
};

int failures = 0;

void check(bool condition, const char* expression, int line) {
  if (!condition) {
    std::cerr << "FAIL line " << line << ": " << expression << '\n';
    ++failures;
  }
}

#define CHECK(expression) check((expression), #expression, __LINE__)

void controllerRunsTimedExposure() {
  FakeClock clock;
  FakeLight light;
  InMemoryStore store;
  EnlargerController controller(light, store, clock);

  CHECK(controller.setWorking({rgbPercent(25, 50, 75), 1500}));
  CHECK(controller.startExposure());
  CHECK(controller.mode() == OperatingMode::Exposing);
  CHECK((light.current == RgbLevels{1365, 2731, kPwmMaximum}));
  CHECK(light.armedForMs == 2476);

  clock.advance(2475);
  controller.tick();
  CHECK(controller.mode() == OperatingMode::Exposing);

  CHECK(controller.setWorking({rgbPercent(1, 2, 3), 4000}));
  CHECK((light.current == RgbLevels{1365, 2731, kPwmMaximum}));
  CHECK(controller.exposureTotalMs() == 2476);

  clock.advance(1);
  controller.tick();
  CHECK(controller.mode() == OperatingMode::Idle);
  CHECK(light.current == RgbLevels{});
  CHECK(light.armedForMs == 0);
}

void pwmConversionUsesTheFullTwelveBitRange() {
  CHECK(pwmFromPercent(0) == 0);
  CHECK(pwmFromPercent(1) == 41);
  CHECK(pwmFromPercent(50) == 2048);
  CHECK(pwmFromPercent(100) == kPwmMaximum);
}

void controllerLoadsStoredWorkingSettings() {
  FakeClock clock;
  FakeLight light;
  InMemoryStore store;
  const WorkingSettings stored{rgbPercent(11, 22, 33), 1234, false};
  CHECK(store.saveWorking(stored));

  EnlargerController controller(light, store, clock);
  CHECK(controller.working() == stored);
  CHECK(controller.mode() == OperatingMode::Idle);
  CHECK(light.current == RgbLevels{});
}

void cancellationStopsExposureImmediately() {
  FakeClock clock;
  FakeLight light;
  InMemoryStore store;
  EnlargerController controller(light, store, clock);

  CHECK(controller.setWorking({rgbPercent(10, 20, 30), 5000, false}));
  CHECK(controller.startExposure());
  clock.advance(1250);
  CHECK(controller.remainingMs() == 3750);
  controller.cancel();
  CHECK(controller.mode() == OperatingMode::Idle);
  CHECK(controller.remainingMs() == 0);
  CHECK(controller.exposureTotalMs() == 0);
  CHECK(light.current == RgbLevels{});
  CHECK(light.armedForMs == 0);
}

void exposureFailsSafeWhenHardwareGuardCannotArm() {
  FakeClock clock;
  FakeLight light;
  light.armSucceeds = false;
  InMemoryStore store;
  EnlargerController controller(light, store, clock);

  CHECK(!controller.startExposure());
  CHECK(controller.mode() == OperatingMode::Idle);
  CHECK(light.current == RgbLevels{});
}

void alignmentOverridesAndRestoresSafety() {
  FakeClock clock;
  FakeLight light;
  InMemoryStore store;
  EnlargerController controller(light, store, clock);

  CHECK(controller.startAlignment());
  CHECK(controller.mode() == OperatingMode::Alignment);
  CHECK((light.current == RgbLevels{kPwmMaximum, kPwmMaximum, kPwmMaximum}));
  controller.cancel();
  CHECK(controller.mode() == OperatingMode::Idle);
  CHECK(light.current == RgbLevels{});
}

void operatingModesReplaceEachOtherSafely() {
  FakeClock clock;
  FakeLight light;
  InMemoryStore store;
  EnlargerController controller(light, store, clock);

  CHECK(controller.setWorking({rgbPercent(20, 30, 40), 1000}));
  CHECK(controller.startExposure());
  CHECK(controller.startAlignment());
  CHECK(controller.mode() == OperatingMode::Alignment);
  CHECK((light.current == RgbLevels{kPwmMaximum, kPwmMaximum, kPwmMaximum}));
  clock.advance(2000);
  controller.tick();
  CHECK(controller.mode() == OperatingMode::Alignment);

  CHECK(controller.startExposure());
  CHECK(controller.mode() == OperatingMode::Exposing);
  CHECK((light.current == RgbLevels{2048, 3073, kPwmMaximum}));
}

void dimmingAllChannelsEquallyDoesNotChangeExposure() {
  const auto scaled = scaledForExposure({rgbPercent(50, 50, 50), 1500});
  CHECK((scaled.rgb == RgbLevels{kPwmMaximum, kPwmMaximum, kPwmMaximum}));
  CHECK(scaled.exposureMs == 1500);
  CHECK(scaledForExposure({{0, 0, 0}, 1500}).exposureMs == 1500);
}

void masterBrightnessScalesAllChannelsAfterCompensation() {
  const auto uncompensated =
      scaledForExposure({rgbPercent(100, 50, 25), 2000, false, 10});
  CHECK((uncompensated.rgb == RgbLevels{410, 205, 102}));
  CHECK(uncompensated.exposureMs == 2000);
  CHECK(uncompensated.brightnessPercent == 10);

  const auto compensated =
      scaledForExposure({rgbPercent(25, 50, 75), 1500, true, 20});
  CHECK((compensated.rgb == RgbLevels{273, 546, 819}));
  CHECK(compensated.exposureMs == 2476);
  CHECK(compensated.brightnessPercent == 20);
}

void uncompensatedExposureRunsAsSet() {
  const WorkingSettings settings{rgbPercent(100, 20, 12), 1000, false};
  const auto scaled = scaledForExposure(settings);
  CHECK(scaled == settings);
}

void compensatedExposureClampsAtMaximumWithoutOverflow() {
  const auto scaled =
      scaledForExposure({{1, 1, kPwmMaximum}, kMaxExposureMs, true});
  CHECK(scaled.exposureMs == kMaxExposureMs);
}

void presetsRoundTripIntoWorkingSettings() {
  FakeClock clock;
  FakeLight light;
  InMemoryStore store;
  EnlargerController controller(light, store, clock);

  const WorkingSettings portrait{rgbPercent(12, 34, 56), 8200, true, 37};
  CHECK(controller.setWorking(portrait));
  CHECK(controller.savePreset(2, "Portrait 8x10", FilmFormat::ThirtyFiveMm));
  CHECK(controller.setWorking({rgbPercent(1, 2, 3), 1000}));
  CHECK(controller.loadPreset(2));
  CHECK(controller.working() == portrait);
  CHECK(controller.preset(2).has_value());
  CHECK(controller.preset(2)->name == "Portrait 8x10");
}

void presetsDeleteAndRejectMissingSlots() {
  FakeClock clock;
  FakeLight light;
  InMemoryStore store;
  EnlargerController controller(light, store, clock);

  CHECK(controller.savePreset(0, "Temporary", FilmFormat::OneTwenty));
  CHECK(controller.preset(0).has_value());
  CHECK(controller.deletePreset(0));
  CHECK(!controller.preset(0).has_value());
  CHECK(!controller.loadPreset(0));
  CHECK(!controller.deletePreset(kPresetCount));
  CHECK(!controller.preset(kPresetCount).has_value());
}

void rejectsOutOfRangeSettings() {
  FakeClock clock;
  FakeLight light;
  InMemoryStore store;
  EnlargerController controller(light, store, clock);

  CHECK(!controller.setWorking({{static_cast<std::uint16_t>(kPwmMaximum + 1), 0, 0},
                                1000}));
  CHECK(!controller.setWorking({{1, 2, 3}, 0}));
  CHECK(!controller.setWorking({{1, 2, 3}, 1000, true, 0}));
  CHECK(!controller.setWorking({{1, 2, 3}, 1000, true, 101}));
  CHECK(controller.setWorking({{1, 2, 3}, 1}));
  CHECK(!controller.savePreset(kPresetCount, "No slot", FilmFormat::OneTwenty));
  CHECK(!controller.savePreset(0, "", FilmFormat::OneTwenty));
}

void workingSettingsPersistAfterQuietPeriod() {
  FakeClock clock;
  FakeLight light;
  InMemoryStore store;
  EnlargerController controller(light, store, clock);
  const WorkingSettings settings{rgbPercent(9, 8, 7), 3200};

  CHECK(controller.setWorking(settings));
  clock.advance(1999);
  controller.tick();
  WorkingSettings stored;
  CHECK(!store.loadWorking(stored));

  clock.advance(1);
  controller.tick();
  CHECK(store.loadWorking(stored));
  CHECK(stored == settings);
}

void modeStartPersistsPendingWorkingSettings() {
  FakeClock clock;
  FakeLight light;
  InMemoryStore store;
  EnlargerController controller(light, store, clock);
  const WorkingSettings settings{rgbPercent(17, 18, 19), 4200};

  CHECK(controller.setWorking(settings));
  CHECK(controller.startAlignment());
  WorkingSettings stored;
  CHECK(store.loadWorking(stored));
  CHECK(stored == settings);
}

void apiControlsDeviceAndSerializesState() {
  FakeClock clock;
  FakeLight light;
  InMemoryStore store;
  EnlargerController controller(light, store, clock);
  ApiRouter api(controller);

  auto response = api.handle({"PUT", "/api/settings",
                              "red=55&green=2048&blue=4095&exposureMs=1", true});
  CHECK(response.status == 200);
  CHECK((controller.working() == WorkingSettings{{55, 2048, 4095}, 1}));

  response = api.handle({"PUT", "/api/settings",
                         "red=55&green=2048&blue=4095&exposureMs=1&compensate=0&brightness=23",
                         true});
  CHECK(response.status == 200);
  CHECK((controller.working() ==
         WorkingSettings{{55, 2048, 4095}, 1, false, 23}));
  CHECK(response.body.find("\"compensate\":false") != std::string::npos);
  CHECK(response.body.find("\"brightness\":23") != std::string::npos);
  CHECK(response.body.find("\"red\":55") != std::string::npos);

  response = api.handle({"POST", "/api/alignment/start", "", true});
  CHECK(response.status == 200);
  CHECK((light.current == RgbLevels{kPwmMaximum, kPwmMaximum, kPwmMaximum}));

  response = api.handle({"PUT", "/api/presets/0", "name=Fine+print&format=120", true});
  CHECK(response.status == 200);
  CHECK(response.body.find("Fine print") != std::string::npos);

  response = api.handle({"GET", "/api/state", ""});
  CHECK(response.status == 200);
  CHECK(response.contentType == "application/json; charset=utf-8");
  CHECK(response.body.find("\"mode\":\"alignment\"") != std::string::npos);
}

void apiRunsExposureAndPresetLifecycles() {
  FakeClock clock;
  FakeLight light;
  InMemoryStore store;
  EnlargerController controller(light, store, clock);
  ApiRouter api(controller);

  auto response = api.handle({"PUT", "/api/settings",
                              "red=41&green=819&blue=4095&exposureMs=25&compensate=0",
                              true});
  CHECK(response.status == 200);
  response = api.handle({"POST", "/api/exposure/start", "", true});
  CHECK(response.status == 200);
  CHECK(response.body.find("\"mode\":\"exposing\"") != std::string::npos);
  CHECK(response.body.find("\"exposureTotalMs\":25") != std::string::npos);
  CHECK(light.armedForMs == 25);
  response = api.handle({"POST", "/api/exposure/cancel", "", true});
  CHECK(response.status == 200);
  CHECK(controller.mode() == OperatingMode::Idle);
  CHECK(light.current == RgbLevels{});

  response = api.handle({"PUT", "/api/presets/3",
                         "name=Grade+2%2Bwarm&format=35mm", true});
  CHECK(response.status == 200);
  CHECK(controller.preset(3).has_value());
  CHECK(controller.preset(3)->name == "Grade 2+warm");
  CHECK(api.handle({"PUT", "/api/settings",
                    "red=1&green=2&blue=3&exposureMs=10&compensate=1", true})
            .status == 200);
  CHECK(api.handle({"POST", "/api/presets/3/load", "", true}).status == 200);
  CHECK(controller.working().rgb.red == 41);
  CHECK(controller.working().exposureMs == 25);
  CHECK(!controller.working().compensate);
  CHECK(api.handle({"DELETE", "/api/presets/3", "", true}).status == 200);
  CHECK(api.handle({"POST", "/api/presets/3/load", "", true}).status == 404);

  CHECK(api.handle({"POST", "/api/alignment/start", "", true}).status == 200);
  CHECK(controller.mode() == OperatingMode::Alignment);
  CHECK(api.handle({"POST", "/api/alignment/cancel", "", true}).status == 200);
  CHECK(controller.mode() == OperatingMode::Idle);
}

void apiServesTheEmbeddedUiWithoutCopyingIt() {
  FakeClock clock;
  FakeLight light;
  InMemoryStore store;
  EnlargerController controller(light, store, clock);
  ApiRouter api(controller);

  const auto response = api.handle({"GET", "/", ""});
  CHECK(response.status == 200);
  CHECK(response.contentType == "text/html; charset=utf-8");
  CHECK(response.staticBody != nullptr);
  CHECK(response.staticBodySize == web::kIndexHtmlSize);
  CHECK(response.data() == reinterpret_cast<const char*>(web::kIndexHtml));
  CHECK(!response.gzip);
}

void apiRejectsMalformedInput() {
  FakeClock clock;
  FakeLight light;
  InMemoryStore store;
  EnlargerController controller(light, store, clock);
  ApiRouter api(controller);

  CHECK(api.handle({"PUT", "/api/settings", "red=broken", true}).status == 400);
  CHECK(api.handle({"PUT", "/api/settings",
                    "red=4096&green=0&blue=0&exposureMs=1", true}).status == 400);
  CHECK(api.handle({"PUT", "/api/settings",
                    "red=1&green=2&blue=3&exposureMs=0", true}).status == 400);
  CHECK(api.handle({"PUT", "/api/settings",
                    "red=1&green=2&blue=3&exposureMs=6000000", true}).status == 400);
  CHECK(api.handle({"PUT", "/api/settings",
                    "red=1&green=2&blue=3&exposureMs=1&compensate=2", true})
            .status == 400);
  CHECK(api.handle({"PUT", "/api/settings",
                    "red=1&green=2&blue=3&exposureMs=1&brightness=0", true})
            .status == 400);
  CHECK(api.handle({"PUT", "/api/settings",
                    "red=1&green=2&blue=3&exposureMs=1&brightness=101", true})
            .status == 400);
  CHECK(api.handle({"PUT", "/api/settings",
                    "red=1&green=2&exposureMs=1", true}).status == 400);
  CHECK(api.handle({"PUT", "/api/presets/0", "name=Bad&format=large", true})
            .status == 400);
  CHECK(api.handle({"PUT", "/api/presets/0",
                    "name=1234567890123456789012345&format=120", true})
            .status == 400);
  CHECK(api.handle({"POST", "/api/presets/42/load", "", true}).status == 404);
  CHECK(api.handle({"GET", "/not-here", ""}).status == 404);
  CHECK(api.handle({"POST", "/api/alignment/start", ""}).status == 403);
}

void httpParserEnforcesFramingAndControlHeader() {
  HttpRequest request;
  const std::string complete =
      "PUT /api/settings?ignored=1 HTTP/1.1\r\n"
      "Host: localhost\r\n"
      "x-enlarger-request: 1\r\n"
      "Content-Length: 3\r\n\r\na=1";
  CHECK(parseHttpRequest(complete, 2048, request) == HttpParseStatus::Complete);
  CHECK(request.path == "/api/settings");
  CHECK(request.body == "a=1");
  CHECK(request.trustedClient);

  CHECK(parseHttpRequest(complete.substr(0, complete.size() - 1), 2048, request) ==
        HttpParseStatus::Incomplete);
  const std::string duplicateLength =
      "POST /api/cancel HTTP/1.1\r\nContent-Length: 0\r\n"
      "Content-Length: 0\r\n\r\n";
  CHECK(parseHttpRequest(duplicateLength, 2048, request) == HttpParseStatus::Invalid);

  const std::string nonNumericLength =
      "POST /api/cancel HTTP/1.1\r\nContent-Length: nope\r\n\r\n";
  CHECK(parseHttpRequest(nonNumericLength, 2048, request) == HttpParseStatus::Invalid);
  const std::string missingSeparator =
      "GET /api/state HTTP/1.1\r\nBroken header\r\n\r\n";
  CHECK(parseHttpRequest(missingSeparator, 2048, request) == HttpParseStatus::Invalid);
  const std::string hugeLength =
      "POST /api/cancel HTTP/1.1\r\nContent-Length: 999999999999999999999999\r\n\r\n";
  CHECK(parseHttpRequest(hugeLength, 2048, request) == HttpParseStatus::Invalid);
  const std::string badProtocol = "GET /api/state NOPE\r\n\r\n";
  CHECK(parseHttpRequest(badProtocol, 2048, request) == HttpParseStatus::Invalid);
  CHECK(parseHttpRequest(std::string(2049, 'x'), 2048, request) ==
        HttpParseStatus::Invalid);
}

void webUiKeepsOfflineDraftsAndPhoneLocalHistory() {
  const std::string html(web::kIndexHtml, web::kIndexHtmlSize);
  CHECK(!web::kIndexHtmlGzip);
  CHECK(html.find("enlarger-settings-draft-v1") != std::string::npos);
  CHECK(html.find("enlarger-exposure-history-v1") != std::string::npos);
  CHECK(html.find("enlarger-test-v1") != std::string::npos);
  CHECK(html.find("Exposure history") != std::string::npos);
  CHECK(html.find("Optional note") != std::string::npos);
  CHECK(html.find("History settings restored") != std::string::npos);
  CHECK(html.find("Delete history entry") != std::string::npos);
  CHECK(html.find("id=\"lock\"") != std::string::npos);
  CHECK(html.find("id=\"lightBrightness\"") != std::string::npos);
  CHECK(html.find("data-fine=\"red\"") != std::string::npos);
  CHECK(html.find("data-nudge") == std::string::npos);
  CHECK(html.find("id=\"testSection\"") != std::string::npos);
  CHECK(html.find("What changes?") != std::string::npos);
  CHECK(html.find("Move time · seconds") != std::string::npos);
  CHECK(html.find("data-test-vary=\"red\"") != std::string::npos);
  CHECK(html.find("testSetting(value,index)") != std::string::npos);
  CHECK(html.find("toFixed(2)") != std::string::npos);
  CHECK(html.find("navigator.wakeLock") != std::string::npos);

  const HttpResponse compressed{200, "text/html", "", "x", 1, true};
  CHECK(formatHttpResponseHeaders(compressed).find("Content-Encoding: gzip") !=
        std::string::npos);
}

}  // namespace

int main() {
  controllerRunsTimedExposure();
  pwmConversionUsesTheFullTwelveBitRange();
  controllerLoadsStoredWorkingSettings();
  cancellationStopsExposureImmediately();
  exposureFailsSafeWhenHardwareGuardCannotArm();
  alignmentOverridesAndRestoresSafety();
  operatingModesReplaceEachOtherSafely();
  dimmingAllChannelsEquallyDoesNotChangeExposure();
  masterBrightnessScalesAllChannelsAfterCompensation();
  uncompensatedExposureRunsAsSet();
  compensatedExposureClampsAtMaximumWithoutOverflow();
  presetsRoundTripIntoWorkingSettings();
  presetsDeleteAndRejectMissingSlots();
  rejectsOutOfRangeSettings();
  workingSettingsPersistAfterQuietPeriod();
  modeStartPersistsPendingWorkingSettings();
  apiControlsDeviceAndSerializesState();
  apiRunsExposureAndPresetLifecycles();
  apiServesTheEmbeddedUiWithoutCopyingIt();
  apiRejectsMalformedInput();
  httpParserEnforcesFramingAndControlHeader();
  webUiKeepsOfflineDraftsAndPhoneLocalHistory();

  if (failures == 0) {
    std::cout << "All tests passed\n";
    return EXIT_SUCCESS;
  }
  std::cerr << failures << " test(s) failed\n";
  return EXIT_FAILURE;
}
