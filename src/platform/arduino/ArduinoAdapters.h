#pragma once

#include "enlarger/Interfaces.h"

#include <Arduino.h>
#include <FspTimer.h>

namespace enlarger::arduino {

class MillisClock final : public IClock {
 public:
  std::uint32_t nowMs() const override { return millis(); }
};

class PwmLightOutput final : public ILightOutput {
 public:
  PwmLightOutput(pin_size_t redPin, pin_size_t greenPin, pin_size_t bluePin)
      : redPin_(redPin), greenPin_(greenPin), bluePin_(bluePin) {}

  void begin();
  void set(const RgbLevels& levels) override;
  bool armAutoOff(std::uint32_t durationMs) override;
  void disarmAutoOff() override;

 private:
  static void timerCallback(timer_callback_args_t* args);
  void safetyTick();
  pin_size_t redPin_;
  pin_size_t greenPin_;
  pin_size_t bluePin_;
  FspTimer safetyTimer_;
  volatile std::uint32_t safetyTicksRemaining_ = 0;
  bool safetyTimerReady_ = false;
};

class EepromSettingsStore final : public ISettingsStore {
 public:
  EepromSettingsStore();

  bool loadWorking(WorkingSettings& settings) override;
  bool saveWorking(const WorkingSettings& settings) override;
  std::optional<Preset> loadPreset(std::size_t slot) const override;
  bool savePreset(std::size_t slot, const Preset& preset) override;
  bool deletePreset(std::size_t slot) override;

 private:
  struct StoredSettings {
    std::uint16_t red;
    std::uint16_t green;
    std::uint16_t blue;
    std::uint8_t uncompensated;
    // Zero is the legacy version-3 sentinel and decodes as 100%.
    std::uint8_t brightnessPercent;
    std::uint32_t exposureMs;
  };

  struct StoredPreset {
    std::uint8_t occupied;
    std::uint8_t format;
    char name[kMaxPresetNameLength + 1];
    std::uint8_t reserved;
    StoredSettings settings;
  };

  struct Image {
    std::uint32_t magic;
    std::uint16_t version;
    std::uint16_t reserved;
    std::uint32_t sequence;
    StoredSettings working;
    StoredPreset presets[kPresetCount];
    std::uint32_t checksum;
  };

  struct LegacyStoredSettings {
    std::uint8_t red;
    std::uint8_t green;
    std::uint8_t blue;
    std::uint8_t uncompensated;
    std::uint32_t exposureMs;
  };

  struct LegacyStoredPreset {
    std::uint8_t occupied;
    std::uint8_t format;
    char name[kMaxPresetNameLength + 1];
    std::uint8_t reserved;
    LegacyStoredSettings settings;
  };

  struct LegacyImage {
    std::uint32_t magic;
    std::uint16_t version;
    std::uint16_t reserved;
    std::uint32_t sequence;
    LegacyStoredSettings working;
    LegacyStoredPreset presets[kPresetCount];
    std::uint32_t checksum;
  };

  static StoredSettings encode(const WorkingSettings& settings);
  static WorkingSettings decode(const StoredSettings& settings);
  static WorkingSettings decodeLegacy(const LegacyStoredSettings& settings);
  static Image migrate(const LegacyImage& legacy);
  static std::uint32_t checksumBytes(const void* data, std::size_t size);
  static std::uint32_t checksum(const Image& image);
  static std::uint32_t checksum(const LegacyImage& image);
  static bool validImage(const Image& image);
  static bool validLegacyImage(const LegacyImage& image);
  bool persist();
  void reset();

  Image image_{};
  int currentAddress_ = 0;
};

}  // namespace enlarger::arduino
