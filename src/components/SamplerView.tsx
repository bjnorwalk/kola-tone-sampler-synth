import React, { useRef, useState } from 'react'
import {
  Mic,
  Square,
  Upload,
  Radio,
  VolumeX,
  Disc3,
  Layers,
} from 'lucide-react'
import {
  BANKS,
  PAD_KEYS,
  type BankId,
  type PadData,
} from '../types/audio'
import { WaveformEditor } from './WaveformEditor'

interface SamplerViewProps {
  activeBank: BankId
  onChangeBank: (bank: BankId) => void
  pads: PadData[]
  selectedPadId: string
  onSelectPad: (padId: string) => void
  playheads: Record<string, number>
  triggeredPadIds: Record<string, boolean>
  recordingState: { mode: 'idle' | 'mic' | 'resample' | 'synth'; targetPadId: string | null }
  onPadDown: (pad: PadData, pitchOffset?: number) => void
  onPadUp: (pad: PadData) => void
  onSendPadToSynth: (pad: PadData) => void
  onUpdatePad: (padId: string, patch: Partial<PadData>) => void
  onAutoChop: (padId: string, slices: number) => void
  onCropTrim: (padId: string) => void
  onNormalize: (padId: string) => void
  onExportWav: (padId: string) => void
  onClearPad: (padId: string) => void
  onToggleMicRecord: (targetPadId: string) => void
  onToggleResample: (targetPadId: string) => void
  onImportAudioFile: (padId: string, file: File) => void
  onStopAll: () => void
  onLoadKit: (kit: 'ep40' | 'aeoner' | 'snapspack' | 'dub' | 'synth') => void
}

