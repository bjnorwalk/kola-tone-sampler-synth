import React, { useMemo, useState } from 'react'
import {
  Trash2,
  CopyPlus,
  Sparkles,
  Volume2,
  ChevronUp,
  ChevronDown,
  CircleDot,
  Link2,
  Plus,
  Download,
  FileArchive,
} from 'lucide-react'
import {
  BANKS,
  type BankId,
  type PadData,
  type PatternData,
} from '../types/audio'
import { DEMO_BEATS } from '../audio/demoBeats'
import type { ExportScope } from '../audio/stemExporter'

interface SequencerViewProps {
  patterns: PatternData[]
  activePatternIndex: number
  onSelectPattern: (idx: number) => void
  currentStep: number
  isPlaying: boolean
  isOverdubRec: boolean
  onToggleOverdubRec: () => void
  swing: number
  onChangeSwing: (swing: number) => void
  activeBank: BankId
  onChangeBank: (bank: BankId) => void
  pads: PadData[]
  onTogglePadStep: (padId: string, step: number, velocity?: number) => void
  onClearPadTrack: (padId: string) => void
  onToggleSynthNote: (step: number, note: string, durationSteps?: number, velocity?: number) => void
  onClearSynthTrack: () => void
  onSetPatternLength: (len: 16 | 32) => void
  onDoublePattern: () => void
  onClearPattern: () => void
  onLoadDemoBeat: (demoIndex: number) => void
  onAuditionPad: (pad: PadData) => void
  onAuditionSynthNote: (note: string) => void
  // Song Chain Mode
  songModeEnabled: boolean
  onToggleSongMode: () => void
  songChain: number[]
  songChainIndex: number
  onAddToSongChain: (patternIdx: number) => void
  onRemoveFromSongChain: (chainPos: number) => void
  onClearSongChain: () => void
  // Offline Master WAV & Multitrack Stems Export
  isExportingWav: boolean
  exportStatus: string | null
  onExportMasterWav: (scope: ExportScope) => void
  onExportStemsZip: (scope: ExportScope) => void
}

const MINOR_SCALE_NOTES = ['C', 'D', 'Eb', 'F', 'G', 'Ab', 'Bb']

