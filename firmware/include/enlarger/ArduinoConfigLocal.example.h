#pragma once

#include <Arduino.h>

namespace enlarger::config {

// UNO R4 WiFi PWM pins. Change these values to match your wiring.
constexpr pin_size_t kRedPin = 9;
constexpr pin_size_t kGreenPin = 10;
constexpr pin_size_t kBluePin = 11;

// WPA2 access-point passwords must contain at least eight characters.
constexpr char kWifiSsid[] = "Darkroom-Enlarger";
constexpr char kWifiPassword[] = "change-me";

}  // namespace enlarger::config
