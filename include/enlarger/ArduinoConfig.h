#pragma once

#include <Arduino.h>

namespace enlarger::config {

// UNO R4 WiFi PWM pins. Replace these three values to match your wiring.
constexpr pin_size_t kRedPin = 3;
constexpr pin_size_t kGreenPin = 5;
constexpr pin_size_t kBluePin = 6;

// The password must be at least eight characters for WPA2 access-point mode.
constexpr char kWifiSsid[] = "Darkroom-Enlarger";
constexpr char kWifiPassword[] = "enlarger";

}  // namespace enlarger::config
