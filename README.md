# Darkroom Enlarger

An open-source RGB LED photographic enlarger with a phone-friendly, device-hosted controller. The Arduino creates its own Wi-Fi network, so the enlarger works without a Raspberry Pi or internet connection.

## Repository contents

- `Enlarger.f3z` — complete Autodesk Fusion 360 assembly.
- `firmware/` — Arduino UNO R4 WiFi firmware, embedded web interface, native tests, and browser tests.

## Firmware quick start

Install [PlatformIO](https://platformio.org/), then configure the pins and local Wi-Fi credentials:

```sh
cd firmware
cp include/enlarger/ArduinoConfigLocal.example.h include/enlarger/ArduinoConfigLocal.h
platformio run --target upload
```

Edit `ArduinoConfigLocal.h` before uploading. The local file is ignored by Git so machine-specific credentials are not published. See [`firmware/README.md`](firmware/README.md) for hardware notes, operation, tests, and architecture.

The Arduino pins are signal outputs only. Use suitable LED drivers, do not power enlarger LEDs from GPIO, and provide the required shared signal ground.

## License

The firmware, web interface, and CAD source are licensed under the [GNU General Public License v3.0](LICENSE).
