# Darkroom Enlarger

An open-source enlarger created for fun and learning.

### Key features

* **Colour enlarging** - Uses 18 LED RGBs and a diffusion chamber to create an even illumination and allow for enlarging colour photos.
* **35mm + Medium format** - Supports up to 6x6 medium format film. 6x7 support may be possible with some tweaks, but was not a design goal.
* **Quality** - Image quality has been validated in a simulation beforehand (AI-assisted), optimised for even illumination and uniform colours.
* **Modular design** - don't like a part? You can make your own! Parts are secured together with standard screws. You don't need to replace the whole enlarger, just the part you don't like.

<img width="480" height="640" alt="image" src="https://github.com/user-attachments/assets/c9e7e41f-fbbe-4224-983c-4411a2c8a6a2" />

<br>

<img width="473" height="336" alt="image" src="https://github.com/user-attachments/assets/f6826fb6-4eaa-4b98-b57b-d1b1f5cac895" />
<img width="448" height="336" alt="image" src="https://github.com/user-attachments/assets/9ebc5dc9-1142-4209-86f1-f8a6f3aa46fc" />

## Quality Disclosure

This is a hobby project presented in as-is form with no formal support. If you want to use it, great! If not, no worries either. I'm not an electrical/mechanical engineer, nor have I ever owned an enlarger before, so this was entirely a DIY process for curiosity and fun. As always, be safe! This is an electronics project and fire is a potential hazard. I recommend using a fuse and testing your circuitry before plugging it in.

## AI Disclosure
While the enlarger has been designed and built by me, AI has been used in two ways:

1. General help and support with queries
2. Arduino Firmware

The design itself, and the contents of this file, are human-made.

## Repository contents

- `firmware/` — Arduino UNO R4 WiFi firmware, embedded web interface, native tests, and browser tests. Vibe coded with human verification and testing.
- `Enlarger.f3z` — complete Autodesk Fusion 360 assembly. Created by hand by a human (me!).

<img width="866" height="873" alt="image" src="https://github.com/user-attachments/assets/758cd8c1-8979-4422-a9ac-beee9209230e" />

## Required hardware

### Misc
1. 3D printer for printing parts (256x256x256 recommended, I used Bambu P1S).
1. Assorted nuts and bolts for assembly
1. Hot glue gun
1. Blackout tape
1. A multimeter
2. Soldering iron and solder

### Film carrier
The enlarger has been designed to work with one of these film carriers (make sure you print the correct bottom piece for your carrier type). However there's no reason you couldn't modify it for any other carrier type.

