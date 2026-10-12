#include "NativeAdapters.h"

#include <iostream>

namespace enlarger::native {

SteadyClock::SteadyClock() : startedAt_(std::chrono::steady_clock::now()) {}

std::uint32_t SteadyClock::nowMs() const {
  const auto elapsed = std::chrono::steady_clock::now() - startedAt_;
  return static_cast<std::uint32_t>(
      std::chrono::duration_cast<std::chrono::milliseconds>(elapsed).count());
}

void ConsoleLightOutput::set(const RgbLevels& levels) {
  if (initialized_ && levels == previous_) return;
  initialized_ = true;
  previous_ = levels;
  std::cout << "[LED] R=" << static_cast<unsigned>(levels.red)
            << "% G=" << static_cast<unsigned>(levels.green)
            << "% B=" << static_cast<unsigned>(levels.blue) << "%\n";
}

}  // namespace enlarger::native
