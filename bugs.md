# Known bugs

## Low: an exposure with two decimals gets silently rounded later

Typing `2.55` stores 2,550 ms on the board, but the box shows `2.5` (`toFixed(1)`). The next colour slider edit sends `2.5` back, and the exposure quietly becomes 2.5 s. The preset card still shows `2.55s`.

Fix: round to 0.1 s when the box loses focus.

## Low: a blank or out-of-range exposure gets stuck

Clearing the box, or entering 0 or more than 5,999.9, gives an "Invalid settings" message. Expose keeps failing with the same message until the number is fixed. The page also stops showing changes made from another phone during that time.

## Low (untested): a stalled connection freezes the page without warning

Requests to the board (`request()` in `src/web/WebAssets.cpp`) have no timeout. If one hangs on bad Wi-Fi, the page stops updating, the countdown freezes, and it still says "Connected" until the browser gives up, which can take minutes.
