import React, { useMemo, useRef, useState } from 'react'
import {
  Shuffle,
  Disc,
  Square,
  Sparkles,
  ChevronLeft,
  ChevronRight,
  Zap,
  Play,
  Terminal,
  Save,
  Lock,
  Unlock,
  GitCompare,
  Library,
  Share2,
  ListMusic,
  Layers,
} from 'lucide-react'
import {
  NOTES_ORDER,
  SCALE_INTERVALS,
  type JunoChorusMode,
  type LfoSyncDivision,
  type LfoTarget,
  type LfoWaveform,
  type NoteName,
  type PadData,
  type ScaleName,
  type SynthEngineType,
  type SynthOscType,
  type SynthParams,
} from '../types/audio'
import { SYNTH_PRESETS } from '../audio/synthPresets'
import { STRUDEL_PRESETS } from '../audio/strudelMini'
import { morphSynthParams } from '../audio/patchTools'
import { RotaryKnob } from './RotaryKnob'
import { VerticalFader } from './VerticalFader'
import { XYPad } from './XYPad'
import { FilterCurve } from './FilterCurve'
import { OledVisualizer } from './OledVisualizer'
import { PatchVaultModal } from './PatchVaultModal'

interface SynthViewProps {
  params: SynthParams
  onChangeParams: (patch: Partial<SynthParams>) => void
  onSelectPreset: (preset: SynthParams) => void
  userPresets: SynthParams[]
  onSaveUserPreset: (name: string) => void
  onDeleteUserPreset: (name: string) => void
  favorites: Set<string>
  onToggleFavorite: (name: string) => void
  auditioningName: string | null
  onAuditionPatch: (patch: SynthParams) => void
  onStopAudition: () => void
  onShareCurrentPatch: () => void
  onExportBank: () => void
  onImportBankFile: (file: File) => void
  activeNotes: Set<string>
  onNoteOn: (note: string) => void
  onNoteOff: (note: string) => void
  onReleaseAllNotes: () => void
  onPitchBend: (semitones: number) => void
  onModWheel: (amount: number) => void
  pads: PadData[]
  captureTargetPadId: string
  onChangeCaptureTargetPad: (padId: string) => void
  isRecordingSynthToPad: boolean
  onToggleSynthRecordToPad: () => void
  onQuickBounceChordToPad: () => void
  onBounceChordBankToPads: () => void
  // Strudel Multi-Lane Live Coding Engine
  strudelCode: string
  onChangeStrudelCode: (code: string) => void
  strudelCodeB: string
  onChangeStrudelCodeB: (code: string) => void
  strudelEnabledA: boolean
  onToggleStrudelLaneA: () => void
  strudelEnabledB: boolean
  onToggleStrudelLaneB: () => void
  isStrudelRunning: boolean
  strudelStep: number
  onToggleStrudelRun: () => void
  onBounceStrudelToPad: () => void
  onExportStrudelToSeq: () => void
  // MIDI-controllable morph
  morphAmount: number
  onChangeMorphAmount: (val: number) => void
}

const ENGINES: { id: SynthEngineType; label: string; desc: string }[] = [
  { id: 'poly', label: 'JUNO POLY', desc: 'PolySynth + Sub' },
  { id: 'fm', label: 'DX FM', desc: 'Tone.FMSynth' },
  { id: 'duo', label: 'NV-1 DUO', desc: 'Tone.AMSynth' },
  { id: 'mono', label: '303 / 101', desc: 'Mono Acid' },
  { id: 'sampler', label: 'OP-1 SAMPLE', desc: 'Hybrid Sampler' },
]

