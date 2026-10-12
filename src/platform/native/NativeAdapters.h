#pragma once

#include "enlarger/Interfaces.h"

#include <chrono>

namespace enlarger::native {

class SteadyClock final : public IClock {
 public:
  SteadyClock();
  std::uint32_t nowMs() const override;

 private:
  std::chrono::steady_clock::time_point startedAt_;
};

class ConsoleLightOutput final : public ILightOutput {
 public:
  void set(const RgbLevels& levels) override;

 private:
  RgbLevels previous_{};
  bool initialized_ = false;
};

}  // namespace enlarger::native
