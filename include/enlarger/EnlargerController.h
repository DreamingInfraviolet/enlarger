#pragma once

#include "enlarger/Interfaces.h"

namespace enlarger {

class EnlargerController {
 public:
  EnlargerController(ILightOutput& light, ISettingsStore& store, IClock& clock);

  const WorkingSettings& working() const { return working_; }
  OperatingMode mode() const { return mode_; }
  std::uint32_t remainingMs() const;
  std::uint32_t exposureTotalMs() const {
    return mode_ == OperatingMode::Exposing ? activeExposure_.exposureMs : 0;
  }

  bool setWorking(const WorkingSettings& settings);
  bool startExposure();
  bool startAlignment();
  void cancel();
  void tick();

  bool savePreset(std::size_t slot, const std::string& name, FilmFormat format);
  bool loadPreset(std::size_t slot);
  bool deletePreset(std::size_t slot);
  std::optional<Preset> preset(std::size_t slot) const;

 private:
  bool persistWorking();
  void applyOutput();

  ILightOutput& light_;
  ISettingsStore& store_;
  IClock& clock_;
  WorkingSettings working_{};
  WorkingSettings activeExposure_{};
  OperatingMode mode_ = OperatingMode::Idle;
  std::uint32_t exposureStartedAtMs_ = 0;
  std::uint32_t workingChangedAtMs_ = 0;
  bool workingDirty_ = false;
};

}  // namespace enlarger