const SAMPLE_ROOT_OPTIONS = ['C2', 'F2', 'A2', 'C3', 'D3', 'F3', 'G3', 'A3', 'C4']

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
  userPresets,
  onSaveUserPreset,
  onDeleteUserPreset,
  favorites,
  onToggleFavorite,
  auditioningName,
  onAuditionPatch,
  onStopAudition,
  onShareCurrentPatch,
  onExportBank,
  onImportBankFile,
  activeNotes,
  onNoteOn,
  onNoteOff,
  onReleaseAllNotes,
  onPitchBend,
  onModWheel,
  pads,
  captureTargetPadId,
  onChangeCaptureTargetPad,
  isRecordingSynthToPad,
  onToggleSynthRecordToPad,
  onQuickBounceChordToPad,
  onBounceChordBankToPads,
  strudelCode,
  onChangeStrudelCode,
  strudelCodeB,
  onChangeStrudelCodeB,
  strudelEnabledA,
  onToggleStrudelLaneA,
  strudelEnabledB,
  onToggleStrudelLaneB,
  isStrudelRunning,
  strudelStep,
  onToggleStrudelRun,
  onBounceStrudelToPad,
  onExportStrudelToSeq,
  morphAmount,
  onChangeMorphAmount,
}) => {
  const [pointerDown, setPointerDown] = useState(false)
  const [vaultOpen, setVaultOpen] = useState(false)
  const [holdLatch, setHoldLatch] = useState(false)
  const [pitchWheelVal, setPitchWheelVal] = useState(0) // -2..2
  const [modWheelVal, setModWheelVal] = useState(0) // 0..1
  const loadedPadsOrdered = useMemo(() => {
    const bankOrder: Record<string, number> = { B: 0, D: 1, C: 2, A: 3 }
    return pads
      .filter((p) => p.hasSample)
      .sort((a, b) => (bankOrder[a.bank] - bankOrder[b.bank]) || (a.index - b.index))
  }, [pads])

  const activeSamplePad = useMemo(
    () =>
      pads.find((p) => p.id === (params.samplePadId ?? 'B0')) ??
      loadedPadsOrdered[0] ??
      null,
    [pads, params.samplePadId, loadedPadsOrdered]
  )

  const [morphPatchA, setMorphPatchA] = useState<SynthParams>(() => ({ ...SYNTH_PRESETS[6] })) // Juno-106 Brass Pad
  const [morphPatchB, setMorphPatchB] = useState<SynthParams>(() => ({ ...SYNTH_PRESETS[0] })) // OP-1 Lo-Fi Piano

  const pitchRef = useRef<HTMLDivElement | null>(null)
  const modRef = useRef<HTMLDivElement | null>(null)

  const allPresets = useMemo(
    () => [...SYNTH_PRESETS, ...userPresets],
    [userPresets]
  )

  const stepPreset = (dir: -1 | 1) => {
    const idx = allPresets.findIndex((p) => p.presetName === params.presetName)
    const nextIdx = idx === -1 ? 0 : (idx + dir + allPresets.length) % allPresets.length
    const next = allPresets[nextIdx]
    setMorphPatchA({ ...next })
    onChangeMorphAmount(0)
    onSelectPreset(next)
  }

  const handleSelectBasePatch = (patch: SynthParams) => {
    setMorphPatchA({ ...patch })
    onChangeMorphAmount(0)
    onSelectPreset(patch)
  }

  const handleMorphChange = (val: number) => {
    onChangeMorphAmount(val)
    onSelectPreset(morphSynthParams(morphPatchA, morphPatchB, val))
  }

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
    const choruses: JunoChorusMode[] = ['off', 'I', 'II', 'I+II']
    const targets: LfoTarget[] = ['filter', 'pitch', 'amp']
    onChangeParams({
      presetName: 'MUTATED PATCH',
      engine: engines[Math.floor(Math.random() * engines.length)],
      oscType: oscs[Math.floor(Math.random() * oscs.length)],
      detune: Math.round((Math.random() - 0.5) * 44),
      subLevel: Number((Math.random() * 0.85).toFixed(2)),
      noiseLevel: Number((Math.random() * 0.14).toFixed(2)),
      fmHarmonicity: Number((0.5 + Math.random() * 5.5).toFixed(1)),
      fmModIndex: Number((1 + Math.random() * 14).toFixed(1)),
      hpfLevel: (Math.floor(Math.random() * 3) as 0 | 1 | 2),
      filterCutoff: Math.round(280 + Math.random() * 5400),
      filterResonance: Number((1 + Math.random() * 12).toFixed(1)),
      filterEnvAmount: Number((0.4 + Math.random() * 3.4).toFixed(1)),
      filterDecay: Number((0.1 + Math.random() * 0.7).toFixed(2)),
      attack: Number((0.004 + Math.random() * 0.15).toFixed(3)),
      decay: Number((0.12 + Math.random() * 0.65).toFixed(2)),
      sustain: Number((0.12 + Math.random() * 0.75).toFixed(2)),
      release: Number((0.12 + Math.random() * 1.1).toFixed(2)),
      lfoTarget: targets[Math.floor(Math.random() * targets.length)],
      lfoRate: Number((0.4 + Math.random() * 7).toFixed(1)),
      lfoDepth: Number((Math.random() * 0.35).toFixed(2)),
      junoChorus: choruses[Math.floor(Math.random() * choruses.length)],
      delayMix: Number((Math.random() * 0.42).toFixed(2)),
      reverbMix: Number((Math.random() * 0.52).toFixed(2)),
      drive: Number((Math.random() * 0.48).toFixed(2)),
    })
  }

  const handleSavePatch = () => {
    const label = window.prompt('Save custom SynthLib patch as:', `${params.presetName} *`)
    if (label && label.trim()) {
      onSaveUserPreset(label.trim())
    }
  }

  const adsrPath = useMemo(() => {
    const aX = Math.min(34, (params.attack / 1.5) * 34 + 4)
    const dX = aX + Math.min(34, (params.decay / 1.5) * 34 + 6)
    const sY = 42 - params.sustain * 34
    const rX = Math.min(118, dX + 18 + (params.release / 2.5) * 30)
    return `M 2 42 L ${aX} 6 L ${dX} ${sY} L ${dX + 18} ${sY} L ${rX} 42`
  }, [params.attack, params.decay, params.sustain, params.release])

  const whiteKeys = keys.filter((k) => !k.isBlack)

  const handleKeyDown = (note: string) => {
    if (holdLatch && activeNotes.has(note)) {
      onNoteOff(note)
      return
    }
    onNoteOn(note)
  }

  const handleKeyUp = (note: string) => {
    if (holdLatch) return
    onNoteOff(note)
  }

  return (
    <div className="flex flex-col gap-3.5">
      {/* TOP BAR: Engine + SynthLib Categorized Patch Browser + Synth -> Pad Bridge */}
      <div className="hardware-panel flex flex-col gap-3 rounded-2xl p-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          {/* Tone.js Architecture Switcher */}
          <div className="flex flex-wrap items-center gap-1 rounded-xl bg-[#121110] p-1">
            {ENGINES.map((eng) => {
              const active = params.engine === eng.id
              const isSampler = eng.id === 'sampler'
              return (
                <button
                  key={eng.id}
                  type="button"
                  onClick={() => onChangeParams({ engine: eng.id })}
                  className={`rounded-lg px-2.5 py-1.5 text-left transition ${
                    active
                      ? isSampler
                        ? 'bg-[#2CEAA3] text-[#11100F] shadow-[0_0_12px_rgba(44,234,163,0.4)]'
                        : 'bg-[#FFB020] text-[#141312] shadow'
                      : 'text-[#9C9489] hover:bg-white/5 hover:text-white'
                  }`}
                >
                  <div className="text-[11px] font-extrabold leading-none">{eng.label}</div>
                  <div
                    className={`font-mono-tech mt-0.5 text-[9px] leading-none ${
                      active ? 'text-black/70' : 'text-[#69625A]'
                    }`}
                  >
                    {eng.desc}
                  </div>
                </button>
              )
            })}
          </div>

          {/* SynthLib Visual Patch Vault Launcher + Stepper + Save/Share */}
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => setVaultOpen(true)}
              className="flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#FFB020] to-[#FF7A2E] px-3 py-1.5 text-xs font-extrabold text-[#11100F] shadow-[0_0_16px_rgba(255,176,32,0.3)] transition hover:brightness-110"
              title="Open SynthLib Visual Patch Vault with 42+ presets and live demo audition"
            >
              <Library className="h-3.5 w-3.5" />
              <span>PATCH VAULT</span>
              <span className="font-mono-tech rounded bg-black/25 px-1.5 py-0.5 text-[10px]">
                {allPresets.length}
              </span>
            </button>

            <div className="oled-screen flex items-center gap-1 rounded-xl px-1.5 py-1">
              <button
                type="button"
                onClick={() => stepPreset(-1)}
                className="rounded p-0.5 text-[#9C9489] hover:bg-white/10 hover:text-white"
                title="Previous Patch"
              >
                <ChevronLeft className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setVaultOpen(true)}
                className="flex min-w-[140px] max-w-[190px] flex-col items-start px-1 text-left"
                title="Click to browse SynthLib patches"
              >
                <span className="font-mono-tech truncate text-[11px] font-bold text-[#FFB020]">
                  {params.presetName}
                </span>
                <span className="font-mono-tech text-[8px] text-[#9C9489]">
                  {params.synthModel ?? 'Custom'} • {params.category ?? 'KEYS'}
                </span>
              </button>
              <button
                type="button"
                onClick={() => stepPreset(1)}
                className="rounded p-0.5 text-[#9C9489] hover:bg-white/10 hover:text-white"
                title="Next Patch"
              >
                <ChevronRight className="h-3.5 w-3.5" />
              </button>
            </div>

            <button
              type="button"
              onClick={handleSavePatch}
              className="flex items-center gap-1 rounded-lg bg-[#2B2825] px-2 py-1.5 text-[11px] font-bold text-[#F5F0E8] hover:bg-[#3A3531]"
              title="Save custom patch to browser SynthLib"
            >
              <Save className="h-3.5 w-3.5 text-[#3B82F6]" />
            </button>

            <button
              type="button"
              onClick={onShareCurrentPatch}
              className="flex items-center gap-1 rounded-lg bg-[#2B2825] px-2 py-1.5 text-[11px] font-bold text-[#F5F0E8] hover:bg-[#3A3531]"
              title="Copy shareable patch URL"
            >
              <Share2 className="h-3.5 w-3.5 text-[#2CEAA3]" />
            </button>

            <button
              type="button"
              onClick={randomizePatch}
              className="flex items-center gap-1 rounded-lg bg-[#2B2825] px-2.5 py-1.5 text-[11px] font-bold text-[#F5F0E8] transition hover:bg-[#3A3531]"
              title="Mutate synth patch"
            >
              <Shuffle className="h-3.5 w-3.5 text-[#2CEAA3]" /> MUTATE
            </button>
          </div>

          {/* Synth -> Koala Pad Bridge */}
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
            >
              {isRecordingSynthToPad ? (
                <>
                  <Square className="h-3 w-3 fill-current" /> STOP
                </>
              ) : (
                <>
                  <Disc className="h-3.5 w-3.5" /> REC
                </>
              )}
            </button>
            <button
              type="button"
              disabled={isRecordingSynthToPad}
              onClick={onQuickBounceChordToPad}
              className="flex items-center gap-1 rounded-lg bg-[#2B2825] px-2 py-1 text-[11px] font-bold text-[#FFB020] transition hover:bg-[#3A3531] disabled:opacity-40"
              title="Bounce a chord from this Tone.js synth straight to the target pad"
            >
              <Sparkles className="h-3 w-3" /> BOUNCE
            </button>
            <button
              type="button"
              disabled={isRecordingSynthToPad}
              onClick={onBounceChordBankToPads}
              className="flex items-center gap-1 rounded-lg bg-[#2B2825] px-2 py-1 text-[11px] font-bold text-[#2CEAA3] transition hover:bg-[#3A3531] disabled:opacity-40"
              title="Auto-render all 6 diatonic chords (i, III, iv, v, VI, VII) into Bank D pads (D11-D16)"
            >
              <Layers className="h-3 w-3" /> 6 CHORDS
            </button>
          </div>
        </div>

        {/* CONTINUOUS PATCH MORPH BAR (A ↔ B) */}
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-[#131211] px-3 py-1.5 ring-1 ring-white/5">
          <div className="flex items-center gap-1.5">
            <GitCompare className="h-3.5 w-3.5 text-[#3B82F6]" />
            <span className="font-mono-tech text-[10px] font-extrabold text-[#93C5FD]">
              MORPH A ⇄ B
            </span>
          </div>

          <div className="flex min-w-[240px] flex-1 items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setMorphPatchA({ ...params })
                onChangeMorphAmount(0)
              }}
              className="font-mono-tech max-w-[130px] truncate rounded bg-[#FFB020]/15 px-2 py-0.5 text-[10px] font-bold text-[#FFB020] hover:bg-[#FFB020]/25"
              title="Snapshot current sound as Patch A"
            >
              A: {morphPatchA.presetName}
            </button>

            <input
              type="range"
              min={0}
              max={1}
              step={0.01}
              value={morphAmount}
              onChange={(e) => handleMorphChange(parseFloat(e.target.value))}
              className="tactile-range flex-1"
              aria-label="Patch Morph A to B"
            />

            <select
              value={morphPatchB.presetName}
              onChange={(e) => {
                const found = allPresets.find((p) => p.presetName === e.target.value)
                if (found) {
                  setMorphPatchB({ ...found })
                  if (morphAmount > 0) {
                    onSelectPreset(morphSynthParams(morphPatchA, found, morphAmount))
                  }
                }
              }}
              className="font-mono-tech max-w-[155px] truncate rounded bg-[#3B82F6]/15 px-2 py-0.5 text-[10px] font-bold text-[#93C5FD] outline-none"
              title="Choose Patch B morph target"
            >
              {allPresets.map((p) => (
                <option key={p.presetName} value={p.presetName} className="bg-[#1B1918] text-[#F5F0E8]">
                  B: {p.presetName}
                </option>
              ))}
            </select>
          </div>

          <span className="font-mono-tech w-9 text-right text-[10px] font-bold text-[#2CEAA3]">
            {Math.round(morphAmount * 100)}%
          </span>
        </div>

        {/* JUNO-106 × VIKTOR NV-1 × ROLAND50 TACTILE SLIDER FACEPLATE */}
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-5">
          {/* 01 // DCO + SUB OR HYBRID OP-1 SAMPLE-SYNTH */}
          <div className="flex flex-col gap-2 rounded-xl bg-[#141312] p-3 ring-1 ring-white/5">
            <div className="flex items-center justify-between">
              <span
                className="text-[10px] font-extrabold tracking-widest uppercase"
                style={{ color: params.engine === 'sampler' ? '#2CEAA3' : '#FFB020' }}
              >
                {params.engine === 'sampler' ? '01 // SAMPLE-SYNTH' : '01 // DCO + SUB'}
              </span>
              <span className="font-mono-tech text-[9px] text-[#69625A]">
                {params.engine === 'sampler' ? 'OP-1 HYBRID' : '106 MIX'}
              </span>
            </div>

            {params.engine === 'sampler' ? (
              <>
                {/* Sample Pad Picker */}
                <select
                  value={params.samplePadId ?? 'B0'}
                  onChange={(e) => onChangeParams({ samplePadId: e.target.value })}
                  className="font-mono-tech w-full rounded-lg border border-[#2CEAA3]/30 bg-[#0E0D0C] px-2 py-1 text-[10px] font-bold text-[#2CEAA3] outline-none focus:border-[#2CEAA3]"
                  title="Choose any pad sample to play polyphonically through the synth"
                >
                  {loadedPadsOrdered.map((pad) => (
                    <option key={pad.id} value={pad.id} className="bg-[#1B1918] text-[#F5F0E8]">
                      [{pad.id}] {pad.name}
                    </option>
                  ))}
                </select>

                {/* Mini Sample Waveform Preview + Start Offset Line */}
                <div className="oled-screen relative h-9 w-full overflow-hidden rounded-lg px-1">
                  {activeSamplePad && activeSamplePad.peaks.length > 0 && (
                    <svg viewBox="0 0 96 28" preserveAspectRatio="none" className="h-full w-full">
                      {(params.sampleReverse
                        ? [...activeSamplePad.peaks].reverse()
                        : activeSamplePad.peaks
                      )
                        .filter((_, idx) => idx % 2 === 0)
                        .slice(0, 48)
                        .map((pk, idx) => {
                          const h = Math.max(2, pk * 24)
                          const posRatio = idx / 48
                          const activeRegion = posRatio >= (params.sampleStart ?? 0)
                          return (
                            <rect
                              key={idx}
                              x={idx * 2}
                              y={(28 - h) / 2}
                              width={1.3}
                              height={h}
                              rx={0.5}
                              fill={activeRegion ? '#2CEAA3' : 'rgba(255,255,255,0.18)'}
                            />
                          )
                        })}
                    </svg>
                  )}
                  <div
                    className="pointer-events-none absolute inset-y-0 w-0.5 bg-[#FFB020] shadow-[0_0_6px_#FFB020]"
                    style={{ left: `${(params.sampleStart ?? 0) * 100}%` }}
                  />
                </div>

                {/* LOOP / REV / ROOT Row */}
                <div className="flex items-center justify-between gap-1">
                  <div className="flex gap-1">
                    <button
                      type="button"
                      onClick={() => onChangeParams({ sampleLoop: !params.sampleLoop })}
                      className={`font-mono-tech rounded px-1.5 py-0.5 text-[9px] font-bold transition ${
                        params.sampleLoop
                          ? 'bg-[#2CEAA3] text-[#11100F]'
                          : 'bg-[#23201E] text-[#9C9489] hover:text-white'
                      }`}
                    >
                      LOOP
                    </button>
                    <button
                      type="button"
                      onClick={() => onChangeParams({ sampleReverse: !params.sampleReverse })}
                      className={`font-mono-tech rounded px-1.5 py-0.5 text-[9px] font-bold transition ${
                        params.sampleReverse
                          ? 'bg-[#FF4D2E] text-white'
                          : 'bg-[#23201E] text-[#9C9489] hover:text-white'
                      }`}
                    >
                      REV
                    </button>
                  </div>
                  <div className="flex items-center gap-1 rounded bg-[#1D1B1A] px-1.5 py-0.5">
                    <span className="font-mono-tech text-[8px] text-[#9C9489]">ROOT</span>
                    <select
                      value={params.sampleRootNote ?? 'C3'}
                      onChange={(e) => onChangeParams({ sampleRootNote: e.target.value })}
                      className="font-mono-tech bg-transparent text-[9px] font-bold text-[#FFB020] outline-none"
                    >
                      {SAMPLE_ROOT_OPTIONS.map((rn) => (
                        <option key={rn} value={rn} className="bg-[#1B1918]">
                          {rn}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="mt-auto flex items-end justify-around pt-0.5">
                  <VerticalFader
                    label="START"
                    value={params.sampleStart ?? 0}
                    min={0}
                    max={0.75}
                    step={0.01}
                    defaultValue={0}
                    height={82}
                    accent="#2CEAA3"
                    formatValue={(v) => `${Math.round(v * 100)}%`}
                    onChange={(sampleStart) => onChangeParams({ sampleStart })}
                  />
                  <VerticalFader
                    label="SUB"
                    value={params.subLevel}
                    min={0}
                    max={1}
                    step={0.02}
                    defaultValue={0.15}
                    height={82}
                    accent="#FF4D2E"
                    formatValue={(v) => `${Math.round(v * 100)}%`}
                    onChange={(subLevel) => onChangeParams({ subLevel })}
                  />
                  <VerticalFader
                    label="NOISE"
                    value={params.noiseLevel}
                    min={0}
                    max={0.5}
                    step={0.01}
                    defaultValue={0}
                    height={82}
                    accent="#F5F0E8"
                    formatValue={(v) => `${Math.round(v * 200)}%`}
                    onChange={(noiseLevel) => onChangeParams({ noiseLevel })}
                  />
                  <VerticalFader
                    label="TUNE"
                    value={params.detune}
                    min={-100}
                    max={100}
                    step={1}
                    defaultValue={0}
                    height={82}
                    accent="#FFB020"
                    formatValue={(v) => `${Math.round(v)}c`}
                    onChange={(detune) => onChangeParams({ detune })}
                  />
                </div>
              </>
            ) : (
              <>
                <div className="grid grid-cols-3 gap-1">
                  {OSCS.map((osc) => (
                    <button
                      key={osc.id}
                      type="button"
                      onClick={() => onChangeParams({ oscType: osc.id })}
                      className={`font-mono-tech rounded py-1 text-[9px] font-bold transition ${
                        params.oscType === osc.id
                          ? 'bg-[#FFB020] text-[#141312]'
                          : 'bg-[#23201E] text-[#9C9489] hover:text-white'
                      }`}
                    >
                      {osc.label}
                    </button>
                  ))}
                </div>

                {/* OSC 2 Interval Selector (-12, 0, +7 fifth, +12 octave) */}
                <div className="flex items-center justify-between rounded-lg bg-[#1C1A19] px-1.5 py-1">
                  <span className="font-mono-tech text-[8px] font-bold text-[#9C9489]">OSC2 INT</span>
                  <div className="flex gap-0.5">
                    {([-12, 0, 7, 12] as const).map((semi) => (
                      <button
                        key={semi}
                        type="button"
                        onClick={() =>
                          onChangeParams({
                            osc2Semi: semi,
                            osc2Level: (params.osc2Level ?? 0) < 0.05 ? 0.45 : params.osc2Level,
                          })
                        }
                        className={`font-mono-tech rounded px-1.5 py-0.5 text-[8px] font-bold transition ${
                          (params.osc2Semi ?? 7) === semi && (params.osc2Level ?? 0) > 0.02
                            ? 'bg-[#20C4CB] text-[#11100F]'
                            : 'bg-[#121110] text-[#9C9489] hover:text-white'
                        }`}
                      >
                        {semi > 0 ? `+${semi}` : semi}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="mt-auto flex items-end justify-around pt-0.5">
                  <VerticalFader
                    label="OSC2"
                    value={params.osc2Level ?? 0}
                    min={0}
                    max={1}
                    step={0.02}
                    defaultValue={0}
                    height={86}
                    accent="#20C4CB"
                    formatValue={(v) => `${Math.round(v * 100)}%`}
                    onChange={(osc2Level) => onChangeParams({ osc2Level })}
                  />
                  <VerticalFader
                    label="SUB"
                    value={params.subLevel}
                    min={0}
                    max={1}
                    step={0.02}
                    defaultValue={0.3}
                    height={86}
                    accent="#FF4D2E"
                    formatValue={(v) => `${Math.round(v * 100)}%`}
                    onChange={(subLevel) => onChangeParams({ subLevel })}
                  />
                  <VerticalFader
                    label="NOISE"
                    value={params.noiseLevel}
                    min={0}
                    max={0.5}
                    step={0.01}
                    defaultValue={0}
                    height={86}
                    accent="#F5F0E8"
                    formatValue={(v) => `${Math.round(v * 200)}%`}
                    onChange={(noiseLevel) => onChangeParams({ noiseLevel })}
                  />
                  <VerticalFader
                    label={params.engine === 'mono' ? 'GLIDE' : 'DETUNE'}
                    value={params.engine === 'mono' ? params.glide : params.detune}
                    min={params.engine === 'mono' ? 0 : -50}
                    max={params.engine === 'mono' ? 0.25 : 50}
                    step={params.engine === 'mono' ? 0.005 : 1}
                    defaultValue={params.engine === 'mono' ? 0.05 : 10}
                    height={86}
                    accent="#FFB020"
                    formatValue={(v) =>
                      params.engine === 'mono' ? `${Math.round(v * 1000)}m` : `${Math.round(v)}c`
                    }
                    onChange={(val) =>
                      params.engine === 'mono'
                        ? onChangeParams({ glide: val })
                        : onChangeParams({ detune: val })
                    }
                  />
                </div>
              </>
            )}
          </div>

          {/* 02 // JUNO HPF + 24dB LADDER VCF */}
          <div className="flex flex-col gap-2.5 rounded-xl bg-[#141312] p-3 ring-1 ring-white/5">
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-extrabold tracking-widest text-[#2CEAA3] uppercase">
                02 // HPF + VCF
              </span>
              <div className="flex gap-1">
                {(['lowpass', 'bandpass', 'highpass'] as const).map((ft) => (
                  <button
                    key={ft}
                    type="button"
                    onClick={() => onChangeParams({ filterType: ft })}
                    className={`font-mono-tech rounded px-1.5 py-0.5 text-[9px] font-bold ${
                      params.filterType === ft
                        ? 'bg-[#2CEAA3] text-[#11100F]'
                        : 'bg-[#23201E] text-[#9C9489]'
                    }`}
                  >
                    {ft === 'lowpass' ? 'LP' : ft === 'bandpass' ? 'BP' : 'HP'}
                  </button>
                ))}
              </div>
            </div>

            {/* Live 24dB Filter Frequency Response Curve */}
            <FilterCurve
              filterType={params.filterType}
              cutoff={params.filterCutoff}
              resonance={params.filterResonance}
              hpfLevel={params.hpfLevel}
            />

            {/* Juno-106 4-Step HPF Switch */}
            <div className="flex items-center justify-between rounded-lg bg-[#1C1A19] px-2 py-1">
              <span className="font-mono-tech text-[9px] font-bold text-[#9C9489]">HPF</span>
              <div className="flex gap-1">
                {([0, 1, 2, 3] as const).map((lvl) => (
                  <button
                    key={lvl}
                    type="button"
                    onClick={() => onChangeParams({ hpfLevel: lvl })}
                    className={`font-mono-tech h-5 w-6 rounded text-[10px] font-bold transition ${
                      params.hpfLevel === lvl
                        ? 'bg-[#2CEAA3] text-[#11100F]'
                        : 'bg-[#121110] text-[#9C9489] hover:text-white'
                    }`}
                  >
                    {lvl}
                  </button>
                ))}
              </div>
            </div>

            <div className="mt-auto flex items-end justify-around pt-0.5">
              <VerticalFader
                label="FREQ"
                value={params.filterCutoff}
                min={80}
                max={12000}
                step={10}
                defaultValue={1800}
                height={86}
                logarithmic
                accent="#2CEAA3"
                formatValue={(v) => (v >= 1000 ? `${(v / 1000).toFixed(1)}k` : `${Math.round(v)}`)}
                onChange={(filterCutoff) => onChangeParams({ filterCutoff })}
              />
              <VerticalFader
                label="RESO"
                value={params.filterResonance}
                min={0.5}
                max={18}
                step={0.2}
                defaultValue={2.5}
                height={86}
                accent="#2CEAA3"
                formatValue={(v) => v.toFixed(1)}
                onChange={(filterResonance) => onChangeParams({ filterResonance })}
              />
              <VerticalFader
                label="ENV"
                value={params.filterEnvAmount}
                min={0}
                max={4}
                step={0.1}
                defaultValue={1.8}
                height={86}
                accent="#FFB020"
                formatValue={(v) => `+${v.toFixed(1)}o`}
                onChange={(filterEnvAmount) => onChangeParams({ filterEnvAmount })}
              />
              <VerticalFader
                label="F.DEC"
                value={params.filterDecay}
                min={0.04}
                max={1.8}
                step={0.02}
                defaultValue={0.35}
                height={86}
                accent="#FFB020"
                formatValue={(v) => `${v.toFixed(2)}s`}
                onChange={(filterDecay) => onChangeParams({ filterDecay })}
              />
            </div>
          </div>

          {/* 03 // JUNO VERTICAL AMP ADSR + OLED CURVE */}
          <div className="flex flex-col gap-2.5 rounded-xl bg-[#141312] p-3 ring-1 ring-white/5">
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-extrabold tracking-widest text-[#FF4D2E] uppercase">
                03 // ENV ADSR
              </span>
              <span className="font-mono-tech text-[9px] text-[#69625A]">VCA</span>
            </div>

            <div className="oled-screen flex h-10 items-center justify-center rounded-lg px-2">
              <svg viewBox="0 0 120 46" className="h-full w-full">
                <path d={`${adsrPath} L 2 42 Z`} fill="rgba(255, 77, 46, 0.18)" />
                <path d={adsrPath} fill="none" stroke="#FF4D2E" strokeWidth={2} strokeLinejoin="round" />
              </svg>
            </div>

            <div className="mt-auto flex items-end justify-around pt-1">
              <VerticalFader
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
              <VerticalFader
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
              <VerticalFader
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
              <VerticalFader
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

          {/* 04 // LFO MATRIX + JUNO CHORUS I/II + FX */}
          <div className="flex flex-col gap-2.5 rounded-xl bg-[#141312] p-3 ring-1 ring-white/5">
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-extrabold tracking-widest text-[#3B82F6] uppercase">
                04 // CHORUS + LFO
              </span>
              <button
                type="button"
                onClick={() => onChangeParams({ arpEnabled: !params.arpEnabled })}
                className={`flex items-center gap-0.5 rounded px-1.5 py-0.5 text-[9px] font-extrabold transition ${
                  params.arpEnabled
                    ? 'bg-[#FFB020] text-[#141312]'
                    : 'bg-[#23201E] text-[#9C9489] hover:text-white'
                }`}
              >
                <Zap className="h-2.5 w-2.5" /> ARP
              </button>
            </div>

            {/* Iconic Roland Juno-106 Chorus I / II / I+II Buttons */}
            <div className="flex items-center justify-between gap-1 rounded-lg bg-[#1C1A19] p-1.5">
              <span className="font-mono-tech text-[9px] font-bold text-[#93C5FD]">JUNO</span>
              <div className="flex gap-1">
                {(['off', 'I', 'II', 'I+II'] as JunoChorusMode[]).map((cm) => (
                  <button
                    key={cm}
                    type="button"
                    onClick={() => onChangeParams({ junoChorus: cm })}
                    className={`font-mono-tech rounded px-2 py-0.5 text-[9px] font-extrabold uppercase transition ${
                      params.junoChorus === cm
                        ? cm === 'off'
                          ? 'bg-white/20 text-white'
                          : 'bg-[#3B82F6] text-white shadow-[0_0_10px_rgba(59,130,246,0.7)]'
                        : 'bg-[#121110] text-[#69625A] hover:text-white'
                    }`}
                  >
                    {cm}
                  </button>
                ))}
              </div>
            </div>

            {/* LFO Target + Shape */}
            <div className="flex items-center justify-between gap-1">
              <div className="flex gap-0.5">
                {(['filter', 'pitch', 'amp'] as LfoTarget[]).map((t) => (
                  <button
                    key={t}
                    type="button"
                    onClick={() => onChangeParams({ lfoTarget: t })}
                    className={`font-mono-tech rounded px-1.5 py-0.5 text-[8px] font-bold uppercase ${
                      params.lfoTarget === t
                        ? 'bg-[#20C4CB] text-[#11100F]'
                        : 'bg-[#23201E] text-[#9C9489]'
                    }`}
                  >
                    {t === 'filter' ? 'VCF' : t === 'pitch' ? 'VIB' : 'AMP'}
                  </button>
                ))}
              </div>
              <div className="flex gap-0.5">
                {(['sine', 'triangle', 'square', 'sawtooth'] as LfoWaveform[]).map((w) => (
                  <button
                    key={w}
                    type="button"
                    onClick={() => onChangeParams({ lfoWaveform: w })}
                    className={`font-mono-tech rounded px-1 py-0.5 text-[8px] font-bold uppercase ${
                      params.lfoWaveform === w
                        ? 'bg-[#FFB020] text-[#11100F]'
                        : 'bg-[#23201E] text-[#69625A]'
                    }`}
                  >
                    {w.slice(0, 3)}
                  </button>
                ))}
              </div>
            </div>

            {/* LFO BPM Sync Row */}
            <div className="flex items-center justify-between gap-1 rounded-lg bg-[#1C1A19] px-1.5 py-1">
              <button
                type="button"
                onClick={() => onChangeParams({ lfoSync: !params.lfoSync })}
                className={`font-mono-tech rounded px-1.5 py-0.5 text-[8px] font-extrabold transition ${
                  params.lfoSync
                    ? 'bg-[#2CEAA3] text-[#11100F]'
                    : 'bg-[#121110] text-[#9C9489] hover:text-white'
                }`}
                title="Sync LFO rate to master BPM"
              >
                {params.lfoSync ? 'BPM SYNC' : 'FREE HZ'}
              </button>
              <div className="flex gap-0.5">
                {(['2n', '4n', '8n', '8n.', '16n'] as LfoSyncDivision[]).map((div) => (
                  <button
                    key={div}
                    type="button"
                    onClick={() => onChangeParams({ lfoSync: true, lfoDivision: div })}
                    className={`font-mono-tech rounded px-1 py-0.5 text-[8px] font-bold transition ${
                      params.lfoSync && (params.lfoDivision ?? '8n') === div
                        ? 'bg-[#2CEAA3] text-[#11100F]'
                        : 'bg-[#121110] text-[#69625A] hover:text-white'
                    }`}
                  >
                    {div}
                  </button>
                ))}
              </div>
            </div>

            <div className="mt-auto grid grid-cols-4 gap-1 pt-0.5">
              <RotaryKnob
                label="LFO HZ"
                value={params.lfoRate}
                min={0.1}
                max={16}
                step={0.1}
                defaultValue={1.5}
                size={40}
                accent="#20C4CB"
                formatValue={(v) => `${v.toFixed(1)}`}
                onChange={(lfoRate) => onChangeParams({ lfoRate })}
              />
              <RotaryKnob
                label="DEPTH"
                value={params.lfoDepth}
                min={0}
                max={1}
                step={0.02}
                defaultValue={0.16}
                size={40}
                accent="#20C4CB"
                formatValue={(v) => `${Math.round(v * 100)}%`}
                onChange={(lfoDepth) => onChangeParams({ lfoDepth })}
              />
              <RotaryKnob
                label="DELAY"
                value={params.delayMix}
                min={0}
                max={0.8}
                step={0.02}
                defaultValue={0.22}
                size={40}
                accent="#A855F7"
                formatValue={(v) => `${Math.round(v * 100)}%`}
                onChange={(delayMix) => onChangeParams({ delayMix })}
              />
              <RotaryKnob
                label="VERB"
                value={params.reverbMix}
                min={0}
                max={0.85}
                step={0.02}
                defaultValue={0.32}
                size={40}
                accent="#EC4899"
                formatValue={(v) => `${Math.round(v * 100)}%`}
                onChange={(reverbMix) => onChangeParams({ reverbMix })}
              />
            </div>
          </div>

          {/* 05 // EXPRESSIVE XY MORPH PAD + DRIVE + SCOPE */}
          <div className="flex flex-col gap-2.5 rounded-xl bg-[#141312] p-3 ring-1 ring-white/5">
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-extrabold tracking-widest text-[#EC4899] uppercase">
                05 // XY + DRIVE
              </span>
              <span className="font-mono-tech text-[9px] text-[#9C9489]">
                DRV {Math.round(params.drive * 100)}%
              </span>
            </div>

            <XYPad
              cutoff={params.filterCutoff}
              resonance={params.filterResonance}
              onChange={(filterCutoff, filterResonance) =>
                onChangeParams({ filterCutoff, filterResonance })
              }
            />

            <div className="flex items-center gap-2">
              <span className="font-mono-tech text-[9px] font-bold text-[#FF7A2E]">DRIVE</span>
              <input
                type="range"
                min={0}
                max={1}
                step={0.02}
                value={params.drive}
                onChange={(e) => onChangeParams({ drive: parseFloat(e.target.value) })}
                className="tactile-range flex-1"
              />
            </div>

            <OledVisualizer height={36} accent="#FFB020" compact />
          </div>
        </div>

        {/* MODULAR SYNTH FX STOMPBOX RACK (Phaser + Tape Lo-Fi + Tilt EQ + Delay Rate) */}
        <div className="grid grid-cols-1 gap-2 rounded-xl bg-[#131211] p-2.5 ring-1 ring-white/5 sm:grid-cols-2 lg:grid-cols-4">
          {/* Stomp 1: Stereo Phaser */}
          <div className="flex items-center gap-2 rounded-lg bg-[#1A1817] px-2.5 py-1.5">
            <button
              type="button"
              onClick={() =>
                onChangeParams({ phaserMix: (params.phaserMix ?? 0) > 0.05 ? 0 : 0.55 })
              }
              className={`font-mono-tech shrink-0 rounded px-2 py-1 text-[9px] font-extrabold transition ${
                (params.phaserMix ?? 0) > 0.05
                  ? 'bg-[#20C4CB] text-[#11100F] shadow-[0_0_10px_rgba(32,196,203,0.45)]'
                  : 'bg-[#121110] text-[#9C9489] hover:text-white'
              }`}
            >
              PHASER
            </button>
            <input
              type="range"
              min={0}
              max={1}
              step={0.02}
              value={params.phaserMix ?? 0}
              onChange={(e) => onChangeParams({ phaserMix: parseFloat(e.target.value) })}
              className="tactile-range flex-1"
            />
            <span className="font-mono-tech w-7 text-right text-[9px] font-bold text-[#20C4CB]">
              {Math.round((params.phaserMix ?? 0) * 100)}%
            </span>
          </div>

          {/* Stomp 2: Tape Lo-Fi Crush */}
          <div className="flex items-center gap-2 rounded-lg bg-[#1A1817] px-2.5 py-1.5">
            <button
              type="button"
              onClick={() =>
                onChangeParams({ lofiMix: (params.lofiMix ?? 0) > 0.05 ? 0 : 0.45 })
              }
              className={`font-mono-tech shrink-0 rounded px-2 py-1 text-[9px] font-extrabold transition ${
                (params.lofiMix ?? 0) > 0.05
                  ? 'bg-[#FFB020] text-[#11100F] shadow-[0_0_10px_rgba(255,176,32,0.45)]'
                  : 'bg-[#121110] text-[#9C9489] hover:text-white'
              }`}
            >
              LO-FI
            </button>
            <input
              type="range"
              min={0}
              max={1}
              step={0.02}
              value={params.lofiMix ?? 0}
              onChange={(e) => onChangeParams({ lofiMix: parseFloat(e.target.value) })}
              className="tactile-range flex-1"
            />
            <span className="font-mono-tech w-7 text-right text-[9px] font-bold text-[#FFB020]">
              {Math.round((params.lofiMix ?? 0) * 100)}%
            </span>
          </div>

          {/* Stomp 3: Tone Tilt EQ (Low / High) */}
          <div className="flex items-center gap-2 rounded-lg bg-[#1A1817] px-2.5 py-1.5">
            <span className="font-mono-tech shrink-0 text-[9px] font-extrabold text-[#FF4D2E]">
              EQ L/H
            </span>
            <input
              type="range"
              min={-12}
              max={12}
              step={0.5}
              value={params.eqLow ?? 0}
              onChange={(e) => onChangeParams({ eqLow: parseFloat(e.target.value) })}
              className="tactile-range flex-1"
              title={`Synth Low EQ: ${params.eqLow ?? 0} dB`}
            />
            <input
              type="range"
              min={-12}
              max={12}
              step={0.5}
              value={params.eqHigh ?? 0}
              onChange={(e) => onChangeParams({ eqHigh: parseFloat(e.target.value) })}
              className="tactile-range flex-1"
              title={`Synth High EQ: ${params.eqHigh ?? 0} dB`}
            />
          </div>

          {/* Stomp 4: Ping-Pong Delay Sync Rate */}
          <div className="flex items-center justify-between gap-1 rounded-lg bg-[#1A1817] px-2.5 py-1.5">
            <span className="font-mono-tech text-[9px] font-extrabold text-[#A855F7]">
              DLY TIME
            </span>
            <div className="flex gap-1">
              {(['16n', '8n', '8n.', '4n'] as const).map((dt) => (
                <button
                  key={dt}
                  type="button"
                  onClick={() => onChangeParams({ delayTime: dt })}
                  className={`font-mono-tech rounded px-1.5 py-0.5 text-[9px] font-bold transition ${
                    params.delayTime === dt
                      ? 'bg-[#A855F7] text-white'
                      : 'bg-[#121110] text-[#9C9489] hover:text-white'
                  }`}
                >
                  {dt}
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* STRUDEL MINI-NOTATION LIVE PATTERN CODER */}
      <div className="hardware-panel flex flex-col gap-2.5 rounded-2xl p-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Terminal className="h-4 w-4 text-[#2CEAA3]" />
            <span className="text-xs font-extrabold tracking-wider text-[#F5F0E8] uppercase">
              STRUDEL LIVE PATTERN ENGINE
            </span>
            <span className="font-mono-tech hidden rounded bg-[#2CEAA3]/15 px-2 py-0.5 text-[10px] text-[#2CEAA3] sm:inline">
              MINI-NOTATION: [c3,eb3,g3] • c2(5,16) • &lt;a b&gt; • ~
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {STRUDEL_PRESETS.map((sp) => (
              <button
                key={sp.name}
                type="button"
                onClick={() => onChangeStrudelCode(sp.code)}
                className="font-mono-tech rounded-md border border-white/10 bg-[#1B1918] px-2 py-1 text-[10px] font-bold text-[#9C9489] transition hover:border-[#2CEAA3]/50 hover:text-[#2CEAA3]"
              >
                {sp.name}
              </button>
            ))}
          </div>
        </div>

        <div className="flex flex-col gap-2">
          {/* Lane A */}
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={onToggleStrudelRun}
              className={`flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-extrabold tracking-wider transition ${
                isStrudelRunning
                  ? 'bg-[#FF4D2E] text-white shadow-[0_0_16px_rgba(255,77,46,0.5)]'
                  : 'bg-[#2CEAA3] text-[#11100F] hover:bg-[#49f3b4]'
              }`}
            >
              {isStrudelRunning ? (
                <>
                  <Square className="h-3.5 w-3.5 fill-current" /> STOP
                </>
              ) : (
                <>
                  <Play className="h-3.5 w-3.5 fill-current" /> RUN CODE
                </>
              )}
            </button>

            <button
              type="button"
              onClick={onToggleStrudelLaneA}
              className={`font-mono-tech rounded-lg px-2 py-1.5 text-[10px] font-extrabold transition ${
                strudelEnabledA
                  ? 'bg-[#2CEAA3]/20 text-[#2CEAA3] ring-1 ring-[#2CEAA3]/40'
                  : 'bg-[#23201E] text-[#69625A]'
              }`}
              title="Enable / Mute Strudel Lane A"
            >
              A: {strudelEnabledA ? 'ON' : 'MUTE'}
            </button>

            <div className="oled-screen flex min-w-[200px] flex-1 items-center gap-2 rounded-xl px-3 py-1.5">
              <span className="font-mono-tech text-xs font-bold text-[#2CEAA3]">note(</span>
              <input
                type="text"
                value={strudelCode}
                onChange={(e) => onChangeStrudelCode(e.target.value)}
                spellCheck={false}
                placeholder="c2 [c2 c3] ~ eb2 f2 ~ [g2 f2] <bb1 g1>"
                className="font-mono-tech w-full bg-transparent text-xs font-semibold text-[#F5F0E8] outline-none placeholder:text-white/25"
              />
              <span className="font-mono-tech text-xs font-bold text-[#2CEAA3]">)</span>
            </div>

            <button
              type="button"
              onClick={onExportStrudelToSeq}
              className="flex items-center gap-1 rounded-xl bg-[#2B2825] px-3 py-2 text-xs font-bold text-[#2CEAA3] transition hover:bg-[#3A3531]"
              title="Send Strudel lanes directly into the SEQUENCE tab Synth Piano Roll"
            >
              <ListMusic className="h-3.5 w-3.5" /> → SEQ
            </button>

            <button
              type="button"
              disabled={isRecordingSynthToPad}
              onClick={onBounceStrudelToPad}
              className="flex items-center gap-1 rounded-xl bg-[#2B2825] px-3 py-2 text-xs font-bold text-[#FFB020] transition hover:bg-[#3A3531] disabled:opacity-40"
              title={`Record 1 bar of this Strudel pattern straight into pad ${captureTargetPadId}`}
            >
              <Sparkles className="h-3.5 w-3.5" /> BOUNCE → {captureTargetPadId}
            </button>
          </div>

          {/* Lane B (Layered Chords / Counter-Melody) */}
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={onToggleStrudelLaneB}
              className={`font-mono-tech rounded-lg px-2.5 py-1.5 text-[10px] font-extrabold transition ${
                strudelEnabledB
                  ? 'bg-[#FFB020] text-[#11100F] shadow'
                  : 'bg-[#23201E] text-[#9C9489] hover:text-white'
              }`}
              title="Enable / Mute Strudel Lane B (layered chords or counter-melody)"
            >
              LANE B: {strudelEnabledB ? 'ON' : 'OFF'}
            </button>

            <div className="oled-screen flex min-w-[200px] flex-1 items-center gap-2 rounded-xl px-3 py-1.5">
              <span className="font-mono-tech text-xs font-bold text-[#FFB020]">layer(</span>
              <input
                type="text"
                value={strudelCodeB}
                onChange={(e) => onChangeStrudelCodeB(e.target.value)}
                spellCheck={false}
                placeholder="[c3,eb3,g3,bb3] ~ ~ [ab2,c3,eb3] ~ [f2,ab2,c3] ~ [g2,b2,d3]"
                className="font-mono-tech w-full bg-transparent text-xs font-semibold text-[#F5F0E8] outline-none placeholder:text-white/25"
              />
              <span className="font-mono-tech text-xs font-bold text-[#FFB020]">)</span>
            </div>
          </div>
        </div>

        {/* Live 16-Step Strudel Beat Bar */}
        <div className="grid grid-cols-16 gap-1">
          {Array.from({ length: 16 }).map((_, s) => {
            const active = isStrudelRunning && strudelStep === s
            return (
              <div
                key={s}
                className={`h-1.5 rounded-full transition-colors ${
                  active
                    ? 'bg-[#2CEAA3] shadow-[0_0_8px_#2CEAA3]'
                    : s % 4 === 0
                      ? 'bg-white/15'
                      : 'bg-white/5'
                }`}
              />
            )
          })}
        </div>
      </div>

      {/* BOTTOM ROLAND50.STUDIO KEYBOARD DECK (Pitch/Mod Wheels + Hold + Chords + 2-Octave Keys) */}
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
                  if (holdLatch) onReleaseAllNotes()
                  ch.notes.forEach((n) => onNoteOn(n))
                }}
                onPointerUp={() => {
                  if (!holdLatch) ch.notes.forEach((n) => onNoteOff(n))
                }}
                onPointerLeave={() => {
                  if (!holdLatch) ch.notes.forEach((n) => onNoteOff(n))
                }}
                className="font-mono-tech rounded-lg border border-white/10 bg-[#252220] px-2.5 py-1.5 text-[11px] font-bold text-[#F5F0E8] transition hover:border-[#FFB020]/60 hover:bg-[#322E2B] active:scale-95 active:bg-[#FFB020] active:text-[#141312]"
              >
                {ch.label}
              </button>
            ))}
          </div>

          {/* Hold / Scale Lock / Octave */}
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => {
                if (holdLatch) onReleaseAllNotes()
                setHoldLatch((h) => !h)
              }}
              className={`flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-extrabold transition ${
                holdLatch
                  ? 'bg-[#FF4D2E] text-white shadow'
                  : 'bg-[#23201E] text-[#9C9489] hover:text-white'
              }`}
              title="Latch notes/chords hands-free while sculpting filter & chorus"
            >
              {holdLatch ? <Lock className="h-3 w-3" /> : <Unlock className="h-3 w-3" />}
              HOLD
            </button>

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

        {/* Wheels + 2-Octave Keyboard */}
        <div className="flex gap-2.5">
          {/* Pitch Bend & Mod Wheels */}
          <div className="hidden items-center gap-2 rounded-xl bg-[#0E0D0C] px-2.5 py-2 sm:flex">
            {/* Pitch Bend Wheel (spring return) */}
            <div className="flex flex-col items-center gap-1">
              <div
                ref={pitchRef}
                onPointerDown={(e) => {
                  e.preventDefault()
                  e.currentTarget.setPointerCapture(e.pointerId)
                  const rect = e.currentTarget.getBoundingClientRect()
                  const norm = 1 - (e.clientY - rect.top) / rect.height
                  const semi = (Math.max(0, Math.min(1, norm)) - 0.5) * 4
                  setPitchWheelVal(semi)
                  onPitchBend(semi)
                }}
                onPointerMove={(e) => {
                  if (e.buttons === 0) return
                  const rect = e.currentTarget.getBoundingClientRect()
                  const norm = 1 - (e.clientY - rect.top) / rect.height
                  const semi = (Math.max(0, Math.min(1, norm)) - 0.5) * 4
                  setPitchWheelVal(semi)
                  onPitchBend(semi)
                }}
                onPointerUp={() => {
                  setPitchWheelVal(0)
                  onPitchBend(0)
                }}
                onPointerCancel={() => {
                  setPitchWheelVal(0)
                  onPitchBend(0)
                }}
                style={{ touchAction: 'none' }}
                className="relative h-24 w-7 cursor-ns-resize overflow-hidden rounded-md bg-[#1B1918] ring-1 ring-white/10"
                title="Pitch Bend (-2 to +2 semitones, springs back)"
              >
                <div className="pointer-events-none absolute inset-x-0 top-1/2 h-px bg-white/20" />
                <div
                  className="pointer-events-none absolute inset-x-1 h-4 -translate-y-1/2 rounded bg-gradient-to-b from-[#FF7A2E] to-[#FF4D2E] shadow"
                  style={{ top: `${50 - (pitchWheelVal / 2) * 38}%` }}
                />
              </div>
              <span className="font-mono-tech text-[8px] font-bold text-[#9C9489]">BEND</span>
            </div>

            {/* Mod Wheel (latches) */}
            <div className="flex flex-col items-center gap-1">
              <div
                ref={modRef}
                onPointerDown={(e) => {
                  e.preventDefault()
                  e.currentTarget.setPointerCapture(e.pointerId)
                  const rect = e.currentTarget.getBoundingClientRect()
                  const norm = Math.max(0, Math.min(1, 1 - (e.clientY - rect.top) / rect.height))
                  setModWheelVal(norm)
                  onModWheel(norm)
                }}
                onPointerMove={(e) => {
                  if (e.buttons === 0) return
                  const rect = e.currentTarget.getBoundingClientRect()
                  const norm = Math.max(0, Math.min(1, 1 - (e.clientY - rect.top) / rect.height))
                  setModWheelVal(norm)
                  onModWheel(norm)
                }}
                onDoubleClick={() => {
                  setModWheelVal(0)
                  onModWheel(0)
                }}
                style={{ touchAction: 'none' }}
                className="relative h-24 w-7 cursor-ns-resize overflow-hidden rounded-md bg-[#1B1918] ring-1 ring-white/10"
                title="Mod Wheel (scales LFO depth, double-click to reset)"
              >
                <div
                  className="pointer-events-none absolute inset-x-1 bottom-1 rounded-sm bg-[#20C4CB]/30"
                  style={{ height: `${modWheelVal * 88}%` }}
                />
                <div
                  className="pointer-events-none absolute inset-x-1 h-4 translate-y-1/2 rounded bg-gradient-to-b from-[#2CEAA3] to-[#20C4CB] shadow"
                  style={{ bottom: `${modWheelVal * 78 + 10}%` }}
                />
              </div>
              <span className="font-mono-tech text-[8px] font-bold text-[#9C9489]">MOD</span>
            </div>
          </div>

          {/* 2-Octave Playable Keyboard */}
          <div
            className="relative h-32 flex-1 select-none overflow-hidden rounded-xl bg-[#0E0D0C] p-1.5"
            style={{ touchAction: 'none' }}
            onPointerUp={() => setPointerDown(false)}
            onPointerLeave={() => setPointerDown(false)}
          >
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
                      handleKeyDown(k.note)
                    }}
                    onPointerEnter={() => {
                      if (pointerDown) onNoteOn(k.note)
                    }}
                    onPointerUp={() => handleKeyUp(k.note)}
                    onPointerLeave={() => handleKeyUp(k.note)}
                    className={`relative flex flex-1 flex-col items-center justify-end rounded-b-lg border pb-1.5 transition-colors ${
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
                      <span className="font-mono-tech text-[8px] opacity-55">{k.keyHint}</span>
                    )}
                  </button>
                )
              })}
            </div>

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
                      handleKeyDown(k.note)
                    }}
                    onPointerEnter={() => {
                      if (pointerDown) onNoteOn(k.note)
                    }}
                    onPointerUp={(e) => {
                      e.stopPropagation()
                      handleKeyUp(k.note)
                    }}
                    onPointerLeave={() => handleKeyUp(k.note)}
                    style={{
                      left: `calc(${leftPct}% - ${widthPct / 2}%)`,
                      width: `${widthPct}%`,
                    }}
                    className={`pointer-events-auto absolute top-0 flex h-full flex-col items-center justify-end rounded-b-md border pb-1 shadow-lg transition-colors ${
                      isActive
                        ? 'border-[#FF4D2E] bg-[#FF4D2E] text-white'
                        : 'border-white/10 bg-[#1B1918] text-[#9C9489] hover:bg-[#2B2825]'
                    }`}
                  >
                    {k.inScale && params.scaleLock !== 'chromatic' && (
                      <span className="mb-0.5 h-1.5 w-1.5 rounded-full bg-[#2CEAA3]" />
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
      {/* SYNTHLIB VISUAL PATCH VAULT MODAL */}
      <PatchVaultModal
        isOpen={vaultOpen}
        onClose={() => setVaultOpen(false)}
        factoryPresets={SYNTH_PRESETS}
        userPresets={userPresets}
        activePresetName={params.presetName}
        morphPatchBName={morphPatchB.presetName}
        favorites={favorites}
        auditioningName={auditioningName}
        onToggleFavorite={onToggleFavorite}
        onSelectPatch={handleSelectBasePatch}
        onSetMorphPatchB={(patch) => {
          setMorphPatchB({ ...patch })
          if (morphAmount > 0) {
            onSelectPreset(morphSynthParams(morphPatchA, patch, morphAmount))
          }
        }}
        onAuditionPatch={onAuditionPatch}
        onStopAudition={onStopAudition}
        onDeleteUserPatch={onDeleteUserPreset}
        onShareCurrentPatch={onShareCurrentPatch}
        onExportBank={onExportBank}
        onImportBankFile={onImportBankFile}
      />
    </div>
  )
}