1. [JJC 35mm film carrier](https://www.jjc.cc/index/goods/detail.html?id=1023)
2. [JJC medium format film carrier](https://www.jjc.cc/index/goods/detail.html?id=2531)

### Lenses

1. For 35mm enlarging, use a 50mm lens such as Nikon EL-Nikkor 50 mm f/2.8N (M39)
1. For medium format enlarging, use an 80mm lens such as Rodenstock Rodagon 80 mm f/4 (M39).

The enlarger has been designed with these in mind, but you may design an adapter for any lens you'd like. Any M39 thread lens will likely fit.

### Electronics
1. [LED driver step-down 4-30V / 330-660mA](https://www.electrokit.com/en/led-drivare-step-down-4-30v-/-330-660ma) x 3
1. [Power supply desktop 24VDC 2.5A 60W](https://www.electrokit.com/en/nataggregat-desktop-24v-2.5a-60w)
1. [Power cord CEE7/7 to C13 1.8m black](https://www.electrokit.com/en/natsladd-jordad-svart-1.8-m-c13)
1. [DC jack 2.1x5.5x9.5 to terminal block](https://www.electrokit.com/en/adapter-dc-jack/skruvplint)
1. [LED 3W 700mA blue 460-465nm with PCB](https://www.electrokit.com/en/led-3w-bla-460-465nm-pa-kort) x 6
1. [LED 3W 700mA green 520-525nm with PCB](https://www.electrokit.com/en/led-3w-gron-520-525nm-pa-kort) x 6
1. [LED 3W 700mA red 650-660nm with PCB](https://www.electrokit.com/en/led-3w-rod-650-660nm-pa-kort) x 6
1. [Cable 2x0.5mm² Cu red/black 10m](https://www.electrokit.com/en/kabel-2x0.5mmcu-rod/svart-10m)
1. [Quick splice 5-p 0.2 - 4mm2 Wago 221](https://www.electrokit.com/en/skarvdon-5-pos-0.2-4mm2-wago) x 4
1. [DC-DC converter step-down 1.25-35V 5A](https://www.electrokit.com/en/dc-dc-omvandlare-step-down-1.25-35v-5a)
1. [Thermal tape 80x80mm 0.6W/mK 3M](https://www.electrokit.com/en/sjalvhaftande-varmefolie-3m-8810-80x80mm)
1. [Arduino UNO R4 WIFI](https://www.electrokit.com/en/arduino-uno-r4-wifi)
1. [Fuse 5x20mm 3.15A slow blow (T)](https://www.electrokit.com/en/sakring-5x20mm-trog-3.15a) (optional)
1. [fuse holder for size 5x20](https://www.electrokit.com/en/sakringshallare-5x20-med-kabel) (optional)

### Mechanical
1. 40×40x900mm aluminium T-slot extrusion (I-type, slot 8). Choose any height you'd like, 500mm may be enough for smaller photos. I chose 900mm for a good balance.
2. 160x160x5mm aluminium plate (EN AW-5083)
3. Two 170x170x3mm translucent acrylic sheets ([example](https://interglas.se/shop/led-akryl-opal-550p.html)) for light diffusion

## Assembly

1. Print the table clamp, two holding screws, and the aluminium extrusion adapter. Assemble them together for a sturdy table grip. 

    <img width="379" height="378" alt="image" src="https://github.com/user-attachments/assets/f1cbdd0b-1af8-4123-9f6e-8883e4f7f863" />

2. Print and construct the elevator mechanism, and mount the stabiliser on top of it to stabilise the enlarger on the rail. Print as many rack inserts as you need, and slot them into both sides of the rail. This creates a gear mechanism that allows the enlarger to travel up and down the rail.

    <img width="403" height="442" alt="image" src="https://github.com/user-attachments/assets/8517bf87-fd57-41fd-a8fe-d2416927f6fa" />

3. Print and attach the enlarger arm and supporting structure.

    <img width="425" height="425" alt="image" src="https://github.com/user-attachments/assets/6df26ac1-7222-44df-8510-04f4b8c0cd77" />

4. **In white plastic**, print the inner mixing chamber.

    <img width="428" height="386" alt="image" src="https://github.com/user-attachments/assets/716c9bbc-9f0c-41d0-ade8-ed18fa6b6d16" />

5. In white plastic, print the diffusion chamber inserts. Put in the inserts, **placing your two 170x170x3mm acrylic sheets** between them for light diffusion.

    <img width="456" height="421" alt="image" src="https://github.com/user-attachments/assets/7270c937-e8c2-4433-8924-13200a0c9595" />

6. Print the outer mixing chamber shell in **black plastic**. Use black plastic from here on for minimum light bleed. Insert the inner mixing chamber into the shell.

    <img width="451" height="406" alt="image" src="https://github.com/user-attachments/assets/e82d8f9e-ba90-431c-8fd2-737b67d33576" />

7. On the aluminium plate, glue your 6r 6g 6b LEDs in an alternating R-G-B pattern using thermal tape. You may use the included 3D-printable LED guide in the CAD file. Then, wire them up in series for each colour (a separate circuit for red, green, and blue). Check for unwanted connections using a multimeter (this is the trickiest part!). I'd recommend verifying functionality by connecting the three circuits to the LED controllers and powering them on before proceeding further. 

    <img width="376" height="453" alt="image" src="https://github.com/user-attachments/assets/366921aa-980e-4679-9e75-b18c79494741" />
    <img width="379" height="341" alt="image" src="https://github.com/user-attachments/assets/871b94a0-0081-4272-8840-98641b244567" />

8. Place the aluminium plate on top of your enlarger. The inserts should be enough to catch it. Thread the wires through the small outer hole.

9. Print the cap of the enlarger and mount it on top.

10. Print the bottom part of the enlarger. This consists of a "Chamber bottom" (to insert the film slide), "Lens Elevator" (an outer screw thread for the lens), and a "Lens Mount" (the part to insert the lens into). Choose either the 35mm variant or the medium format variant as needed (I was too lazy to design a unified system).

    <img width="466" height="435" alt="image" src="https://github.com/user-attachments/assets/52e65e12-4054-4ad0-81b6-13f97e86c722" />

11. Print and mount the electronics box (not my proudest design...).

    <img width="432" height="397" alt="image" src="https://github.com/user-attachments/assets/db025250-ab6c-4732-a825-031cff0b1bb9" />

12. Wire up the electronics:
    1. Bridge both LED controller jumpers to switch them into 660 mA mode (optional for full brightness)
    1. (optional) Connect the 24V+ jack terminal to a fuse for safety
    1. Connect 24V+ and Ground to all three LED drivers
    1. Connect 24V+ and Ground to DC buck converter
    1. Configure the buck converter to output 9–12 V (verify using a multimeter)
    1. Connect buck converter to Arduino Uno Vin and Gnd pins respectively
    1. Connect LED drivers' Gnd pins to Arduino Uno Gnd
    1. Connect LED drivers' Dim pins to Arduino Uno digital output pins (e.g. D9, D10, D11)
    1. Connect the LED drivers to the LEDs wired up earlier

    <img width="775" height="475" alt="image" src="https://github.com/user-attachments/assets/5b022252-6602-44b0-ba6d-c2bed2d62f63" />

    Something like this. I added hot glue everywhere for good measure once everything was working. Unfortunately I had to mount the LED controllers externally due to the shoddy box design.

    <img width="480" height="640" alt="image" src="https://github.com/user-attachments/assets/c3a64982-9b0b-4ec3-ad10-9ebe173d8897" />
    <img width="480" height="640" alt="image" src="https://github.com/user-attachments/assets/cb84802c-9208-44eb-bd1b-ae1834002d13" />

13. Flash the firmware. Ensure you configured the WiFi password and the pins you're using. Note: I used an Arduino Uno Wifi board so that I could connect to the enlarger directly from my phone, bypassing the need for more electronics (screens, buttons, etc.). However you're free to create whatever controller interface you wish (it's modular after all).

14. Double check everything. Ready to turn on? Plug in the power. The LED lights may flash but should turn themselves off if everything is correct.

15. Connect to the Enlarger Wifi network using any device, and navigate to 192.168.4.1. With any luck you should see a nice darkroom interface and be able to control exposure. Nice!

    <img width="480" height="1040" alt="image" src="https://github.com/user-attachments/assets/cf103350-3376-4aec-a4a1-50a61734f55a" />
    <img width="480" height="1040" alt="image" src="https://github.com/user-attachments/assets/ab28fd05-74a0-4a8b-9c62-cbfc01589f1f" />

16. Turn the LEDs on and verify it all works correctly. Seal any light leaks using black tape.

## License

The firmware, web interface, and CAD source are licensed under the [GNU General Public License v3.0](LICENSE).
