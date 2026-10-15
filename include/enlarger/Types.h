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
constexpr std::uint32_t kMinExposureMs = 100;
constexpr std::uint32_t kMaxExposureMs = 5'999'900;

struct RgbLevels {
  std::uint8_t red = 0;
  std::uint8_t green = 0;
  std::uint8_t blue = 0;
};

inline bool operator==(const RgbLevels& lhs, const RgbLevels& rhs) {
  return lhs.red == rhs.red && lhs.green == rhs.green && lhs.blue == rhs.blue;
}

struct WorkingSettings {
  RgbLevels rgb{100, 100, 100};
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
  return settings.rgb.red <= 100 && settings.rgb.green <= 100 &&
         settings.rgb.blue <= 100 && settings.exposureMs >= kMinExposureMs &&
         settings.exposureMs <= kMaxExposureMs;
}

inline WorkingSettings scaledForExposure(const WorkingSettings& settings) {
  const unsigned brightest =
      std::max({settings.rgb.red, settings.rgb.green, settings.rgb.blue});
  if (brightest == 0 || !settings.compensate) {
    return settings;
  }
  const auto scale = [brightest](std::uint8_t level) {
    return static_cast<std::uint8_t>((level * 100u + brightest / 2) / brightest);
  };
  const RgbLevels levels{scale(settings.rgb.red), scale(settings.rgb.green),
                         scale(settings.rgb.blue)};
  const auto atLeastOne = [](std::uint8_t level) {
    return static_cast<double>(std::max<std::uint8_t>(level, 1));
  };
  const double geometricMean =
      std::cbrt(atLeastOne(levels.red) * atLeastOne(levels.green) * atLeastOne(levels.blue));
  const double exposureMs = std::round(settings.exposureMs * 100.0 / geometricMean);
  return {levels,
          static_cast<std::uint32_t>(
              std::min(exposureMs, static_cast<double>(kMaxExposureMs))),
          true};
}

inline bool validPresetName(const std::string& name) {
  return !name.empty() && name.size() <= kMaxPresetNameLength;
}

}  // namespace enlarger
