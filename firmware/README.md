# Darkroom Enlarger Firmware

A device-hosted, mobile-first controller for an Arduino UNO R4 WiFi photo enlarger. The board creates its own Wi-Fi network and serves the interface, so no Raspberry Pi or internet connection is required.

## What it does

- Sets red, green, and blue output independently across the full 12-bit PWM range.
- Accepts decimal RGB percentages in the UI and rounds each to the nearest of 4,096 PWM levels.
- Runs timed exposures from 0.001 to 5,999.9 seconds, with cancellation and a live countdown.
- Keeps unsent control changes as a phone-local draft and automatically applies them after reconnecting.
- Records exposure history with editable optional notes, widely separated Restore/Delete controls, and one-tap settings restore in the phone's browser storage.
- Provides coarse RGB sliders, vertical drag rollers for one-PWM fine adjustment, and a phone-local control lock to prevent accidental edits in the dark.
- Runs independent 1–9 strip sweeps across exposure time or one RGB channel, with a configurable move-card pause and exact selected-strip restore into the exposure workspace.
- Stores eight named preset slots in the UNO R4's data flash.
- Tags presets as 35 mm or 120 for filtering on the phone.
- Runs an alignment mode at R/G/B 100% until cancelled.
- Starts safely with all outputs off.
- Uses an independent 1 kHz hardware safety timer to shut PWM off when an exposure ends, even if Wi-Fi handling stalls.
- Runs the same controller and web UI on macOS with LED changes logged to the terminal.

The standard UNO R4 PWM output is 490 Hz, which is inside the specified 100 Hz–2 kHz controller range.

## Hardware configuration

Copy the example to the ignored local configuration file, then edit it:

```sh
cp include/enlarger/ArduinoConfigLocal.example.h include/enlarger/ArduinoConfigLocal.h
```

The [`include/enlarger/ArduinoConfigLocal.example.h`](include/enlarger/ArduinoConfigLocal.example.h) template contains:

```cpp
constexpr pin_size_t kRedPin = 9;
constexpr pin_size_t kGreenPin = 10;
constexpr pin_size_t kBluePin = 11;
constexpr char kWifiSsid[] = "Darkroom-Enlarger";
constexpr char kWifiPassword[] = "change-me";
```

The default wiring connects red to D9, green to D10, and blue to D11 on the UNO R4 WiFi. The Wi-Fi password must contain at least eight characters. Change the example password before installing the controller anywhere other people may be within Wi-Fi range. `ArduinoConfigLocal.h` is ignored by Git so local credentials and wiring choices cannot be committed accidentally.

Connect these pins only to the PWM/control inputs of suitable LED drivers. Do not power enlarger LEDs from Arduino GPIO, and make sure the Arduino and the LED controllers share the required signal ground.

## Native build and preview

Requirements: CMake 3.20+ and a C++17 compiler. Unit tests build on Windows, macOS, and Linux; the native preview server currently builds on macOS and Linux.

```sh
cmake -S . -B build -G Ninja
cmake --build build
ctest --test-dir build --output-on-failure
./build/enlarger-preview
```

Open <http://127.0.0.1:8080>. Every simulated hardware change is printed as an `[LED]` line in the terminal. Pass a different port as the first argument if needed:

```sh
./build/enlarger-preview 9000
```

The native preview intentionally uses in-memory persistence; restarting it clears its presets.

## Build and upload to the UNO R4 WiFi

The project uses PlatformIO:

```sh
platformio run
platformio run --target upload
platformio device monitor --baud 115200
```

After boot, connect the phone to the configured Wi-Fi network, then open <http://192.168.4.1>. Some phones warn that this network has no internet; choose the option to remain connected.

The built firmware stores presets and working settings in two alternating, checksummed data-flash images so an interrupted write can fall back to the previous copy. Version 2 percentage-based settings are migrated to 12-bit values on first boot without clearing presets. Working-setting writes are delayed until controls have been idle for two seconds, avoiding a flash write for every slider event, and are flushed before a mode starts. Outputs remain off if Wi-Fi startup fails or the independent exposure safety timer cannot be armed.

## Architecture

The code keeps policy separate from hardware:

- `src/core/` — settings, exposure/alignment state machine, preset behavior, and storage interfaces.
- `src/web/` — transport-neutral HTTP API and the embedded mobile UI.
- `src/platform/arduino/` — PWM, EEPROM, WiFiS3, and Arduino entry point.
- `src/platform/native/` — POSIX HTTP server, monotonic clock, and console LED stub.
- `tests/` — native unit tests plus Playwright mobile-workflow coverage against a controller-faithful mock API.

`EnlargerController` owns all operating-state transitions. Platform adapters implement `ILightOutput`, `IClock`, and `ISettingsStore`; this keeps hardware calls out of the domain code and makes exposure logic testable without a board.

### Tests

Run the native controller/API suite with CMake and the phone UI suite with Playwright:

```sh
cmake -S . -B build
cmake --build build
ctest --test-dir build -C Debug --output-on-failure
npm install
npm run test:ui
```

The Playwright suite uses installed Microsoft Edge, starts its own mock controller on port 18081, and covers mobile layout, reconnect drafts, previews, exposures, history, presets, fine rollers, locking, and test-strip sweeps/cancellation/recovery.

### HTTP API

The UI uses URL-encoded request bodies to keep the embedded parser small. Every state-changing request must include `X-Enlarger-Request: 1`; this prevents an unrelated page open on the phone from submitting browser form requests to the lamp controller.

Pending settings, the control lock, test-strip setup, and exposure history are stored only in browser `localStorage` on the phone. They are not written to the controller, Raspberry Pi, or another phone. Clearing browser site data removes them.

| Method | Path | Purpose |
| --- | --- | --- |
| `GET` | `/api/state` | Current working settings, mode, remaining time, and presets |
| `PUT` | `/api/settings` | Set raw 12-bit `red`, `green`, `blue` values (0–4,095) and `exposureMs` |
| `POST` | `/api/exposure/start` | Start the working exposure |
| `POST` | `/api/exposure/cancel` | Stop immediately |
| `POST` | `/api/alignment/start` | Set all channels to 100% |
| `POST` | `/api/alignment/cancel` | Stop alignment mode |
| `PUT` | `/api/presets/{0-7}` | Save working settings with `name` and `format` |
| `POST` | `/api/presets/{0-7}/load` | Load a slot into the working settings |
| `DELETE` | `/api/presets/{0-7}` | Clear a slot |

## Current design defaults

- Eight preset slots.
- Preset names are limited to 24 UTF-8 bytes.
- Exposure range is 0.001–5,999.9 seconds in 1 ms increments.
- Starting exposure ends alignment mode; starting alignment ends a running exposure.
- An exposure snapshots its RGB levels and duration when it starts, so edits or preset loads cannot alter a running exposure.