export const SequencerView: React.FC<SequencerViewProps> = ({
  patterns,
  activePatternIndex,
  onSelectPattern,
  currentStep,
  isPlaying,
  isOverdubRec,
  onToggleOverdubRec,
  swing,
  onChangeSwing,
  activeBank,
  onChangeBank,
  pads,
  onTogglePadStep,
  onClearPadTrack,
  onToggleSynthNote,
  onClearSynthTrack,
  onSetPatternLength,
  onDoublePattern,
  onClearPattern,
  onLoadDemoBeat,
  onAuditionPad,
  onAuditionSynthNote,
  songModeEnabled,
  onToggleSongMode,
  songChain,
  songChainIndex,
  onAddToSongChain,
  onRemoveFromSongChain,
  onClearSongChain,
  isExportingWav,
  exportStatus,
  onExportMasterWav,
  onExportStemsZip,
}) => {
  const [synthRollOctave, setSynthRollOctave] = useState(2)
  const [showAllPads, setShowAllPads] = useState(false)
  const [exportScope, setExportScope] = useState<ExportScope>('pattern')
  const [stepVelMode, setStepVelMode] = useState<'hi' | 'med' | 'ghost'>('hi')
  const [noteGateSteps, setNoteGateSteps] = useState<1 | 2 | 4>(2)

  const currentVelocity = stepVelMode === 'hi' ? 1.0 : stepVelMode === 'med' ? 0.72 : 0.42

  const pattern = patterns[activePatternIndex]
  const bankPads = pads.filter((p) => p.bank === activeBank)
  const visiblePads = showAllPads
    ? bankPads
    : bankPads.filter(
        (p) => p.hasSample && (p.index < 12 || (pattern.padSteps[p.id]?.some((s) => s.active) ?? false))
      )

  const synthRows = useMemo(() => {
    const rows: string[] = []
    // Top to bottom: C(oct+1) down to C(oct)
    rows.push(`C${synthRollOctave + 1}`)
    for (let i = MINOR_SCALE_NOTES.length - 1; i >= 0; i--) {
      rows.push(`${MINOR_SCALE_NOTES[i]}${synthRollOctave}`)
    }
    return rows
  }, [synthRollOctave])

  const stepsArr = useMemo(
    () => Array.from({ length: pattern.length }, (_, i) => i),
    [pattern.length]
  )

  return (
    <div className="flex flex-col gap-4">
      {/* Top Pattern Bank & Demo Loader Bar */}
      <div className="hardware-panel flex flex-wrap items-center justify-between gap-3 rounded-2xl p-3.5">
        {/* 8 Pattern Slots (Koala-style sequence switcher) */}
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="mr-1 text-[10px] font-extrabold tracking-widest text-[#9C9489] uppercase">
            PATTERNS
          </span>
          {patterns.map((pat, idx) => {
            const hasContent =
              Object.values(pat.padSteps).some((arr) => arr.some((s) => s.active)) ||
              pat.synthNotes.length > 0
            const active = idx === activePatternIndex
            return (
              <button
                key={pat.id}
                type="button"
                onClick={() => onSelectPattern(idx)}
                className={`font-mono-tech relative flex h-8 w-9 items-center justify-center rounded-lg text-xs font-bold transition ${
                  active
                    ? 'bg-[#2CEAA3] text-[#11100F] shadow'
                    : hasContent
                      ? 'bg-[#2B2825] text-[#F5F0E8] hover:bg-[#3A3531]'
                      : 'bg-[#141312] text-[#69625A] hover:text-[#9C9489]'
                }`}
              >
                P{idx + 1}
                {hasContent && !active && (
                  <span className="absolute bottom-1 h-1 w-1 rounded-full bg-[#2CEAA3]" />
                )}
              </button>
            )
          })}
        </div>

        {/* Demo Beats */}
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="flex items-center gap-1 text-[10px] font-bold tracking-wider text-[#FFB020] uppercase">
            <Sparkles className="h-3.5 w-3.5" /> DEMO BEATS
          </span>
          {DEMO_BEATS.map((demo, idx) => (
            <button
              key={demo.name}
              type="button"
              onClick={() => onLoadDemoBeat(idx)}
              className="font-mono-tech rounded-lg border border-white/10 bg-[#1B1918] px-2 py-1 text-[10px] font-bold text-[#F5F0E8] transition hover:border-[#FFB020]/60 hover:text-[#FFB020]"
            >
              {demo.name}
            </button>
          ))}
        </div>

        {/* Sequencer Controls */}
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onToggleOverdubRec}
            className={`flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-bold transition ${
              isOverdubRec
                ? 'rec-pulse bg-[#FF4D2E] text-white'
                : 'bg-[#2B2825] text-[#F5F0E8] hover:bg-[#3A3531]'
            }`}
            title="Live overdub pad hits onto the current step while playing"
          >
            <CircleDot className="h-3.5 w-3.5" /> OVERDUB
          </button>

          <div className="flex items-center gap-1 rounded-lg bg-[#141312] px-2 py-1">
            <span className="font-mono-tech text-[10px] text-[#9C9489]">SWING</span>
            <input
              type="range"
              min={0}
              max={0.7}
              step={0.02}
              value={swing}
              onChange={(e) => onChangeSwing(parseFloat(e.target.value))}
              className="tactile-range w-16"
            />
            <span className="font-mono-tech w-7 text-right text-[10px] font-bold text-[#FFB020]">
              {Math.round(swing * 100)}%
            </span>
          </div>

          <div className="flex rounded-lg bg-[#141312] p-0.5">
            {([16, 32] as const).map((len) => (
              <button
                key={len}
                type="button"
                onClick={() => onSetPatternLength(len)}
                className={`font-mono-tech rounded px-2 py-0.5 text-[10px] font-bold ${
                  pattern.length === len
                    ? 'bg-[#FF4D2E] text-white'
                    : 'text-[#9C9489] hover:text-white'
                }`}
              >
                {len}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={onDoublePattern}
            className="flex items-center gap-1 rounded-lg bg-[#2B2825] px-2 py-1 text-[11px] font-bold text-[#F5F0E8] hover:bg-[#3A3531]"
            title="Double 16-step pattern into 32 steps"
          >
            <CopyPlus className="h-3.5 w-3.5 text-[#3B82F6]" /> 2X
          </button>

          <button
            type="button"
            onClick={onClearPattern}
            className="flex items-center gap-1 rounded-lg bg-[#2B2825] px-2 py-1 text-[11px] font-bold text-[#9C9489] hover:bg-red-500/20 hover:text-red-400"
            title="Clear entire pattern"
          >
            <Trash2 className="h-3.5 w-3.5" />
          </button>
        </div>

        {/* SONG CHAIN & MASTER BEAT WAV EXPORT ROW */}
        <div className="flex w-full flex-wrap items-center justify-between gap-2 border-t border-white/5 pt-2.5">
          {/* Pattern Song Chain Arranger */}
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={onToggleSongMode}
              className={`flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-extrabold transition ${
                songModeEnabled
                  ? 'bg-[#3B82F6] text-white shadow-[0_0_12px_rgba(59,130,246,0.5)]'
                  : 'bg-[#23201E] text-[#9C9489] hover:text-white'
              }`}
              title="Automatically cycle through the queued pattern chain bar-by-bar"
            >
              <Link2 className="h-3.5 w-3.5" /> SONG CHAIN {songModeEnabled ? 'ON' : 'OFF'}
            </button>

            <div className="oled-screen flex flex-wrap items-center gap-1 rounded-lg px-2 py-1">
              {songChain.length === 0 ? (
                <span className="font-mono-tech text-[10px] text-[#69625A]">
                  Empty chain — add patterns →
                </span>
              ) : (
                songChain.map((patIdx, pos) => {
                  const isCurrentChain = songModeEnabled && isPlaying && songChainIndex === pos
                  return (
                    <button
                      key={`${pos}-${patIdx}`}
                      type="button"
                      onClick={() => onRemoveFromSongChain(pos)}
                      title="Click to remove from Song Chain"
                      className={`font-mono-tech rounded px-2 py-0.5 text-[10px] font-bold transition ${
                        isCurrentChain
                          ? 'bg-[#2CEAA3] text-[#11100F] shadow'
                          : 'bg-[#2B2825] text-[#F5F0E8] hover:bg-red-500/30'
                      }`}
                    >
                      P{patIdx + 1}
                    </button>
                  )
                })
              )}
            </div>

            <button
              type="button"
              onClick={() => onAddToSongChain(activePatternIndex)}
              className="flex items-center gap-0.5 rounded-lg bg-[#2B2825] px-2 py-1 text-[10px] font-bold text-[#2CEAA3] hover:bg-[#3A3531]"
              title={`Append Pattern P${activePatternIndex + 1} to Song Chain`}
            >
              <Plus className="h-3 w-3" /> P{activePatternIndex + 1}
            </button>

            {songChain.length > 0 && (
              <button
                type="button"
                onClick={onClearSongChain}
                className="font-mono-tech rounded-lg bg-[#23201E] px-2 py-1 text-[10px] font-bold text-[#9C9489] hover:text-red-400"
              >
                CLEAR
              </button>
            )}
          </div>

          {/* Offline Master WAV & Multitrack Stems (.zip) Export */}
          <div className="flex flex-wrap items-center gap-1.5 rounded-xl border border-[#2CEAA3]/25 bg-[#2CEAA3]/10 px-2.5 py-1">
            <select
              aria-label="Export Scope"
              value={exportScope}
              disabled={isExportingWav}
              onChange={(e) => setExportScope(e.target.value as ExportScope)}
              className="font-mono-tech rounded bg-[#141312] px-1.5 py-0.5 text-[10px] font-bold text-[#F5F0E8] outline-none disabled:opacity-50"
            >
              <option value="pattern">PATTERN P{activePatternIndex + 1}</option>
              <option value="song" disabled={songChain.length === 0}>
                SONG CHAIN ({songChain.length})
              </option>
            </select>
            <button
              type="button"
              disabled={isExportingWav}
              onClick={() => onExportMasterWav(exportScope)}
              className={`flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-extrabold transition disabled:opacity-60 ${
                isExportingWav
                  ? 'rec-pulse bg-[#FF4D2E] text-white'
                  : 'bg-[#2CEAA3] text-[#11100F] hover:bg-[#49f3b4]'
              }`}
              title="Deterministically render Master 16-bit stereo WAV offline"
            >
              <Download className="h-3.5 w-3.5" />
              MASTER .WAV
            </button>
            <button
              type="button"
              disabled={isExportingWav}
              onClick={() => onExportStemsZip(exportScope)}
              className="flex items-center gap-1 rounded-lg bg-[#FFB020] px-2.5 py-1 text-[11px] font-extrabold text-[#11100F] transition hover:bg-[#ffc34d] disabled:opacity-60"
              title="Render Master + isolated Bank A–D & Synth WAV stems into a .zip archive"
            >
              <FileArchive className="h-3.5 w-3.5" />
              STEMS .ZIP
            </button>
            {exportStatus && (
              <span
                role="status"
                aria-live="polite"
                className="font-mono-tech rounded bg-[#141312]/90 px-2 py-0.5 text-[10px] font-bold text-[#2CEAA3]"
              >
                {exportStatus}
              </span>
            )}
          </div>
        </div>
      </div>

      {/* SAMPLER PAD STEP SEQUENCER */}
      <div className="hardware-panel flex flex-col gap-2.5 rounded-2xl p-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="text-xs font-extrabold tracking-wider text-[#F5F0E8] uppercase">
              SAMPLER STEP GRID
            </span>
            <div className="flex items-center gap-1 rounded-lg bg-[#141312] p-0.5">
              {BANKS.map((b) => (
                <button
                  key={b}
                  type="button"
                  onClick={() => onChangeBank(b)}
                  className={`font-mono-tech rounded px-2 py-0.5 text-[10px] font-bold ${
                    activeBank === b ? 'bg-[#FF4D2E] text-white' : 'text-[#9C9489]'
                  }`}
                >
                  {b}
                </button>
              ))}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Step Velocity Brush */}
            <div className="flex items-center gap-1 rounded-lg bg-[#141312] p-0.5">
              <span className="font-mono-tech px-1.5 text-[9px] font-bold text-[#9C9489]">VEL</span>
              {(
                [
                  { id: 'hi', label: 'HI' },
                  { id: 'med', label: 'MED' },
                  { id: 'ghost', label: 'GHOST' },
                ] as const
              ).map((v) => (
                <button
                  key={v.id}
                  type="button"
                  onClick={() => setStepVelMode(v.id)}
                  className={`font-mono-tech rounded px-1.5 py-0.5 text-[9px] font-bold transition ${
                    stepVelMode === v.id
                      ? 'bg-[#FFB020] text-[#11100F]'
                      : 'text-[#9C9489] hover:text-white'
                  }`}
                >
                  {v.label}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={() => setShowAllPads((v) => !v)}
              className="font-mono-tech rounded bg-[#2B2825] px-2 py-1 text-[10px] font-bold text-[#9C9489] hover:text-white"
            >
              {showAllPads ? 'SHOW COMPACT' : 'SHOW ALL 16 PADS'}
            </button>
          </div>
        </div>

        <div className="overflow-x-auto pb-1">
          <div className="min-w-[680px]">
            {/* Step Number Ruler */}
            <div className="mb-1.5 flex items-center">
              <div className="w-36 shrink-0 pr-2 text-[10px] font-bold text-[#69625A]">
                TRACK / PAD
              </div>
              <div
                className="grid flex-1 gap-1"
                style={{ gridTemplateColumns: `repeat(${pattern.length}, minmax(0, 1fr))` }}
              >
                {stepsArr.map((s) => {
                  const isBeat = s % 4 === 0
                  const isCurrent = isPlaying && currentStep === s
                  return (
                    <div
                      key={s}
                      className={`font-mono-tech rounded py-0.5 text-center text-[9px] font-bold ${
                        isCurrent
                          ? 'bg-[#FF4D2E] text-white'
                          : isBeat
                            ? 'bg-white/5 text-[#F5F0E8]'
                            : 'text-[#69625A]'
                      }`}
                    >
                      {s + 1}
                    </div>
                  )
                })}
              </div>
            </div>

            {/* Pad Lanes */}
            <div className="flex flex-col gap-1">
              {visiblePads.map((pad) => {
                const steps = pattern.padSteps[pad.id] ?? []
                return (
                  <div key={pad.id} className="flex items-center">
                    <div className="flex w-36 shrink-0 items-center justify-between gap-1 pr-2">
                      <button
                        type="button"
                        onClick={() => onAuditionPad(pad)}
                        className="flex min-w-0 flex-1 items-center gap-1.5 rounded-md bg-[#141312] px-2 py-1 text-left transition hover:bg-[#2B2825]"
                      >
                        <span
                          className="h-2.5 w-1.5 shrink-0 rounded-full"
                          style={{ backgroundColor: pad.color }}
                        />
                        <span className="truncate text-[11px] font-bold text-[#F5F0E8]">
                          {pad.name}
                        </span>
                      </button>
                      <button
                        type="button"
                        onClick={() => onClearPadTrack(pad.id)}
                        className="rounded p-1 text-[#69625A] hover:text-red-400"
                        title={`Clear ${pad.name} steps`}
                      >
                        <Trash2 className="h-3 w-3" />
                      </button>
                    </div>

                    <div
                      className="grid flex-1 gap-1"
                      style={{ gridTemplateColumns: `repeat(${pattern.length}, minmax(0, 1fr))` }}
                    >
                      {stepsArr.map((s) => {
                        const cell = steps[s]
                        const active = !!cell?.active
                        const vel = cell?.velocity ?? 0.85
                        const isBarGroup = Math.floor(s / 4) % 2 === 0
                        const isPlayhead = isPlaying && currentStep === s
                        return (
                          <button
                            key={s}
                            type="button"
                            onClick={() => onTogglePadStep(pad.id, s, currentVelocity)}
                            className={`relative h-7 overflow-hidden rounded-[5px] border transition-transform active:scale-90 ${
                              isPlayhead
                                ? 'ring-1 ring-white/80'
                                : ''
                            } ${
                              active
                                ? 'border-white/25 bg-[#141312]'
                                : isBarGroup
                                  ? 'border-white/5 bg-[#1B1918] hover:bg-[#2B2825]'
                                  : 'border-white/5 bg-[#141312] hover:bg-[#23201E]'
                            }`}
                            style={{
                              boxShadow:
                                active && isPlayhead
                                  ? `0 0 12px ${pad.color}`
                                  : undefined,
                            }}
                          >
                            {active && (
                              <span
                                className="pointer-events-none absolute inset-x-0 bottom-0 block rounded-b-[4px]"
                                style={{
                                  height: `${Math.round(Math.max(32, vel * 100))}%`,
                                  backgroundColor: pad.color,
                                  opacity: 0.45 + vel * 0.55,
                                }}
                              />
                            )}
                          </button>
                        )
                      })}
                    </div>
                  </div>
                )
              })}
            </div>
          </div>
        </div>
      </div>

      {/* TONE.JS SYNTH PIANO ROLL SEQUENCER */}
      <div className="hardware-panel flex flex-col gap-2.5 rounded-2xl p-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="text-xs font-extrabold tracking-wider text-[#FFB020] uppercase">
              TONE.JS SYNTH MELODY / BASS ROLL
            </span>
            <span className="font-mono-tech rounded bg-[#FFB020]/15 px-2 py-0.5 text-[10px] font-bold text-[#FFB020]">
              C MINOR SCALE
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Note Gate Duration Selector */}
            <div className="flex items-center gap-1 rounded-lg bg-[#141312] p-0.5">
              <span className="font-mono-tech px-1.5 text-[9px] font-bold text-[#9C9489]">GATE</span>
              {([1, 2, 4] as const).map((g) => (
                <button
                  key={g}
                  type="button"
                  onClick={() => setNoteGateSteps(g)}
                  className={`font-mono-tech rounded px-1.5 py-0.5 text-[9px] font-bold transition ${
                    noteGateSteps === g
                      ? 'bg-[#2CEAA3] text-[#11100F]'
                      : 'text-[#9C9489] hover:text-white'
                  }`}
                >
                  {g}ST
                </button>
              ))}
            </div>

            <div className="flex items-center gap-1 rounded-lg bg-[#141312] px-1.5 py-0.5">
              <button
                type="button"
                onClick={() => setSynthRollOctave((o) => Math.max(1, o - 1))}
                className="p-0.5 text-[#9C9489] hover:text-white"
              >
                <ChevronDown className="h-3.5 w-3.5" />
              </button>
              <span className="font-mono-tech text-[10px] font-bold text-[#FFB020]">
                OCT {synthRollOctave}
              </span>
              <button
                type="button"
                onClick={() => setSynthRollOctave((o) => Math.min(5, o + 1))}
                className="p-0.5 text-[#9C9489] hover:text-white"
              >
                <ChevronUp className="h-3.5 w-3.5" />
              </button>
            </div>
            <button
              type="button"
              onClick={onClearSynthTrack}
              className="flex items-center gap-1 rounded-lg bg-[#2B2825] px-2 py-1 text-[10px] font-bold text-[#9C9489] hover:text-red-400"
            >
              <Trash2 className="h-3 w-3" /> CLEAR SYNTH
            </button>
          </div>
        </div>

        <div className="overflow-x-auto pb-1">
          <div className="min-w-[680px] flex flex-col gap-1">
            {synthRows.map((note) => (
              <div key={note} className="flex items-center">
                <button
                  type="button"
                  onClick={() => onAuditionSynthNote(note)}
                  className="font-mono-tech mr-2 flex w-20 shrink-0 items-center justify-between rounded bg-[#141312] px-2 py-1 text-[10px] font-bold text-[#FFB020] hover:bg-[#2B2825]"
                >
                  <span>{note}</span>
                  <Volume2 className="h-3 w-3 opacity-60" />
                </button>
                <div
                  className="grid flex-1 gap-1"
                  style={{ gridTemplateColumns: `repeat(${pattern.length}, minmax(0, 1fr))` }}
                >
                  {stepsArr.map((s) => {
                    const startEv = pattern.synthNotes.find(
                      (ev) => ev.step === s && ev.note === note
                    )
                    const sustained =
                      !startEv &&
                      pattern.synthNotes.some(
                        (ev) => ev.note === note && s > ev.step && s < ev.step + ev.durationSteps
                      )
                    const isPlayhead = isPlaying && currentStep === s
                    const isBarGroup = Math.floor(s / 4) % 2 === 0
                    return (
                      <button
                        key={s}
                        type="button"
                        onClick={() => onToggleSynthNote(s, note, noteGateSteps, currentVelocity)}
                        className={`h-6 rounded-[4px] border transition ${
                          isPlayhead ? 'ring-1 ring-white/75' : ''
                        } ${
                          startEv
                            ? 'border-[#FFB020] bg-[#FFB020] shadow-[0_0_10px_rgba(255,176,32,0.45)]'
                            : sustained
                              ? 'border-[#FFB020]/50 bg-[#FFB020]/35'
                              : isBarGroup
                                ? 'border-white/5 bg-[#1B1918] hover:bg-[#2B2825]'
                                : 'border-white/5 bg-[#141312] hover:bg-[#23201E]'
                        }`}
                      />
                    )
                  })}
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  )
}
