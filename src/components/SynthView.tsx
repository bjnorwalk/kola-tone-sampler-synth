import React, { useMemo, useState } from 'react'
import {
  Shuffle,
  Disc,
  Square,
  Sparkles,
  ChevronLeft,
  ChevronRight,
  Zap,
} from 'lucide-react'
import {
  NOTES_ORDER,
  SCALE_INTERVALS,
  type NoteName,
  type PadData,
  type ScaleName,
  type SynthEngineType,
  type SynthOscType,
  type SynthParams,
} from '../types/audio'
import { SYNTH_PRESETS } from '../audio/synthPresets'
import { RotaryKnob } from './RotaryKnob'
import { OledVisualizer } from './OledVisualizer'

interface SynthViewProps {
  params: SynthParams
  onChangeParams: (patch: Partial<SynthParams>) => void
  onSelectPreset: (preset: SynthParams) => void
  activeNotes: Set<string>
  onNoteOn: (note: string) => void
  onNoteOff: (note: string) => void
  pads: PadData[]
  captureTargetPadId: string
  onChangeCaptureTargetPad: (padId: string) => void
  isRecordingSynthToPad: boolean
  onToggleSynthRecordToPad: () => void
  onQuickBounceChordToPad: () => void
}

const ENGINES: { id: SynthEngineType; label: string; desc: string }[] = [
  { id: 'poly', label: 'POLY SUB', desc: 'Tone.PolySynth' },
  { id: 'fm', label: 'FM BELL', desc: 'Tone.FMSynth' },
  { id: 'duo', label: 'DUO AM', desc: 'Tone.AMSynth' },
  { id: 'mono', label: 'MONO ACID', desc: 'Tone.MonoSynth' },
]

const OSCS: { id: SynthOscType; label: string }[] = [
  { id: 'sawtooth', label: 'SAW' },
  { id: 'fatsawtooth', label: 'FAT SAW' },
  { id: 'square', label: 'SQR' },
  { id: 'fatsquare', label: 'FAT SQR' },
  { id: 'triangle', label: 'TRI' },
  { id: 'sine', label: 'SIN' },
]

const KEYBOARD_SHORTHAND = ['A', 'W', 'S', 'E', 'D', 'F', 'T', 'G', 'Y', 'H', 'U', 'J', 'K']

