#include "enlarger/EnlargerController.h"

namespace enlarger {
namespace {
constexpr std::uint32_t kWorkingSaveDelayMs = 2'000;
}

EnlargerController::EnlargerController(ILightOutput& light, ISettingsStore& store,
                                       IClock& clock)
    : light_(light), store_(store), clock_(clock) {
  WorkingSettings stored;
  if (store_.loadWorking(stored) && valid(stored)) {
    working_ = stored;
  }
  light_.set({});
}

bool EnlargerController::setWorking(const WorkingSettings& settings) {
  if (!valid(settings)) {
    return false;
  }
  if (working_ == settings) {
    return true;
  }
  working_ = settings;
  workingChangedAtMs_ = clock_.nowMs();
  workingDirty_ = true;
  return true;
}

bool EnlargerController::startExposure() {
  if (!persistWorking()) return false;
  light_.disarmAutoOff();
  activeExposure_ = scaledForExposure(working_);
  exposureStartedAtMs_ = clock_.nowMs();
  mode_ = OperatingMode::Exposing;
  applyOutput();
  if (!light_.armAutoOff(activeExposure_.exposureMs)) {
    cancel();
    return false;
  }
  return true;
}

bool EnlargerController::startAlignment() {
  if (!persistWorking()) return false;
  light_.disarmAutoOff();
  mode_ = OperatingMode::Alignment;
  applyOutput();
  return true;
}

void EnlargerController::cancel() {
  light_.disarmAutoOff();
  mode_ = OperatingMode::Idle;
  applyOutput();
}

void EnlargerController::tick() {
  if (mode_ == OperatingMode::Exposing && remainingMs() == 0) {
    cancel();
  }
  if (mode_ == OperatingMode::Idle && workingDirty_ &&
      clock_.nowMs() - workingChangedAtMs_ >= kWorkingSaveDelayMs) {
    persistWorking();
  }
}

bool EnlargerController::persistWorking() {
  if (!workingDirty_) return true;
  if (!store_.saveWorking(working_)) return false;
  workingDirty_ = false;
  return true;
}

std::uint32_t EnlargerController::remainingMs() const {
  if (mode_ != OperatingMode::Exposing) {
    return 0;
  }
  const std::uint32_t elapsed = clock_.nowMs() - exposureStartedAtMs_;
  return elapsed >= activeExposure_.exposureMs ? 0
                                               : activeExposure_.exposureMs - elapsed;
}

bool EnlargerController::savePreset(std::size_t slot, const std::string& name,
                                    FilmFormat format) {
  if (slot >= kPresetCount || !validPresetName(name)) {
    return false;
  }
  return store_.savePreset(slot, {name, format, working_});
}

bool EnlargerController::loadPreset(std::size_t slot) {
  const auto stored = preset(slot);
  return stored.has_value() && setWorking(stored->settings);
}

bool EnlargerController::deletePreset(std::size_t slot) {
  return slot < kPresetCount && store_.deletePreset(slot);
}

std::optional<Preset> EnlargerController::preset(std::size_t slot) const {
  if (slot >= kPresetCount) {
    return std::nullopt;
  }
  return store_.loadPreset(slot);
}

void EnlargerController::applyOutput() {
  switch (mode_) {
    case OperatingMode::Idle:
      light_.set({});
      break;
    case OperatingMode::Exposing:
      light_.set(activeExposure_.rgb);
      break;
    case OperatingMode::Alignment:
      light_.set({kPwmMaximum, kPwmMaximum, kPwmMaximum});
      break;
  }
}

}  // namespace enlarger
