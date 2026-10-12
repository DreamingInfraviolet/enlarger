#pragma once

#include <array>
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
};

inline bool operator==(const WorkingSettings& lhs, const WorkingSettings& rhs) {
  return lhs.rgb == rhs.rgb && lhs.exposureMs == rhs.exposureMs;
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

inline bool validPresetName(const std::string& name) {
  return !name.empty() && name.size() <= kMaxPresetNameLength;
}

}  // namespace enlarger
