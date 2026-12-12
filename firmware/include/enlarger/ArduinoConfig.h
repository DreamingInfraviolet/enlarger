#pragma once

#if __has_include("enlarger/ArduinoConfigLocal.h")

#include "enlarger/ArduinoConfigLocal.h"

#else

#include <Arduino.h>

namespace enlarger::config {

// UNO R4 WiFi PWM pins. Copy ArduinoConfigLocal.example.h to
// ArduinoConfigLocal.h and edit that ignored file for a real installation.
constexpr pin_size_t kRedPin = 9;
constexpr pin_size_t kGreenPin = 10;
constexpr pin_size_t kBluePin = 11;

constexpr char kWifiSsid[] = "Darkroom-Enlarger";
constexpr char kWifiPassword[] = "change-me";

}  // namespace enlarger::config

#endif
