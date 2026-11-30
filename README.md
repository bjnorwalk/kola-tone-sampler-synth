# KOLA // TONE — Pocket Sampler & Tone.js Synth Workstation

A tactile, browser-based beatmaking workstation combining **Koala Sampler–inspired sampling, chopping, sequencing, and live punch-in FX** with a multi-engine **Tone.js synthesizer**.

## Features

- **SAMPLE (Koala-Inspired 4×4 Pad Grid × 4 Banks = 64 Pads)**
  - Pre-loaded offline-synthesized **Boom Bap MPC (Bank A)** and **Electro Acid (Bank B)** starter kits — zero external sample dependencies.
  - **Mic Record**, **Master Resample**, and **Drag-and-Drop / File Import** (WAV/MP3/OGG) onto any pad.
  - Interactive **Canvas Waveform Editor** with draggable Start/End trim handles, live playhead cursor, **Auto-Chop (4 / 8 transient slices)**, **Crop**, **Normalize**, **Reverse**, **Export WAV**, **Choke Groups (1–4)**, **One-Shot / Gate / Loop** modes, Pitch, Tone (DJ LPF/HPF), Volume, Pan, Attack, Release, and **Chromatic Sample Keyboard**.
  - Computer keyboard pads (`1-4 / Q-R / A-F / Z-V`) and Web MIDI controller support.
- **SYNTH (Tone.js Multi-Engine Synthesizer)**
  - 4 Tone.js engines: **Poly Subtractive** (`Tone.PolySynth`), **FM Bell/Rhodes** (`Tone.FMSynth`), **Duo AM** (`Tone.AMSynth`), and **Mono Acid** (`Tone.MonoSynth`).
  - 8 curated presets + **Mutate** patch randomizer, interactive ADSR envelope visualizer, Filter + LFO modulation, Drive / Chorus / Delay / Reverb, and built-in **Arpeggiator**.
  - 2-octave playable touch/mouse/computer keyboard (`A-K`) with Scale Lock and 1-tap Chord Pads.
  - **Synth → Pad Bridge**: Record live Tone.js performances or 1-click **Bounce Chord** directly into any Koala sampler pad for chopping and resampling.
- **SEQUENCE (Dual Pattern Sequencer & Piano Roll)**
  - 8 switchable patterns (16 / 32 steps), 4 built-in **Demo Beats** (`Boom Bap 92`, `Lo-Fi Midnight`, `UK Garage 130`, `Acid Electro`), Swing, Metronome, Tap Tempo, Live Overdub Recording, and a synchronized **Tone.js Synth Melody/Bass Roll**.
- **PERFORM (Koala Live Punch-In FX Console)**
  - 8 vertical momentary/latching FX strips (`Stutter`, `Crush`, `LPF`, `HPF`, `Dub Echo`, `Wash Reverb`, `Warble`, `Dirty Drive`), dual OLED Oscilloscope/FFT analyzers, and **Live FX Resample → Pad**.

## Development

```bash
npm install
npm run dev
npm run build
```
