#pragma once

#include "enlarger/Interfaces.h"

#include <array>

namespace enlarger {

class InMemoryStore final : public ISettingsStore {
 public:
  bool loadWorking(WorkingSettings& settings) override;
  bool saveWorking(const WorkingSettings& settings) override;
  std::optional<Preset> loadPreset(std::size_t slot) const override;
  bool savePreset(std::size_t slot, const Preset& preset) override;
  bool deletePreset(std::size_t slot) override;

 private:
  std::optional<WorkingSettings> working_;
  std::array<std::optional<Preset>, kPresetCount> presets_{};
};

}  // namespace enlarger
