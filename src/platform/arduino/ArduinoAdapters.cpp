#include "ArduinoAdapters.h"

#include <EEPROM.h>

#include <algorithm>
#include <cstddef>
#include <cstring>

namespace enlarger::arduino {
namespace {
constexpr std::uint32_t kMagic = 0x454E4C47;  // ENLG
constexpr std::uint16_t kVersion = 3;
constexpr std::uint16_t kLegacyVersion = 2;
constexpr int kImageStride = 1024;
}  // namespace

void PwmLightOutput::begin() {
  analogWriteResolution(12);
  pinMode(redPin_, OUTPUT);
  pinMode(greenPin_, OUTPUT);
  pinMode(bluePin_, OUTPUT);
  set({});
  std::uint8_t timerType = 0;
  const int timerChannel = FspTimer::get_available_timer(timerType);
  if (timerChannel >= 0 &&
      safetyTimer_.begin(TIMER_MODE_PERIODIC, timerType,
                         static_cast<std::uint8_t>(timerChannel), 1000.0f, 50.0f,
                         timerCallback, this) &&
      safetyTimer_.setup_overflow_irq() && safetyTimer_.open()) {
    safetyTimer_.stop();
    safetyTimerReady_ = true;
  }
}

void PwmLightOutput::set(const RgbLevels& levels) {
  analogWrite(redPin_, levels.red);
  analogWrite(greenPin_, levels.green);
  analogWrite(bluePin_, levels.blue);
}

bool PwmLightOutput::armAutoOff(std::uint32_t durationMs) {
  if (!safetyTimerReady_) return false;
  safetyTimer_.stop();
  safetyTimer_.reset();
  safetyTicksRemaining_ = durationMs;
  return safetyTimer_.start();
}

void PwmLightOutput::disarmAutoOff() {
  safetyTicksRemaining_ = 0;
  if (safetyTimerReady_) safetyTimer_.stop();
}

void PwmLightOutput::timerCallback(timer_callback_args_t* args) {
  const_cast<PwmLightOutput*>(
      static_cast<const PwmLightOutput*>(args->p_context))->safetyTick();
}

void PwmLightOutput::safetyTick() {
  if (safetyTicksRemaining_ == 0) return;
  if (--safetyTicksRemaining_ == 0) {
    // analogWrite owns the pins, so digitalWrite alone is ignored; pinMode detaches PWM.
    pinMode(redPin_, OUTPUT);
    pinMode(greenPin_, OUTPUT);
    pinMode(bluePin_, OUTPUT);
    digitalWrite(redPin_, LOW);
    digitalWrite(greenPin_, LOW);
    digitalWrite(bluePin_, LOW);
  }
}

EepromSettingsStore::EepromSettingsStore() {
  static_assert(sizeof(StoredSettings) == 12,
                "Version 3 settings layout must remain readable");
  static_assert(sizeof(StoredPreset) == 40,
                "Version 3 preset layout must remain readable");
  static_assert(offsetof(Image, checksum) == 344,
                "Version 3 image layout must remain readable");
  static_assert(sizeof(LegacyStoredSettings) == 8,
                "Version 2 settings layout must remain readable");
  static_assert(sizeof(LegacyStoredPreset) == 36,
                "Version 2 preset layout must remain readable");
  static_assert(offsetof(LegacyImage, checksum) == 308,
                "Version 2 image layout must remain readable");
  static_assert(sizeof(Image) <= kImageStride,
                "Preset image should fit in one EEPROM erase block");
  static_assert(sizeof(LegacyImage) <= kImageStride,
                "Legacy preset image should fit in one EEPROM erase block");
  Image first{};
  Image second{};
  EEPROM.get(0, first);
  EEPROM.get(kImageStride, second);
  const bool firstValid = validImage(first);
  const bool secondValid = validImage(second);
  if (firstValid && (!secondValid ||
                     static_cast<std::int32_t>(first.sequence - second.sequence) > 0)) {
    image_ = first;
    currentAddress_ = 0;
  } else if (secondValid) {
    image_ = second;
    currentAddress_ = kImageStride;
  } else {
    LegacyImage legacyFirst{};
    LegacyImage legacySecond{};
    EEPROM.get(0, legacyFirst);
    EEPROM.get(kImageStride, legacySecond);
    const bool legacyFirstValid = validLegacyImage(legacyFirst);
    const bool legacySecondValid = validLegacyImage(legacySecond);
    if (legacyFirstValid &&
        (!legacySecondValid ||
         static_cast<std::int32_t>(legacyFirst.sequence - legacySecond.sequence) > 0)) {
      image_ = migrate(legacyFirst);
      currentAddress_ = 0;
      persist();
    } else if (legacySecondValid) {
      image_ = migrate(legacySecond);
      currentAddress_ = kImageStride;
      persist();
    } else {
      reset();
      currentAddress_ = kImageStride;
      persist();
    }
  }
}

bool EepromSettingsStore::loadWorking(WorkingSettings& settings) {
  settings = decode(image_.working);
  return valid(settings);
}

bool EepromSettingsStore::saveWorking(const WorkingSettings& settings) {
  if (!valid(settings)) return false;
  image_.working = encode(settings);
  return persist();
}

std::optional<Preset> EepromSettingsStore::loadPreset(std::size_t slot) const {
  if (slot >= kPresetCount || image_.presets[slot].occupied == 0) {
    return std::nullopt;
  }
  const StoredPreset& stored = image_.presets[slot];
  const WorkingSettings settings = decode(stored.settings);
  if (!valid(settings)) return std::nullopt;
  return Preset{stored.name,
                stored.format == 0 ? FilmFormat::ThirtyFiveMm : FilmFormat::OneTwenty,
                settings};
}

bool EepromSettingsStore::savePreset(std::size_t slot, const Preset& preset) {
  if (slot >= kPresetCount || !validPresetName(preset.name) ||
      !valid(preset.settings)) {
    return false;
  }
  StoredPreset stored{};
  stored.occupied = 1;
  stored.format = preset.format == FilmFormat::ThirtyFiveMm ? 0 : 1;
  std::strncpy(stored.name, preset.name.c_str(), kMaxPresetNameLength);
  stored.name[kMaxPresetNameLength] = '\0';
  stored.settings = encode(preset.settings);
  image_.presets[slot] = stored;
  return persist();
}

bool EepromSettingsStore::deletePreset(std::size_t slot) {
  if (slot >= kPresetCount) return false;
  image_.presets[slot] = {};
  return persist();
}

EepromSettingsStore::StoredSettings EepromSettingsStore::encode(
    const WorkingSettings& settings) {
  return {settings.rgb.red, settings.rgb.green, settings.rgb.blue,
          static_cast<std::uint8_t>(settings.compensate ? 0 : 1),
          settings.brightnessPercent,
          settings.exposureMs};
}

WorkingSettings EepromSettingsStore::decode(const StoredSettings& settings) {
  return {{settings.red, settings.green, settings.blue}, settings.exposureMs,
          settings.uncompensated == 0,
          settings.brightnessPercent == 0 ? static_cast<std::uint8_t>(100)
                                          : settings.brightnessPercent};
}

WorkingSettings EepromSettingsStore::decodeLegacy(
    const LegacyStoredSettings& settings) {
  return {{pwmFromPercent(settings.red), pwmFromPercent(settings.green),
           pwmFromPercent(settings.blue)},
          settings.exposureMs, settings.uncompensated == 0};
}

EepromSettingsStore::Image EepromSettingsStore::migrate(
    const LegacyImage& legacy) {
  Image migrated{};
  migrated.magic = kMagic;
  migrated.version = kVersion;
  migrated.sequence = legacy.sequence;
  migrated.working = encode(decodeLegacy(legacy.working));
  for (std::size_t slot = 0; slot < kPresetCount; ++slot) {
    const LegacyStoredPreset& oldPreset = legacy.presets[slot];
    if (oldPreset.occupied == 0) continue;
    StoredPreset& newPreset = migrated.presets[slot];
    newPreset.occupied = 1;
    newPreset.format = oldPreset.format;
    std::memcpy(newPreset.name, oldPreset.name, sizeof(newPreset.name));
    newPreset.name[kMaxPresetNameLength] = '\0';
    newPreset.settings = encode(decodeLegacy(oldPreset.settings));
  }
  return migrated;
}

std::uint32_t EepromSettingsStore::checksumBytes(const void* data,
                                                 std::size_t size) {
  const auto* bytes = static_cast<const std::uint8_t*>(data);
  std::uint32_t value = 2166136261u;
  for (std::size_t index = 0; index < size; ++index) {
    value ^= bytes[index];
    value *= 16777619u;
  }
  return value;
}

std::uint32_t EepromSettingsStore::checksum(const Image& image) {
  return checksumBytes(&image, offsetof(Image, checksum));
}

std::uint32_t EepromSettingsStore::checksum(const LegacyImage& image) {
  return checksumBytes(&image, offsetof(LegacyImage, checksum));
}

bool EepromSettingsStore::validImage(const Image& image) {
  return image.magic == kMagic && image.version == kVersion &&
         image.checksum == checksum(image);
}

bool EepromSettingsStore::validLegacyImage(const LegacyImage& image) {
  return image.magic == kMagic && image.version == kLegacyVersion &&
         image.checksum == checksum(image);
}

bool EepromSettingsStore::persist() {
  Image candidate = image_;
  candidate.sequence++;
  candidate.checksum = checksum(candidate);
  const int targetAddress = currentAddress_ == 0 ? kImageStride : 0;
  EEPROM.put(targetAddress, candidate);
  Image verified{};
  EEPROM.get(targetAddress, verified);
  if (!validImage(verified) || verified.sequence != candidate.sequence) return false;
  image_ = candidate;
  currentAddress_ = targetAddress;
  return true;
}

void EepromSettingsStore::reset() {
  image_ = {};
  image_.magic = kMagic;
  image_.version = kVersion;
  image_.working = encode(WorkingSettings{});
}

}  // namespace enlarger::arduino