export const SynthView: React.FC<SynthViewProps> = ({
  params,
  onChangeParams,
  onSelectPreset,
  activeNotes,
  onNoteOn,
  onNoteOff,
  pads,
  captureTargetPadId,
  onChangeCaptureTargetPad,
  isRecordingSynthToPad,
  onToggleSynthRecordToPad,
  onQuickBounceChordToPad,
}) => {
  const [pointerDown, setPointerDown] = useState(false)

  // Build 2 octaves of keys starting at params.octave
  const keys = useMemo(() => {
    const result: { note: string; name: NoteName; isBlack: boolean; inScale: boolean; keyHint?: string }[] = []
    const rootIdx = NOTES_ORDER.indexOf(params.rootNote)
    const intervals = SCALE_INTERVALS[params.scaleLock]

    for (let octOffset = 0; octOffset < 2; octOffset++) {
      const oct = params.octave + octOffset
      NOTES_ORDER.forEach((name, i) => {
        const semi = octOffset * 12 + i
        const rel = (i - rootIdx + 12) % 12
        const inScale = intervals.includes(rel)
        const isBlack = name.includes('#')
        result.push({
          note: `${name}${oct}`,
          name,
          isBlack,
          inScale,
          keyHint: semi < KEYBOARD_SHORTHAND.length ? KEYBOARD_SHORTHAND[semi] : undefined,
        })
      })
    }
    return result
  }, [params.octave, params.rootNote, params.scaleLock])

  // Build 6 musical chord triggers in current root & minor/major scale
  const chords = useMemo(() => {
    const rootIdx = NOTES_ORDER.indexOf(params.rootNote)
    const oct = params.octave
    const noteAt = (semitones: number) => {
      const total = rootIdx + semitones
      const n = NOTES_ORDER[((total % 12) + 12) % 12]
      const o = oct + Math.floor(total / 12)
      return `${n}${o}`
    }
    return [
      { label: `${params.rootNote}m9`, notes: [noteAt(0), noteAt(3), noteAt(7), noteAt(10), noteAt(14)] },
      { label: 'III maj7', notes: [noteAt(3), noteAt(7), noteAt(10), noteAt(14)] },
      { label: 'iv min7', notes: [noteAt(5), noteAt(8), noteAt(12), noteAt(15)] },
      { label: 'v min7', notes: [noteAt(7), noteAt(10), noteAt(14), noteAt(17)] },
      { label: 'VI maj7', notes: [noteAt(8), noteAt(12), noteAt(15), noteAt(19)] },
      { label: 'VII 9', notes: [noteAt(10), noteAt(14), noteAt(17), noteAt(20)] },
    ]
  }, [params.rootNote, params.octave])

  const randomizePatch = () => {
    const engines: SynthEngineType[] = ['poly', 'fm', 'duo', 'mono']
    const oscs: SynthOscType[] = ['sawtooth', 'fatsawtooth', 'square', 'fatsquare', 'triangle', 'sine']
    onChangeParams({
      presetName: 'CUSTOM MUTATION',
      engine: engines[Math.floor(Math.random() * engines.length)],
      oscType: oscs[Math.floor(Math.random() * oscs.length)],
      detune: Math.round((Math.random() - 0.5) * 40),
      fmHarmonicity: Number((0.5 + Math.random() * 5.5).toFixed(1)),
      fmModIndex: Number((1 + Math.random() * 14).toFixed(1)),
      filterCutoff: Math.round(350 + Math.random() * 5200),
      filterResonance: Number((1 + Math.random() * 10).toFixed(1)),
      attack: Number((0.005 + Math.random() * 0.14).toFixed(3)),
      decay: Number((0.12 + Math.random() * 0.65).toFixed(2)),
      sustain: Number((0.15 + Math.random() * 0.7).toFixed(2)),
      release: Number((0.15 + Math.random() * 1.1).toFixed(2)),
      chorusMix: Number((Math.random() * 0.65).toFixed(2)),
      delayMix: Number((Math.random() * 0.42).toFixed(2)),
      reverbMix: Number((Math.random() * 0.48).toFixed(2)),
      drive: Number((Math.random() * 0.45).toFixed(2)),
    })
  }

  // SVG ADSR curve points
  const adsrPath = useMemo(() => {
    const aX = Math.min(34, (params.attack / 1.5) * 34 + 4)
    const dX = aX + Math.min(34, (params.decay / 1.5) * 34 + 6)
    const sY = 42 - params.sustain * 34
    const rX = Math.min(118, dX + 18 + (params.release / 2.5) * 30)
    return `M 2 42 L ${aX} 6 L ${dX} ${sY} L ${dX + 18} ${sY} L ${rX} 42`
  }, [params.attack, params.decay, params.sustain, params.release])

  const whiteKeys = keys.filter((k) => !k.isBlack)

  return (
    <div className="flex flex-col gap-4">
      {/* Top Synth Header: Engine + Presets + Sample-to-Pad Bridge */}
      <div className="hardware-panel flex flex-col gap-3 rounded-2xl p-3.5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          {/* Tone.js Engine Switcher */}
          <div className="flex flex-wrap items-center gap-1 rounded-xl bg-[#121110] p-1">
            {ENGINES.map((eng) => (
              <button
                key={eng.id}
                type="button"
                onClick={() => onChangeParams({ engine: eng.id })}
                className={`rounded-lg px-2.5 py-1.5 text-left transition ${
                  params.engine === eng.id
                    ? 'bg-[#FFB020] text-[#141312] shadow'
                    : 'text-[#9C9489] hover:bg-white/5 hover:text-white'
                }`}
              >
                <div className="text-[11px] font-extrabold leading-none">{eng.label}</div>
                <div
                  className={`font-mono-tech mt-0.5 text-[9px] leading-none ${
                    params.engine === eng.id ? 'text-black/70' : 'text-[#69625A]'
                  }`}
                >
                  {eng.desc}
                </div>
              </button>
            ))}
          </div>

          {/* Preset Selector & Randomizer */}
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={params.presetName}
              onChange={(e) => {
                const found = SYNTH_PRESETS.find((p) => p.presetName === e.target.value)
                if (found) onSelectPreset(found)
              }}
              className="font-mono-tech rounded-lg border border-white/10 bg-[#121110] px-2.5 py-1.5 text-xs font-bold text-[#FFB020] outline-none focus:border-[#FFB020]"
            >
              {SYNTH_PRESETS.map((p) => (
                <option key={p.presetName} value={p.presetName}>
                  {p.presetName}
                </option>
              ))}
              {!SYNTH_PRESETS.some((p) => p.presetName === params.presetName) && (
                <option value={params.presetName}>{params.presetName}</option>
              )}
            </select>

            <button
              type="button"
              onClick={randomizePatch}
              className="flex items-center gap-1 rounded-lg bg-[#2B2825] px-2.5 py-1.5 text-xs font-bold text-[#F5F0E8] transition hover:bg-[#3A3531]"
              title="Mutate synth patch"
            >
              <Shuffle className="h-3.5 w-3.5 text-[#2CEAA3]" /> MUTATE
            </button>
          </div>

          {/* Signature Bridge: Sample Tone.js Synth -> Koala Pad */}
          <div className="flex flex-wrap items-center gap-1.5 rounded-xl border border-[#FF4D2E]/25 bg-[#FF4D2E]/10 px-2.5 py-1.5">
            <span className="font-mono-tech text-[10px] font-bold tracking-wider text-[#FF4D2E] uppercase">
              SYNTH → PAD
            </span>
            <select
              value={captureTargetPadId}
              onChange={(e) => onChangeCaptureTargetPad(e.target.value)}
              className="font-mono-tech rounded bg-[#141312] px-1.5 py-1 text-[11px] font-bold text-[#F5F0E8] outline-none ring-1 ring-white/10"
            >
              {pads.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.id} ({p.hasSample ? p.name : 'EMPTY'})
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={onToggleSynthRecordToPad}
              className={`flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-bold transition ${
                isRecordingSynthToPad
                  ? 'rec-pulse bg-[#FF4D2E] text-white'
                  : 'bg-[#FF4D2E] text-white hover:bg-[#ff6246]'
              }`}
              title="Record live Tone.js synth performance directly into the target Koala pad"
            >
              {isRecordingSynthToPad ? (
                <>
                  <Square className="h-3 w-3 fill-current" /> STOP & SAVE
                </>
              ) : (
                <>
                  <Disc className="h-3.5 w-3.5" /> REC TO PAD
                </>
              )}
            </button>
            <button
              type="button"
              disabled={isRecordingSynthToPad}
              onClick={onQuickBounceChordToPad}
              className="flex items-center gap-1 rounded-lg bg-[#2B2825] px-2 py-1 text-[11px] font-bold text-[#FFB020] transition hover:bg-[#3A3531] disabled:opacity-40"
              title="Instantly bounce a musical chord from this Tone.js synth patch to the target pad"
            >
              <Sparkles className="h-3 w-3" /> BOUNCE CHORD
            </button>
          </div>
        </div>

        {/* Sculpting Modules Grid */}
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-4">
          {/* Module 1: OSCILLATOR */}
          <div className="flex flex-col gap-2.5 rounded-xl bg-[#141312] p-3 ring-1 ring-white/5">
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-extrabold tracking-widest text-[#FFB020] uppercase">
                01 // OSCILLATOR
              </span>
              <span className="font-mono-tech text-[10px] text-[#69625A]">
                {params.engine.toUpperCase()}
              </span>
            </div>
            <div className="grid grid-cols-3 gap-1">
              {OSCS.map((osc) => (
                <button
                  key={osc.id}
                  type="button"
                  onClick={() => onChangeParams({ oscType: osc.id })}
                  className={`font-mono-tech rounded py-1 text-[10px] font-bold transition ${
                    params.oscType === osc.id
                      ? 'bg-[#FFB020] text-[#141312]'
                      : 'bg-[#23201E] text-[#9C9489] hover:text-white'
                  }`}
                >
                  {osc.label}
                </button>
              ))}
            </div>
            <div className="mt-auto grid grid-cols-3 gap-2 pt-1">
              <RotaryKnob
                label="DETUNE"
                value={params.detune}
                min={-50}
                max={50}
                step={1}
                defaultValue={0}
                bipolar
                accent="#FFB020"
                formatValue={(v) => `${Math.round(v)}c`}
                onChange={(detune) => onChangeParams({ detune })}
              />
              <RotaryKnob
                label={params.engine === 'mono' ? 'GLIDE' : 'FM HARM'}
                value={params.engine === 'mono' ? params.glide : params.fmHarmonicity}
                min={params.engine === 'mono' ? 0 : 0.5}
                max={params.engine === 'mono' ? 0.3 : 8}
                step={params.engine === 'mono' ? 0.005 : 0.1}
                defaultValue={params.engine === 'mono' ? 0.04 : 2}
                accent="#FFB020"
                formatValue={(v) =>
                  params.engine === 'mono' ? `${Math.round(v * 1000)}ms` : v.toFixed(1)
                }
                onChange={(val) =>
                  params.engine === 'mono'
                    ? onChangeParams({ glide: val })
                    : onChangeParams({ fmHarmonicity: val })
                }
              />
              <RotaryKnob
                label="FM IDX"
                value={params.fmModIndex}
                min={0}
                max={24}
                step={0.5}
                defaultValue={5}
                accent="#FFB020"
                formatValue={(v) => v.toFixed(1)}
                onChange={(fmModIndex) => onChangeParams({ fmModIndex })}
              />
            </div>
          </div>

          {/* Module 2: FILTER & LFO */}
          <div className="flex flex-col gap-2.5 rounded-xl bg-[#141312] p-3 ring-1 ring-white/5">
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-extrabold tracking-widest text-[#2CEAA3] uppercase">
                02 // FILTER + LFO
              </span>
              <div className="flex gap-1">
                {(['lowpass', 'bandpass', 'highpass'] as const).map((ft) => (
                  <button
                    key={ft}
                    type="button"
                    onClick={() => onChangeParams({ filterType: ft })}
                    className={`font-mono-tech rounded px-1.5 py-0.5 text-[9px] font-bold uppercase ${
                      params.filterType === ft
                        ? 'bg-[#2CEAA3] text-[#11100F]'
                        : 'bg-[#23201E] text-[#9C9489]'
                    }`}
                  >
                    {ft === 'lowpass' ? 'LPF' : ft === 'bandpass' ? 'BPF' : 'HPF'}
                  </button>
                ))}
              </div>
            </div>
            <div className="grid grid-cols-4 gap-1.5 pt-1">
              <RotaryKnob
                label="CUTOFF"
                value={params.filterCutoff}
                min={80}
                max={12000}
                step={20}
                defaultValue={2200}
                accent="#2CEAA3"
                formatValue={(v) => (v >= 1000 ? `${(v / 1000).toFixed(1)}k` : `${Math.round(v)}`)}
                onChange={(filterCutoff) => onChangeParams({ filterCutoff })}
              />
              <RotaryKnob
                label="RESO"
                value={params.filterResonance}
                min={0.5}
                max={18}
                step={0.2}
                defaultValue={2}
                accent="#2CEAA3"
                formatValue={(v) => v.toFixed(1)}
                onChange={(filterResonance) => onChangeParams({ filterResonance })}
              />
              <RotaryKnob
                label="LFO HZ"
                value={params.lfoRate}
                min={0.1}
                max={14}
                step={0.1}
                defaultValue={1.5}
                accent="#20C4CB"
                formatValue={(v) => `${v.toFixed(1)}Hz`}
                onChange={(lfoRate) => onChangeParams({ lfoRate })}
              />
              <RotaryKnob
                label="LFO AMT"
                value={params.lfoDepth}
                min={0}
                max={1}
                step={0.02}
                defaultValue={0.15}
                accent="#20C4CB"
                formatValue={(v) => `${Math.round(v * 100)}%`}
                onChange={(lfoDepth) => onChangeParams({ lfoDepth })}
              />
            </div>
            <OledVisualizer height={38} accent="#FFB020" compact />
          </div>

          {/* Module 3: ENVELOPE (ADSR) */}
          <div className="flex flex-col gap-2.5 rounded-xl bg-[#141312] p-3 ring-1 ring-white/5">
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-extrabold tracking-widest text-[#FF4D2E] uppercase">
                03 // AMP ADSR
              </span>
              <span className="font-mono-tech text-[10px] text-[#9C9489]">ENVELOPE</span>
            </div>
            {/* Visual ADSR OLED curve */}
            <div className="oled-screen flex h-12 items-center justify-center rounded-lg px-2">
              <svg viewBox="0 0 120 46" className="h-full w-full">
                <path
                  d={`${adsrPath} L 2 42 Z`}
                  fill="rgba(255, 77, 46, 0.16)"
                />
                <path
                  d={adsrPath}
                  fill="none"
                  stroke="#FF4D2E"
                  strokeWidth={2}
                  strokeLinejoin="round"
                />
              </svg>
            </div>
            <div className="grid grid-cols-4 gap-1.5">
              <RotaryKnob
                label="ATK"
                value={params.attack}
                min={0.002}
                max={1.5}
                step={0.005}
                defaultValue={0.02}
                accent="#FF4D2E"
                formatValue={(v) => (v < 0.1 ? `${Math.round(v * 1000)}m` : `${v.toFixed(2)}s`)}
                onChange={(attack) => onChangeParams({ attack })}
              />
              <RotaryKnob
                label="DEC"
                value={params.decay}
                min={0.02}
                max={1.8}
                step={0.02}
                defaultValue={0.35}
                accent="#FF4D2E"
                formatValue={(v) => `${v.toFixed(2)}s`}
                onChange={(decay) => onChangeParams({ decay })}
              />
              <RotaryKnob
                label="SUS"
                value={params.sustain}
                min={0}
                max={1}
                step={0.02}
                defaultValue={0.6}
                accent="#FF4D2E"
                formatValue={(v) => `${Math.round(v * 100)}%`}
                onChange={(sustain) => onChangeParams({ sustain })}
              />
              <RotaryKnob
                label="REL"
                value={params.release}
                min={0.03}
                max={3.0}
                step={0.03}
                defaultValue={0.5}
                accent="#FF4D2E"
                formatValue={(v) => `${v.toFixed(2)}s`}
                onChange={(release) => onChangeParams({ release })}
              />
            </div>
          </div>

          {/* Module 4: SYNTH FX + ARPEGGIATOR */}
          <div className="flex flex-col gap-2.5 rounded-xl bg-[#141312] p-3 ring-1 ring-white/5">
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-extrabold tracking-widest text-[#3B82F6] uppercase">
                04 // FX + ARP
              </span>
              <button
                type="button"
                onClick={() => onChangeParams({ arpEnabled: !params.arpEnabled })}
                className={`flex items-center gap-1 rounded-md px-2 py-0.5 text-[10px] font-extrabold transition ${
                  params.arpEnabled
                    ? 'bg-[#FFB020] text-[#141312]'
                    : 'bg-[#23201E] text-[#9C9489] hover:text-white'
                }`}
              >
                <Zap className="h-3 w-3" /> ARP {params.arpEnabled ? 'ON' : 'OFF'}
              </button>
            </div>
            <div className="grid grid-cols-4 gap-1.5">
              <RotaryKnob
                label="DRIVE"
                value={params.drive}
                min={0}
                max={1}
                step={0.02}
                defaultValue={0.1}
                accent="#FF7A2E"
                formatValue={(v) => `${Math.round(v * 100)}%`}
                onChange={(drive) => onChangeParams({ drive })}
              />
              <RotaryKnob
                label="CHORUS"
                value={params.chorusMix}
                min={0}
                max={1}
                step={0.02}
                defaultValue={0.3}
                accent="#3B82F6"
                formatValue={(v) => `${Math.round(v * 100)}%`}
                onChange={(chorusMix) => onChangeParams({ chorusMix })}
              />
              <RotaryKnob
                label="DELAY"
                value={params.delayMix}
                min={0}
                max={0.8}
                step={0.02}
                defaultValue={0.2}
                accent="#A855F7"
                formatValue={(v) => `${Math.round(v * 100)}%`}
                onChange={(delayMix) => onChangeParams({ delayMix })}
              />
              <RotaryKnob
                label="REVERB"
                value={params.reverbMix}
                min={0}
                max={0.85}
                step={0.02}
                defaultValue={0.3}
                accent="#EC4899"
                formatValue={(v) => `${Math.round(v * 100)}%`}
                onChange={(reverbMix) => onChangeParams({ reverbMix })}
              />
            </div>

            {/* Arp mode & rate row */}
            <div className="mt-auto flex items-center justify-between gap-1 rounded-lg bg-[#1D1B1A] p-1.5">
              <div className="flex gap-1">
                {(['up', 'down', 'updown', 'random'] as const).map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => onChangeParams({ arpMode: m })}
                    className={`font-mono-tech rounded px-1.5 py-0.5 text-[9px] font-bold uppercase ${
                      params.arpMode === m
                        ? 'bg-[#3B82F6] text-white'
                        : 'text-[#9C9489] hover:text-white'
                    }`}
                  >
                    {m === 'updown' ? 'U/D' : m === 'random' ? 'RND' : m}
                  </button>
                ))}
              </div>
              <div className="flex gap-1">
                {(['8n', '16n', '32n'] as const).map((r) => (
                  <button
                    key={r}
                    type="button"
                    onClick={() => onChangeParams({ arpRate: r })}
                    className={`font-mono-tech rounded px-1.5 py-0.5 text-[9px] font-bold ${
                      params.arpRate === r
                        ? 'bg-[#FFB020] text-[#141312]'
                        : 'text-[#9C9489] hover:text-white'
                    }`}
                  >
                    {r}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Bottom Playable Hardware Keyboard + Chord Pads */}
      <div className="hardware-panel flex flex-col gap-3 rounded-2xl p-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          {/* Chord Pads */}
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[10px] font-bold tracking-wider text-[#9C9489] uppercase">
              CHORDS
            </span>
            {chords.map((ch) => (
              <button
                key={ch.label}
                type="button"
                onPointerDown={(e) => {
                  e.preventDefault()
                  ch.notes.forEach((n) => onNoteOn(n))
                }}
                onPointerUp={() => ch.notes.forEach((n) => onNoteOff(n))}
                onPointerLeave={() => ch.notes.forEach((n) => onNoteOff(n))}
                className="font-mono-tech rounded-lg border border-white/10 bg-[#252220] px-2.5 py-1.5 text-[11px] font-bold text-[#F5F0E8] transition hover:border-[#FFB020]/60 hover:bg-[#322E2B] active:scale-95 active:bg-[#FFB020] active:text-[#141312]"
              >
                {ch.label}
              </button>
            ))}
          </div>

          {/* Scale Lock & Octave */}
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-1 rounded-lg bg-[#141312] px-2 py-1">
              <span className="text-[10px] font-bold text-[#9C9489]">SCALE</span>
              <select
                value={params.rootNote}
                onChange={(e) => onChangeParams({ rootNote: e.target.value as NoteName })}
                className="font-mono-tech bg-transparent text-xs font-bold text-[#2CEAA3] outline-none"
              >
                {NOTES_ORDER.map((n) => (
                  <option key={n} value={n} className="bg-[#1B1918]">
                    {n}
                  </option>
                ))}
              </select>
              <select
                value={params.scaleLock}
                onChange={(e) => onChangeParams({ scaleLock: e.target.value as ScaleName })}
                className="font-mono-tech bg-transparent text-xs font-bold text-[#F5F0E8] uppercase outline-none"
              >
                {(['chromatic', 'minor', 'major', 'dorian', 'pentatonic', 'blues'] as ScaleName[]).map(
                  (sc) => (
                    <option key={sc} value={sc} className="bg-[#1B1918]">
                      {sc}
                    </option>
                  )
                )}
              </select>
            </div>

            <div className="flex items-center gap-1 rounded-lg bg-[#141312] px-1.5 py-1">
              <button
                type="button"
                onClick={() => onChangeParams({ octave: Math.max(1, params.octave - 1) })}
                className="rounded p-0.5 text-[#9C9489] hover:bg-white/10 hover:text-white"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <span className="font-mono-tech px-1 text-xs font-bold text-[#FFB020]">
                OCT {params.octave}
              </span>
              <button
                type="button"
                onClick={() => onChangeParams({ octave: Math.min(5, params.octave + 1) })}
                className="rounded p-0.5 text-[#9C9489] hover:bg-white/10 hover:text-white"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>
          </div>
        </div>

        {/* 2-Octave Tactile Piano Keyboard */}
        <div
          className="relative h-36 w-full select-none overflow-hidden rounded-xl bg-[#0E0D0C] p-1.5"
          style={{ touchAction: 'none' }}
          onPointerUp={() => setPointerDown(false)}
          onPointerLeave={() => setPointerDown(false)}
        >
          {/* White Keys */}
          <div className="flex h-full gap-1">
            {whiteKeys.map((k) => {
              const isActive = activeNotes.has(k.note)
              return (
                <button
                  key={k.note}
                  type="button"
                  onPointerDown={(e) => {
                    e.preventDefault()
                    setPointerDown(true)
                    onNoteOn(k.note)
                  }}
                  onPointerEnter={() => {
                    if (pointerDown) onNoteOn(k.note)
                  }}
                  onPointerUp={() => onNoteOff(k.note)}
                  onPointerLeave={() => onNoteOff(k.note)}
                  className={`relative flex flex-1 flex-col items-center justify-end rounded-b-lg border pb-2 transition-colors ${
                    isActive
                      ? 'border-[#FFB020] bg-[#FFB020] text-[#141312]'
                      : 'border-black/40 bg-[#EFE9DF] text-[#3A3531] hover:bg-white'
                  }`}
                >
                  {k.inScale && params.scaleLock !== 'chromatic' && (
                    <span
                      className={`mb-1 h-1.5 w-1.5 rounded-full ${
                        k.name === params.rootNote ? 'bg-[#FF4D2E]' : 'bg-[#2CEAA3]'
                      }`}
                    />
                  )}
                  <span className="font-mono-tech text-[10px] font-bold">{k.note}</span>
                  {k.keyHint && (
                    <span className="font-mono-tech text-[9px] opacity-55">{k.keyHint}</span>
                  )}
                </button>
              )
            })}
          </div>

          {/* Black Keys Overlay */}
          <div className="pointer-events-none absolute inset-x-1.5 top-1.5 h-[58%]">
            {keys.map((k, idx) => {
              if (!k.isBlack) return null
              const whiteBefore = keys.slice(0, idx).filter((x) => !x.isBlack).length
              const leftPct = (whiteBefore / whiteKeys.length) * 100
              const widthPct = (1 / whiteKeys.length) * 64
              const isActive = activeNotes.has(k.note)
              return (
                <button
                  key={k.note}
                  type="button"
                  onPointerDown={(e) => {
                    e.preventDefault()
                    e.stopPropagation()
                    setPointerDown(true)
                    onNoteOn(k.note)
                  }}
                  onPointerEnter={() => {
                    if (pointerDown) onNoteOn(k.note)
                  }}
                  onPointerUp={(e) => {
                    e.stopPropagation()
                    onNoteOff(k.note)
                  }}
                  onPointerLeave={() => onNoteOff(k.note)}
                  style={{
                    left: `calc(${leftPct}% - ${widthPct / 2}%)`,
                    width: `${widthPct}%`,
                  }}
                  className={`pointer-events-auto absolute top-0 flex h-full flex-col items-center justify-end rounded-b-md border pb-1.5 shadow-lg transition-colors ${
                    isActive
                      ? 'border-[#FF4D2E] bg-[#FF4D2E] text-white'
                      : 'border-white/10 bg-[#1B1918] text-[#9C9489] hover:bg-[#2B2825]'
                  }`}
                >
                  {k.inScale && params.scaleLock !== 'chromatic' && (
                    <span className="mb-1 h-1.5 w-1.5 rounded-full bg-[#2CEAA3]" />
                  )}
                  {k.keyHint && (
                    <span className="font-mono-tech text-[8px] font-bold">{k.keyHint}</span>
                  )}
                </button>
              )
            })}
          </div>
        </div>
      </div>
    </div>
  )
}
