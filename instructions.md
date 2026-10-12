# Deploying and Using the Enlarger Controller

## 1. Configure the hardware

Edit `include/enlarger/ArduinoConfig.h`:

```cpp
constexpr pin_size_t kRedPin = 3;
constexpr pin_size_t kGreenPin = 5;
constexpr pin_size_t kBluePin = 6;

constexpr char kWifiSsid[] = "Darkroom-Enlarger";
constexpr char kWifiPassword[] = "enlarger";
```

Change the pins to match your wiring and replace the example Wi-Fi password with a stronger password of at least eight characters.

Connect each Arduino PWM pin to the control input of its corresponding LED driver:

- Pin 3 → red driver
- Pin 5 → green driver
- Pin 6 → blue driver
- Arduino ground → LED-driver signal ground

Do not power the enlarger LEDs directly from the Arduino pins.

## 2. Connect the Arduino

Connect the Arduino UNO R4 WiFi to your Mac using USB, then open a terminal in the firmware directory:

```sh
cd /Users/vee.sereda/Personal/enlarger/firmware
```

## 3. Upload the firmware

Build and upload with PlatformIO:

```sh
pipx run platformio run --target upload
```

PlatformIO should locate the board's USB port automatically. If it cannot, list the available ports:

```sh
pipx run platformio device list
```

Then specify the appropriate port explicitly:

```sh
pipx run platformio run --target upload --upload-port /dev/cu.usbmodemXXXX
```

## 4. Check startup

Open the serial monitor:

```sh
pipx run platformio device monitor --baud 115200
```

Reset the Arduino if nothing appears. Successful startup looks similar to:

```text
Starting access point… ready.
Connect to Wi-Fi: Darkroom-Enlarger
Then open: http://192.168.4.1
```

Exit the monitor with `Ctrl-C`.

## 5. Connect from a phone

1. Join the `Darkroom-Enlarger` Wi-Fi network.
2. Enter the password configured in `ArduinoConfig.h`.
3. If the phone warns that the network has no internet, choose the option to remain connected.
4. Open `http://192.168.4.1` in a browser.
5. Optionally add the page to the phone's home screen for app-like access.

The web interface provides RGB controls, exposure timing, exposure cancellation, alignment mode, and preset management. Presets and working settings survive power cycles. The Raspberry Pi is not required.
