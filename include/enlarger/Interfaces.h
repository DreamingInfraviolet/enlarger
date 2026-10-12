#pragma once

#include "enlarger/Types.h"

namespace enlarger {

class ILightOutput {
 public:
  virtual ~ILightOutput() = default;
  virtual void set(const RgbLevels& levels) = 0;
  virtual bool armAutoOff(std::uint32_t) { return true; }
  virtual void disarmAutoOff() {}
};

class IClock {
 public:
  virtual ~IClock() = default;
  virtual std::uint32_t nowMs() const = 0;
};

class ISettingsStore {
 public:
  virtual ~ISettingsStore() = default;
  virtual bool loadWorking(WorkingSettings& settings) = 0;
  virtual bool saveWorking(const WorkingSettings& settings) = 0;
  virtual std::optional<Preset> loadPreset(std::size_t slot) const = 0;
  virtual bool savePreset(std::size_t slot, const Preset& preset) = 0;
  virtual bool deletePreset(std::size_t slot) = 0;
};

}  // namespace enlarger
