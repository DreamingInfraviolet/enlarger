#pragma once

#include <algorithm>
#include <array>
#include <cmath>
#include <cstddef>
#include <cstdint>
#include <optional>
#include <string>

namespace enlarger {

constexpr std::size_t kPresetCount = 8;
constexpr std::size_t kMaxPresetNameLength = 24;
constexpr std::uint16_t kPwmMaximum = 4095;
constexpr std::uint32_t kMinExposureMs = 1;
constexpr std::uint32_t kMaxExposureMs = 5'999'900;

constexpr std::uint16_t pwmFromPercent(unsigned percent) {
  return static_cast<std::uint16_t>((percent * kPwmMaximum + 50u) / 100u);
}

struct RgbLevels {
  std::uint16_t red = 0;
  std::uint16_t green = 0;
  std::uint16_t blue = 0;
};

inline bool operator==(const RgbLevels& lhs, const RgbLevels& rhs) {
  return lhs.red == rhs.red && lhs.green == rhs.green && lhs.blue == rhs.blue;
}

struct WorkingSettings {
  RgbLevels rgb{kPwmMaximum, kPwmMaximum, kPwmMaximum};
  std::uint32_t exposureMs = 10'000;
  bool compensate = true;
  std::uint8_t brightnessPercent = 100;
};

inline bool operator==(const WorkingSettings& lhs, const WorkingSettings& rhs) {
  return lhs.rgb == rhs.rgb && lhs.exposureMs == rhs.exposureMs &&
         lhs.compensate == rhs.compensate &&
         lhs.brightnessPercent == rhs.brightnessPercent;
}

enum class FilmFormat : std::uint8_t {
  ThirtyFiveMm = 0,
  OneTwenty = 1,
};

struct Preset {
  std::string name;
  FilmFormat format = FilmFormat::ThirtyFiveMm;
  WorkingSettings settings;
};

enum class OperatingMode : std::uint8_t {
  Idle,
  Exposing,
  Alignment,
};

inline bool valid(const WorkingSettings& settings) {
  return settings.rgb.red <= kPwmMaximum && settings.rgb.green <= kPwmMaximum &&
         settings.rgb.blue <= kPwmMaximum && settings.exposureMs >= kMinExposureMs &&
         settings.exposureMs <= kMaxExposureMs &&
         settings.brightnessPercent >= 1 && settings.brightnessPercent <= 100;
}

inline WorkingSettings scaledForExposure(const WorkingSettings& settings) {
  WorkingSettings scaled = settings;
  const unsigned brightest =
      std::max({settings.rgb.red, settings.rgb.green, settings.rgb.blue});
  if (brightest != 0 && settings.compensate) {
    const auto compensate = [brightest](std::uint16_t level) {
      return static_cast<std::uint16_t>(
          (static_cast<std::uint32_t>(level) * kPwmMaximum + brightest / 2) /
          brightest);
    };
    scaled.rgb = {compensate(settings.rgb.red), compensate(settings.rgb.green),
                  compensate(settings.rgb.blue)};
    const auto atLeastOne = [](std::uint16_t level) {
      return static_cast<double>(std::max<std::uint16_t>(level, 1));
    };
    const double geometricMean =
        std::cbrt(atLeastOne(scaled.rgb.red) * atLeastOne(scaled.rgb.green) *
                  atLeastOne(scaled.rgb.blue));
    const double exposureMs = std::round(
        static_cast<double>(settings.exposureMs) * kPwmMaximum / geometricMean);
    scaled.exposureMs = static_cast<std::uint32_t>(
        std::min(exposureMs, static_cast<double>(kMaxExposureMs)));
  }
  const auto dim = [&settings](std::uint16_t level) {
    return static_cast<std::uint16_t>(
        (static_cast<std::uint32_t>(level) * settings.brightnessPercent + 50u) /
        100u);
  };
  scaled.rgb = {dim(scaled.rgb.red), dim(scaled.rgb.green), dim(scaled.rgb.blue)};
  return scaled;
}

inline bool validPresetName(const std::string& name) {
  return !name.empty() && name.size() <= kMaxPresetNameLength;
}

}  // namespace enlarger
