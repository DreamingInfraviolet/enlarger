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
};

inline bool operator==(const WorkingSettings& lhs, const WorkingSettings& rhs) {
  return lhs.rgb == rhs.rgb && lhs.exposureMs == rhs.exposureMs &&
         lhs.compensate == rhs.compensate;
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
         settings.exposureMs <= kMaxExposureMs;
}

inline WorkingSettings scaledForExposure(const WorkingSettings& settings) {
  const unsigned brightest =
      std::max({settings.rgb.red, settings.rgb.green, settings.rgb.blue});
  if (brightest == 0 || !settings.compensate) {
    return settings;
  }
  const auto scale = [brightest](std::uint16_t level) {
    return static_cast<std::uint16_t>(
        (static_cast<std::uint32_t>(level) * kPwmMaximum + brightest / 2) /
        brightest);
  };
  const RgbLevels levels{scale(settings.rgb.red), scale(settings.rgb.green),
                         scale(settings.rgb.blue)};
  const auto atLeastOne = [](std::uint16_t level) {
    return static_cast<double>(std::max<std::uint16_t>(level, 1));
  };
  const double geometricMean =
      std::cbrt(atLeastOne(levels.red) * atLeastOne(levels.green) * atLeastOne(levels.blue));
  const double exposureMs = std::round(
      static_cast<double>(settings.exposureMs) * kPwmMaximum / geometricMean);
  return {levels,
          static_cast<std::uint32_t>(
              std::min(exposureMs, static_cast<double>(kMaxExposureMs))),
          true};
}

inline bool validPresetName(const std::string& name) {
  return !name.empty() && name.size() <= kMaxPresetNameLength;
}

}  // namespace enlarger
