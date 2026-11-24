# Round 19: listening and playing (plan)

Written November 23, 2026. The Features tab promised a voice and rate for Listen (0.14.4,
12.4) and Playback settings beyond speed and skips (12.5). These are the ones that work in
a browser for every show.

## Decided (prototype round 19, approved by me November 23)

- **Listen's voice** (Settings, Reading, per device): the browser's own voices, those for
  the device's language first, This device's by default, and Hear it to try one. A voice
  for another language is used only for articles in it, so a French article isn't read
  in an English voice.
- **Listen's speed** (per device): 0.8× to 2×.
- **Play Up next on** (Settings, Playback, synced, on): off, an episode or video that ends
  stops there, and the next waits in Up next.
- **Back a little after a pause** (synced, on): after a pause of a minute or more, playing
  again starts 5 seconds back.
- **Not built, and why:** skip silence and volume boost need the audio's samples, which
  most podcast hosts don't let a web page read (no CORS); they wait for the Android app.

## Steps

1. All of it, in one pull request.