export const SamplerView: React.FC<SamplerViewProps> = ({
  activeBank,
  onChangeBank,
  pads,
  selectedPadId,
  onSelectPad,
  playheads,
  triggeredPadIds,
  recordingState,
  onPadDown,
  onPadUp,
  onSendPadToSynth,
  onUpdatePad,
  onAutoChop,
  onCropTrim,
  onNormalize,
  onExportWav,
  onClearPad,
  onToggleMicRecord,
  onToggleResample,
  onImportAudioFile,
  onStopAll,
  onLoadKit,
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null)
  const [dragOverPadId, setDragOverPadId] = useState<string | null>(null)
  const touchStartXRef = useRef<number | null>(null)

  const handleTouchStartGrid = (e: React.TouchEvent<HTMLDivElement>) => {
    if (e.touches.length === 1) {
      touchStartXRef.current = e.touches[0].clientX
    }
  }

  const handleTouchEndGrid = (e: React.TouchEvent<HTMLDivElement>) => {
    if (touchStartXRef.current === null || e.changedTouches.length === 0) return
    const dx = e.changedTouches[0].clientX - touchStartXRef.current
    touchStartXRef.current = null
    if (Math.abs(dx) > 65) {
      const idx = BANKS.indexOf(activeBank)
      const nextIdx = dx < 0 ? (idx + 1) % BANKS.length : (idx - 1 + BANKS.length) % BANKS.length
      onChangeBank(BANKS[nextIdx])
    }
  }

  const bankPads = pads.filter((p) => p.bank === activeBank)
  const selectedPad = pads.find((p) => p.id === selectedPadId) ?? bankPads[0]

  const isMicRec = recordingState.mode === 'mic'
  const isResampling = recordingState.mode === 'resample'

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (file && selectedPad) {
      onImportAudioFile(selectedPad.id, file)
    }
    e.target.value = ''
  }

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
      {/* LEFT: Koala 4x4 Pad Matrix */}
      <div className="hardware-panel flex flex-col gap-3 rounded-2xl p-3.5 lg:col-span-7">
        {/* Bank Selector + Quick Sampling Strip */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1 rounded-xl bg-[#121110] p-1">
            {BANKS.map((bank) => {
              const loadedCount = pads.filter((p) => p.bank === bank && p.hasSample).length
              const active = activeBank === bank
              return (
                <button
                  key={bank}
                  type="button"
                  onClick={() => onChangeBank(bank)}
                  className={`font-mono-tech flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold transition ${
                    active
                      ? 'bg-[#FF4D2E] text-white shadow'
                      : 'text-[#9C9489] hover:bg-white/5 hover:text-white'
                  }`}
                >
                  <span>BANK {bank}</span>
                  <span
                    className={`rounded px-1 text-[9px] ${
                      active ? 'bg-black/25 text-white' : 'bg-white/5 text-[#9C9489]'
                    }`}
                  >
                    {loadedCount}
                  </span>
                </button>
              )
            })}
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => selectedPad && onToggleMicRecord(selectedPad.id)}
              className={`flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-bold transition ${
                isMicRec
                  ? 'rec-pulse bg-[#FF4D2E] text-white'
                  : 'bg-[#2B2825] text-[#F5F0E8] hover:bg-[#3A3531]'
              }`}
              title="Record Microphone directly onto the selected pad"
            >
              {isMicRec ? <Square className="h-3.5 w-3.5 fill-current" /> : <Mic className="h-3.5 w-3.5 text-[#FF4D2E]" />}
              {isMicRec ? `STOP (${recordingState.targetPadId})` : 'MIC REC'}
            </button>

            <button
              type="button"
              onClick={() => selectedPad && onToggleResample(selectedPad.id)}
              className={`flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-bold transition ${
                isResampling
                  ? 'rec-pulse bg-[#3B82F6] text-white'
                  : 'bg-[#2B2825] text-[#F5F0E8] hover:bg-[#3A3531]'
              }`}
              title="Resample live master output onto the selected pad"
            >
              {isResampling ? <Square className="h-3.5 w-3.5 fill-current" /> : <Radio className="h-3.5 w-3.5 text-[#3B82F6]" />}
              {isResampling ? 'STOP RESAMPLE' : 'RESAMPLE'}
            </button>

            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="flex items-center gap-1.5 rounded-lg bg-[#2B2825] px-2.5 py-1.5 text-xs font-semibold text-[#F5F0E8] transition hover:bg-[#3A3531]"
              title="Import WAV/MP3/OGG onto selected pad (or drag-and-drop onto any pad)"
            >
              <Upload className="h-3.5 w-3.5 text-[#2CEAA3]" />
              IMPORT
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept="audio/*"
              onChange={handleFileChange}
              className="hidden"
            />

            <button
              type="button"
              onClick={onStopAll}
              className="flex items-center gap-1 rounded-lg bg-[#2B2825] px-2 py-1.5 text-xs font-bold text-[#9C9489] transition hover:bg-red-500/20 hover:text-red-300"
              title="Stop all playing pads (Panic)"
            >
              <VolumeX className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>

        {/* 4x4 Koala Pad Grid (swipe left/right on touchscreens to switch Banks A-D) */}
        <div
          className="grid grid-cols-4 gap-2.5"
          onTouchStart={handleTouchStartGrid}
          onTouchEnd={handleTouchEndGrid}
        >
          {bankPads.map((pad) => {
            const isSelected = pad.id === selectedPad?.id
            const isTriggered = !!triggeredPadIds[pad.id]
            const progress = playheads[pad.id]
            const isPlaying = progress !== undefined
            const isRecTarget = recordingState.targetPadId === pad.id && recordingState.mode !== 'idle'
            const isDragOver = dragOverPadId === pad.id

            return (
              <div
                key={pad.id}
                role="button"
                tabIndex={0}
                onPointerDown={(e) => {
                  e.preventDefault()
                  onSelectPad(pad.id)
                  if (pad.hasSample) {
                    onPadDown(pad)
                  }
                }}
                onPointerUp={() => onPadUp(pad)}
                onPointerLeave={() => onPadUp(pad)}
                onDragOver={(e) => {
                  e.preventDefault()
                  setDragOverPadId(pad.id)
                }}
                onDragLeave={() => setDragOverPadId(null)}
                onDrop={(e) => {
                  e.preventDefault()
                  setDragOverPadId(null)
                  const file = e.dataTransfer.files?.[0]
                  if (file) {
                    onSelectPad(pad.id)
                    onImportAudioFile(pad.id, file)
                  }
                }}
                className={`sampler-pad group relative flex aspect-square flex-col justify-between overflow-hidden rounded-xl border p-2 sm:aspect-[1.15/1] ${
                  isTriggered || isPlaying ? 'pad-triggered' : ''
                } ${
                  isRecTarget
                    ? 'rec-pulse border-[#FF4D2E] bg-[#FF4D2E]/20'
                    : isDragOver
                      ? 'border-[#2CEAA3] bg-[#2CEAA3]/15'
                      : isSelected
                        ? 'border-[#F5F0E8]/75 bg-[#2A2623]'
                        : pad.hasSample
                          ? 'border-white/10 bg-[#23201E] hover:border-white/25'
                          : 'border-white/5 bg-[#171514] hover:border-white/15'
                }`}
                style={{
                  boxShadow:
                    isTriggered || isPlaying
                      ? `0 0 20px ${pad.color}55, inset 0 0 18px ${pad.color}33`
                      : undefined,
                }}
              >
                {/* Top Koala color bar */}
                <div
                  className="absolute inset-x-0 top-0 h-1 transition-opacity"
                  style={{
                    backgroundColor: pad.hasSample ? pad.color : 'rgba(255,255,255,0.06)',
                    opacity: isTriggered || isPlaying ? 1 : 0.85,
                  }}
                />

                {/* Playhead sweep overlay */}
                {isPlaying && (
                  <div
                    className="pointer-events-none absolute inset-y-0 left-0 opacity-20"
                    style={{
                      width: `${Math.min(100, Math.max(4, progress * 100))}%`,
                      backgroundColor: pad.color,
                    }}
                  />
                )}

                {/* Top metadata row */}
                <div className="relative z-10 flex items-center justify-between">
                  <span className="font-mono-tech rounded bg-black/45 px-1.5 py-0.5 text-[10px] font-bold text-[#9C9489]">
                    {PAD_KEYS[pad.index]}
                  </span>
                  <div className="flex items-center gap-1">
                    {pad.reverse && (
                      <span className="font-mono-tech rounded bg-[#2CEAA3]/20 px-1 text-[8px] font-bold text-[#2CEAA3]">
                        REV
                      </span>
                    )}
                    {pad.playMode === 'loop' && (
                      <span className="font-mono-tech rounded bg-[#FFB020]/20 px-1 text-[8px] font-bold text-[#FFB020]">
                        {pad.bpmSync ? 'SYNC' : 'LOOP'}
                      </span>
                    )}
                    {pad.chokeGroup > 0 && (
                      <span className="font-mono-tech rounded bg-[#3B82F6]/25 px-1 text-[8px] font-bold text-[#93C5FD]">
                        C{pad.chokeGroup}
                      </span>
                    )}
                  </div>
                </div>

                {/* Mini inline waveform preview */}
                <div className="relative z-10 my-auto flex h-8 items-center justify-center">
                  {pad.hasSample && pad.peaks.length > 0 ? (
                    <svg
                      viewBox="0 0 64 24"
                      preserveAspectRatio="none"
                      className="h-full w-full opacity-80"
                    >
                      {pad.peaks
                        .filter((_, idx) => idx % 3 === 0)
                        .slice(0, 32)
                        .map((pk, idx) => {
                          const h = Math.max(2, pk * 22)
                          return (
                            <rect
                              key={idx}
                              x={idx * 2}
                              y={(24 - h) / 2}
                              width={1.3}
                              height={h}
                              rx={0.5}
                              fill={isPlaying ? '#FFFFFF' : pad.color}
                              opacity={isPlaying ? 0.95 : 0.72}
                            />
                          )
                        })}
                    </svg>
                  ) : (
                    <span className="font-mono-tech text-[9px] tracking-widest text-white/15 uppercase">
                      DROP WAV
                    </span>
                  )}
                </div>

                {/* Bottom pad name */}
                <div className="relative z-10 flex items-end justify-between gap-1">
                  <span
                    className={`truncate text-[11px] font-bold tracking-tight ${
                      pad.hasSample ? 'text-[#F5F0E8]' : 'text-[#69625A]'
                    }`}
                  >
                    {pad.name}
                  </span>
                  {pad.pitch !== 0 && pad.hasSample && (
                    <span className="font-mono-tech text-[9px] text-[#FFB020]">
                      {pad.pitch > 0 ? `+${pad.pitch}` : pad.pitch}
                    </span>
                  )}
                </div>
              </div>
            )
          })}
        </div>

        {/* Footer Hints & Starter Kit Switcher */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-white/5 pt-2 text-[11px] text-[#9C9489]">
          <div className="flex items-center gap-2">
            <Layers className="h-3.5 w-3.5 text-[#FFB020]" />
            <span>
              Keys <span className="font-mono-tech text-[#F5F0E8]">1-4 / Q-R / A-F / Z-V</span> trigger pads • Drag audio files onto any pad
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => onLoadKit('ep40')}
              className="flex items-center gap-1 rounded-md bg-[#2B2825] px-2 py-1 text-[10px] font-bold text-[#F5F0E8] hover:bg-[#3A3531]"
            >
              <Disc3 className="h-3 w-3 text-[#FF4D2E]" /> A: EP-40
            </button>
            <button
              type="button"
              onClick={() => onLoadKit('aeoner')}
              className="flex items-center gap-1 rounded-md bg-[#2B2825] px-2 py-1 text-[10px] font-bold text-[#F5F0E8] hover:bg-[#3A3531]"
            >
              <Disc3 className="h-3 w-3 text-[#FFB020]" /> B: AEONER OP-1
            </button>
            <button
              type="button"
              onClick={() => onLoadKit('snapspack')}
              className="flex items-center gap-1 rounded-md bg-[#2B2825] px-2 py-1 text-[10px] font-bold text-[#F5F0E8] hover:bg-[#3A3531]"
            >
              <Disc3 className="h-3 w-3 text-[#2CEAA3]" /> C: SNAPSPACK
            </button>
            <button
              type="button"
              onClick={() => onLoadKit('dub')}
              className="flex items-center gap-1 rounded-md bg-[#2B2825] px-2 py-1 text-[10px] font-bold text-[#F5F0E8] hover:bg-[#3A3531]"
            >
              <Disc3 className="h-3 w-3 text-[#A855F7]" /> D: DUB FX
            </button>
            <button
              type="button"
              onClick={() => onLoadKit('synth')}
              className="flex items-center gap-1 rounded-md bg-[#2B2825] px-2 py-1 text-[10px] font-bold text-[#9C9489] hover:bg-[#3A3531] hover:text-white"
            >
              <Disc3 className="h-3 w-3 text-[#3B82F6]" /> SYNTH KIT
            </button>
          </div>
        </div>
      </div>

      {/* RIGHT: Koala Sample Inspector & Waveform Editor */}
      <div className="lg:col-span-5">
        {selectedPad && (
          <WaveformEditor
            pad={selectedPad}
            playheadProgress={playheads[selectedPad.id] ?? null}
            onUpdatePad={(patch) => onUpdatePad(selectedPad.id, patch)}
            onTriggerPad={(pitchOffset) => onPadDown(selectedPad, pitchOffset)}
            onSendPadToSynth={() => onSendPadToSynth(selectedPad)}
            onAutoChop={(slices) => onAutoChop(selectedPad.id, slices)}
            onCropTrim={() => onCropTrim(selectedPad.id)}
            onNormalize={() => onNormalize(selectedPad.id)}
            onExportWav={() => onExportWav(selectedPad.id)}
            onClearPad={() => onClearPad(selectedPad.id)}
          />
        )}
      </div>
    </div>
  )
}
