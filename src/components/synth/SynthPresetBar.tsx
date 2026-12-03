import React from 'react'
import {
  Shuffle,
  Disc,
  Square,
  Sparkles,
  ChevronLeft,
  ChevronRight,
  Save,
  GitCompare,
  Library,
  Share2,
  Layers,
} from 'lucide-react'
import type { PadData, SynthEngineType, SynthParams } from '../../types/audio'

const ENGINES: { id: SynthEngineType; label: string; desc: string }[] = [
  { id: 'poly', label: 'JUNO POLY', desc: 'PolySynth + Sub' },
  { id: 'fm', label: 'DX FM', desc: 'Tone.FMSynth' },
  { id: 'duo', label: 'NV-1 DUO', desc: 'Tone.AMSynth' },
  { id: 'mono', label: '303 / 101', desc: 'Mono Acid' },
  { id: 'sampler', label: 'OP-1 SAMPLE', desc: 'Hybrid Sampler' },
]

interface SynthPresetBarProps {
  params: SynthParams
  allPresets: SynthParams[]
  onChangeParams: (patch: Partial<SynthParams>) => void
  onOpenVault: () => void
  onStepPreset: (dir: -1 | 1) => void
  onSavePatch: () => void
  onShareCurrentPatch: () => void
  onRandomizePatch: () => void
  pads: PadData[]
  captureTargetPadId: string
  onChangeCaptureTargetPad: (padId: string) => void
  isRecordingSynthToPad: boolean
  onToggleSynthRecordToPad: () => void
  onQuickBounceChordToPad: () => void
  onBounceChordBankToPads: () => void
  morphPatchA: SynthParams
  morphPatchB: SynthParams
  morphAmount: number
  onSnapshotMorphA: () => void
  onChangeMorphAmount: (val: number) => void
  onSelectMorphPatchB: (presetName: string) => void
}

export const SynthPresetBar: React.FC<SynthPresetBarProps> = ({
  params,
  allPresets,
  onChangeParams,
  onOpenVault,
  onStepPreset,
  onSavePatch,
  onShareCurrentPatch,
  onRandomizePatch,
  pads,
  captureTargetPadId,
  onChangeCaptureTargetPad,
  isRecordingSynthToPad,
  onToggleSynthRecordToPad,
  onQuickBounceChordToPad,
  onBounceChordBankToPads,
  morphPatchA,
  morphPatchB,
  morphAmount,
  onSnapshotMorphA,
  onChangeMorphAmount,
  onSelectMorphPatchB,
}) => {
  return (
    <>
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
            onClick={onOpenVault}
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
              onClick={() => onStepPreset(-1)}
              className="rounded p-0.5 text-[#9C9489] hover:bg-white/10 hover:text-white"
              title="Previous Patch"
            >
              <ChevronLeft className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={onOpenVault}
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
              onClick={() => onStepPreset(1)}
              className="rounded p-0.5 text-[#9C9489] hover:bg-white/10 hover:text-white"
              title="Next Patch"
            >
              <ChevronRight className="h-3.5 w-3.5" />
            </button>
          </div>

          <button
            type="button"
            onClick={onSavePatch}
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
            onClick={onRandomizePatch}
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
            onClick={onSnapshotMorphA}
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
            onChange={(e) => onChangeMorphAmount(parseFloat(e.target.value))}
            className="tactile-range flex-1"
            aria-label="Patch Morph A to B"
          />

          <select
            value={morphPatchB.presetName}
            onChange={(e) => onSelectMorphPatchB(e.target.value)}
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
    </>
  )
}
