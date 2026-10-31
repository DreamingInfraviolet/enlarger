# Known bugs

## Low: a blank or out-of-range exposure gets stuck

Clearing the box, or entering less than 0.001 or more than 5,999.9, gives an "Invalid settings" message. Expose keeps failing with the same message until the number is fixed. The page also stops showing changes made from another phone during that time.

## Low (untested): a stalled connection freezes the page without warning

Requests to the board (`request()` in `src/web/WebAssets.cpp`) have no timeout. If one hangs on bad Wi-Fi, the page stops updating, the countdown freezes, and it still says "Connected" until the browser gives up, which can take minutes.
