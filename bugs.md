# Known bugs

## Medium: the backup safety timer can't turn the lights off

An exposure normally ends in the main loop: `EnlargerController::tick()` checks the time and sets the outputs to 0%. That loop also handles Wi-Fi, and Wi-Fi calls on the UNO R4 can block, so the exposure can run long while the loop is stuck.

The backup is a separate 1 kHz hardware timer (`armAutoOff` / `safetyTick` in `src/platform/arduino/ArduinoAdapters.cpp`). It counts down the exposure length in milliseconds and forces the outputs low at zero, even if the main loop has stalled.

The bug: `safetyTick()` switches the pins off with `digitalWrite(pin, LOW)`. `analogWrite` hands those pins to the hardware PWM timer (`pwm.cpp:35` in the Renesas core), so the pins ignore `digitalWrite`. When the backup fires, nothing happens. Exposures still end, but late whenever the main loop has stalled.

Fixing it takes more than adding `pinMode(pin, OUTPUT)` first: the next `analogWrite` may not take the pin back, and the lamp would never turn on again.

To confirm on hardware: add `delay(5000)` to `loop()` while an exposure is running and check whether the light stays on past the set time.

## Low: an exposure with two decimals gets silently rounded later

Typing `2.55` stores 2,550 ms on the board, but the box shows `2.5` (`toFixed(1)`). The next colour slider edit sends `2.5` back, and the exposure quietly becomes 2.5 s. The preset card still shows `2.55s`.

Fix: round to 0.1 s when the box loses focus.

## Low: a blank or out-of-range exposure gets stuck

Clearing the box, or entering 0 or more than 5,999.9, gives an "Invalid settings" message. Expose keeps failing with the same message until the number is fixed. The page also stops showing changes made from another phone during that time.

## Low (untested): a stalled connection freezes the page without warning

Requests to the board (`request()` in `src/web/WebAssets.cpp`) have no timeout. If one hangs on bad Wi-Fi, the page stops updating, the countdown freezes, and it still says "Connected" until the browser gives up, which can take minutes.
