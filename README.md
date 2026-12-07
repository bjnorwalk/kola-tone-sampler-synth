# KOLA // TONE

Build a beat from samples and synth notes, mix it in the browser, and export the individual tracks as WAV files. [Play the sampler](https://kola-tone-sampler-synth.vercel.app)

## Try a beat

1. Open **SEQUENCE**, select **BOOM BAP 92** under **DEMO BEATS**, then click **PLAY BEAT**.
2. Open **MIX** and click **MUTE** on Bank A. The drums drop out and the Lo-Fi Rhodes part keeps playing. Click **MUTE** again to bring the drums back.
3. Choose **PATTERN P1** and click **STEMS .ZIP**. Unzip the download and compare `Bank_A.wav` and `Synth.wav` with the combined `Master.wav`.

The demo pattern defines each drum hit and synth note. The offline renderer turns those steps and the mixer settings into the exported tracks. [Demo patterns](src/audio/demoBeats.ts) · [WAV and stem renderer](src/audio/stemExporter.ts)

## Features

- **SAMPLE (Koala-Inspired 4×4 Pad Grid × 4 Banks = 64 Pads)**
  - Pre-loaded sample banks plus offline-synthesized starter kit fallback — zero external runtime dependencies.
  - **Mic Record**, **Master Resample**, and **Drag-and-Drop / File Import** (WAV/MP3/OGG) onto any pad.
  - Interactive **Canvas Waveform Editor** with draggable Start/End trim handles, live playhead cursor, **Auto-Chop (4 / 8 transient slices)**, **Crop**, **Normalize**, **Reverse**, **Export WAV**, **Choke Groups (1–4)**, **One-Shot / Gate / Loop** modes, Pitch, Tone (DJ LPF/HPF), Volume, Pan, Attack, Release, and **Chromatic Sample Keyboard**.
  - Computer keyboard pads (`1-4 / Q-R / A-F / Z-V`) and Web MIDI controller + MIDI Learn CC mapping.
- **SYNTH (Tone.js Multi-Engine Synthesizer & Strudel Live Coder)**
  - 5 Tone.js engines: **Juno Poly**, **DX FM**, **NV-1 Duo**, **303 / 101 Mono Acid**, and **OP-1 Hybrid Sample-Synth**.
  - Curated **SynthLib Patch Vault** with live audition demos, continuous **Patch Morph (A ⇄ B)**, **Mutate** patch randomizer, shareable patch URLs, JSON bank import/export, interactive ADSR + Filter curve, Juno Chorus I/II, Stompbox FX Rack (Phaser, Lo-Fi, Tilt EQ, Ping-Pong Delay), and **Strudel Mini-Notation** dual-lane live pattern engine.
  - 2-octave playable touch/mouse/computer keyboard (`A-K`) with Pitch/Mod wheels, Hold Latch, Scale Lock, and 1-tap Chord Pads.
  - **Synth → Pad Bridge**: Record live Tone.js performances, 1-click **Bounce Chord**, or **6-Chord Bank** directly into Koala sampler pads.
- **SEQUENCE & BUS MIXER (Dual Pattern Sequencer, Song Chain & Offline Stem Export)**
  - 8 switchable patterns (16 / 32 steps), **Song Chain** arranger, 4 built-in **Demo Beats**, Swing, Metronome, Tap Tempo, Live Overdub Recording, and synchronized **Tone.js Synth Melody/Bass Roll**.
  - 5-channel **Bus Mixer** (Banks A–D + Synth) with 3-band EQ, stereo pan, Reverb/Delay aux sends, and Mute/Solo routing.
  - **Master WAV & Multitrack Stems (.zip) Export**: Deterministic offline 16-bit stereo WAV renderer accessible from both **SEQUENCE** and **MIX** views. Export either the active pattern or the full Song Chain as a **Master `.wav`** or a **Multitrack Stems `.zip`** archive (`Master.wav`, `Bank_A.wav`–`Bank_D.wav`, and `Synth.wav`) respecting channel Mute/Solo, Volume, Pan, and Choke Groups.
- **PERFORM (Koala Live Punch-In FX Console)**
  - 8 vertical momentary/latching FX strips (`Stutter`, `Crush`, `LPF`, `HPF`, `Dub Echo`, `Wash Reverb`, `Warble`, `Dirty Drive`), dual OLED Oscilloscope/FFT analyzers, and **Live FX Resample → Pad**.
- **Workstation Productivity & Offline PWA**
  - **Bounded Undo / Redo**: Press `Ctrl+Z` / `Cmd+Z` to undo and `Ctrl+Shift+Z` / `Cmd+Shift+Z` (or `Ctrl+Y`) to redo pad edits, pattern steps, synth tweaks, and auto-chops — or use the Undo/Redo buttons in the console header.
  - **Session Persistence & Portable `.kola.json` Bundles**: Automatic localStorage + IndexedDB persistence plus 1-click project export/import.
  - **Offline PWA Caching (`kola-tone-v2`)**: Service worker caches immutable Vite build assets (`/assets/*`) and sample packs (`/samples/*`) cache-first with network-first HTML navigation fallback for offline beatmaking after first load.

## Development & Verification

```bash
npm install
npm run dev        # Start local Vite dev server
npm test           # Run Vitest unit test suite
npm run typecheck  # Strict TypeScript check (tsc -b --noEmit)
npm run build      # Typecheck + production Vite build
npm run check      # Run full test suite + production build
```
