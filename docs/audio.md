# Audio

All sound effects and background music are synthesized procedurally in the browser with the Web Audio API (`src/game/audio/`). There are no external audio files, keeping the bundle small, instant, and compliant with the site's strict `'self'` Content Security Policy (`public/_headers`).

## Architecture

- **`src/game/audio/surface.ts`** — Pure mapping from `(scene, supportId, playerX)` to surface material (`"street"`, `"forest"`, `"wood"`, `"roof"`, `"office"`).
- **`src/game/audio/events.ts`** — Pure cadence helper for alternating left/right footsteps (`STEP_DISTANCE = 15`) and velocity-scaled landing intensity.
- **`src/game/audio/spatial.ts`** — Pure spatial mix calculator (`radioMix`) computing distance gain rolloff, low-pass cutoff, and stereo pan outdoors, plus a low-pass muffled indoor office mix.
- **`src/game/audio/synth-config.ts`** — Pure Electone synth & effects settings (`DEFAULT_SYNTH_CONFIG`: drawbars, analog blend, filter, portamento glide, vibrato, tape warble, stereo chorus, vintage reverb, tape echo) plus step/rhythm scheduling helpers.
- **`src/game/audio/track.ts`** — Pure note-to-frequency converter and editable step sequence (`ELECTONE_TRACK`) for the street radio.
- **`src/game/audio/sfx.ts`** — Procedural one-shot sound synthesizers (triangle/sine chirps, filtered noise textures, soft square UI ticks, click-free envelopes).
- **`src/game/audio/radio.ts`** — Lookahead Web Audio Electone synthesizer (`createRadioSynth`) with drawbar + analog lead, portamento glide, organ pad chords, pedal bass, subtle rhythm, tape warble, chorus, reverb, tape echo, analog hiss, and real-time `lowpass → stereo pan → gain` spatialization.
- **`src/game/audio/engine.ts`** — Lifecycle wrapper (`createAudioEngine`) managing lazy `AudioContext` unlocking on first key/pointer gesture, `localStorage` mute persistence (`"erta-muted"`), tab visibility suspend/resume, and radio toggle state.

## Sound Effects

| Category               | Event                 | Trigger                               | Synthesis                                                                                                              |
| ---------------------- | --------------------- | ------------------------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| **Movement**           | Jump                  | `events.jumped` in `advancePlayer`    | Soft rising triangle chirp (220 → 440 Hz, ~90 ms)                                                                      |
|                        | Drop through platform | `events.dropped` in `advancePlayer`   | Short descending filtered whoosh (300 → 140 Hz, ~75 ms)                                                                |
|                        | Landing               | `events.landedSpeed > 0`              | Velocity-scaled thud tuned to surface (`street`, `forest`, `wood`, `roof`, `office`)                                   |
|                        | Footsteps             | Every 15 art px walked while grounded | Whisper-quiet alternating left/right micro-taps shaped by surface                                                      |
| **Stops & Bubbles**    | Open stop panel       | `open()` on panel stop                | Crisp 2-note ascending card chime, with subtle stop prefixes (`pinlet` cork pin, `pergamon` page rustle, talk mic tap) |
|                        | Close stop panel      | `close()`                             | Softer 2-note descending dismiss                                                                                       |
|                        | Intro speech bubble   | `openStop === "intro"` (after unlock) | Soft warm pop (never plays on initial page load)                                                                       |
|                        | Miso the cat wakes    | `catAwake` transitions `false → true` | Small pitched synth _"mrrp!"_ trill                                                                                    |
|                        | Old Warrior bubble    | `openStop === "wanderer"`             | Warm low 2-tap RPG voice blip                                                                                          |
| **Doors & Scenes**     | Enter / exit office   | `goTo()` / `enterScene()`             | Soft wooden door latch + 360 ms iris sweep (latch only with `prefers-reduced-motion`)                                  |
| **Computer & Desktop** | Zoom into computer    | `openDesktop()`                       | Early-80s single-chord boot chime + gentle CRT rise (~420 ms, chime only with reduced motion)                          |
|                        | Shut down computer    | `closeDesktop()`                      | Descending CRT power-off chirp (~300 ms)                                                                               |
|                        | Desktop icon focus    | Arrow navigation in `Desktop.astro`   | Crisp 1-bit mechanical tick                                                                                            |
|                        | Desktop window        | Open / close Resume or Contact        | High open / low close retro OS pop                                                                                     |
|                        | Copy email            | `#contact-copy` click                 | Bright 2-note confirm chirp on success; dull low thud on failure                                                       |
| **Radio**              | Toggle radio          | `E` / action button at street radio   | Mechanical knob click + brief 110 ms tuning static burst on power-up; clean click off                                  |

## Street Radio & Spatial Mix

- **Placement:** A retro tabletop transistor radio on a wooden crate stands on the street at `RADIO_X = 258`, just left of the starting signpost (`START_X = 300`), clear of the pine tree and intro bubble.
- **Music:** Pressing `E` (or tapping the action button) at the radio toggles the procedural Electone synth loop (`src/game/audio/track.ts` + `src/game/audio/radio.ts`). The sequence is defined as plain data (`chords`, `bass`, `lead`, `rhythm`) for easy tuning.
- **Distance & Office Muffling (`src/game/audio/spatial.ts`):**
  - **Outdoors:** Full clarity and volume within `60` px of the radio, rolling off smoothly to a quiet distant floor (`0.08` gain, `1600 Hz` low-pass) by `1100` px, with gentle stereo panning toward the radio's direction (`±0.55`).
  - **Inside the office:** Continues playing muffled as if heard through the wall and bay window (`0.24` gain, `460 Hz` low-pass, subtle pan toward the window).
- **Mute Control:** A two-color pixel speaker toggle in the top-right corner (`#mute-toggle`) and the `M` key mute/unmute all sound effects and pause the radio scheduler without leaving a panel or the desktop.

## Editing the Radio Track & Synth

- **Sequence (`src/game/audio/track.ts`):** Edit `ELECTONE_TRACK` fields directly:
  - `bpm`, `stepsPerBar`, and optional `stepsPerBeat` (defaults to `stepsPerBar / 4`) control grid timing.
  - `chords` (`{ step, dur, notes }`), `bass` (`{ step, dur, note }`), and `lead` (`{ step, dur, note, gain?, glide? }`) drive the arrangement. Multiple events on the same step play together.
  - `rhythm` accepts either single-bar offsets (`0 <= offset < stepsPerBar`, repeated every bar) or song-wide step offsets (`0 <= offset < totalSteps`).
  - Optional `synth` overrides on `ELECTONE_TRACK` let a track tweak tone or FX without touching defaults.
- **Tone & Effects (`src/game/audio/synth-config.ts`):** Tune `DEFAULT_SYNTH_CONFIG` for drawbar blend (`sub`, `fundamental`, `octave`, `twelfth`), `analogBlend`, filter cutoff/resonance, portamento `glide`, `vibratoHz`/`vibratoCents`, global `detuneCents`, `tapeWarbleHz`/`tapeWarbleCents`, `chorusMix`, `reverbMix`/`reverbDecay`, `echoMix`/`echoTime`/`echoFeedback`, `hissGain`, and `rhythmGain`.
- **Quick audition:** Open `http://localhost:4321/?x=258` while `pnpm astro dev --background` is running and press `E` at the radio.
