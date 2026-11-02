#include "NativeAdapters.h"

#include <iomanip>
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
  const auto percent = [](std::uint16_t level) {
    return static_cast<double>(level) * 100.0 / kPwmMaximum;
  };
  std::cout << std::fixed << std::setprecision(3)
            << "[LED] R=" << percent(levels.red)
            << "% G=" << percent(levels.green)
            << "% B=" << percent(levels.blue) << "%\n";
}

}  // namespace enlarger::native
