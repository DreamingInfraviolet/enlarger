#include "enlarger/InMemoryStore.h"

namespace enlarger {

bool InMemoryStore::loadWorking(WorkingSettings& settings) {
  if (!working_.has_value()) {
    return false;
  }
  settings = *working_;
  return true;
}

bool InMemoryStore::saveWorking(const WorkingSettings& settings) {
  working_ = settings;
  return true;
}

std::optional<Preset> InMemoryStore::loadPreset(std::size_t slot) const {
  return slot < presets_.size() ? presets_[slot] : std::nullopt;
}

bool InMemoryStore::savePreset(std::size_t slot, const Preset& preset) {
  if (slot >= presets_.size()) {
    return false;
  }
  presets_[slot] = preset;
  return true;
}

bool InMemoryStore::deletePreset(std::size_t slot) {
  if (slot >= presets_.size()) {
    return false;
  }
  presets_[slot].reset();
  return true;
}

}  // namespace enlarger
