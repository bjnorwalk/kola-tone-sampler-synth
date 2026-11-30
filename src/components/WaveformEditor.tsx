import React, { useEffect, useRef, useState } from 'react'
import {
  Scissors,
  Download,
  RotateCcw,
  Sparkles,
  Trash2,
  Play,
  Crop,
  Piano,
  AudioWaveform,
} from 'lucide-react'
import type { PadData, PadPlayMode } from '../types/audio'
import { RotaryKnob } from './RotaryKnob'

interface WaveformEditorProps {
  pad: PadData
  playheadProgress: number | null
  onUpdatePad: (patch: Partial<PadData>) => void
  onTriggerPad: (pitchOffset?: number) => void
  onSendPadToSynth: () => void
  onAutoChop: (slices: number) => void
  onCropTrim: () => void
  onNormalize: () => void
  onExportWav: () => void
  onClearPad: () => void
}

const CHROMATIC_NOTES = [
  { label: 'C', offset: 0, black: false },
  { label: 'C#', offset: 1, black: true },
  { label: 'D', offset: 2, black: false },
  { label: 'D#', offset: 3, black: true },
  { label: 'E', offset: 4, black: false },
  { label: 'F', offset: 5, black: false },
  { label: 'F#', offset: 6, black: true },
  { label: 'G', offset: 7, black: false },
  { label: 'G#', offset: 8, black: true },
  { label: 'A', offset: 9, black: false },
  { label: 'A#', offset: 10, black: true },
  { label: 'B', offset: 11, black: false },
  { label: 'C+', offset: 12, black: false },
]

export const WaveformEditor: React.FC<WaveformEditorProps> = ({
  pad,
  playheadProgress,
  onUpdatePad,
  onTriggerPad,
  onSendPadToSynth,
  onAutoChop,
  onCropTrim,
  onNormalize,
  onExportWav,
  onClearPad,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const [draggingHandle, setDraggingHandle] = useState<'start' | 'end' | null>(null)
  const [showKeyboard, setShowKeyboard] = useState(false)

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return

    const dpr = window.devicePixelRatio || 1
    const rect = canvas.getBoundingClientRect()
    canvas.width = Math.max(1, Math.floor(rect.width * dpr))
    canvas.height = Math.max(1, Math.floor(rect.height * dpr))

    const w = canvas.width
    const h = canvas.height
    ctx.clearRect(0, 0, w, h)

    // Center line
    ctx.strokeStyle = 'rgba(255,255,255,0.08)'
    ctx.lineWidth = 1
    ctx.beginPath()
    ctx.moveTo(0, h / 2)
    ctx.lineTo(w, h / 2)
    ctx.stroke()

    if (!pad.hasSample || pad.peaks.length === 0) {
      ctx.fillStyle = 'rgba(255,255,255,0.22)'
      ctx.font = `${11 * dpr}px "JetBrains Mono", monospace`
      ctx.textAlign = 'center'
      ctx.fillText('EMPTY PAD — RECORD MIC, RESAMPLE, OR DROP AUDIO', w / 2, h / 2 + 4 * dpr)
      return
    }

    const peaks = pad.reverse ? [...pad.peaks].reverse() : pad.peaks
    const barCount = peaks.length
    const barW = w / barCount

    const startX = pad.trimStart * w
    const endX = pad.trimEnd * w

    // Waveform bars
    for (let i = 0; i < barCount; i++) {
      const x = i * barW
      const inRegion = x >= startX && x <= endX
      const amp = peaks[i] * (h * 0.44)
      ctx.fillStyle = inRegion ? pad.color : 'rgba(255,255,255,0.16)'
      ctx.fillRect(x + barW * 0.14, h / 2 - amp, Math.max(1.5, barW * 0.72), Math.max(2, amp * 2))
    }

    // Dim outside trim region
    ctx.fillStyle = 'rgba(0,0,0,0.45)'
    ctx.fillRect(0, 0, startX, h)
    ctx.fillRect(endX, 0, w - endX, h)

    // Trim Start & End handles
    ctx.strokeStyle = '#F5F0E8'
    ctx.lineWidth = 2 * dpr
    ctx.beginPath()
    ctx.moveTo(startX, 0)
    ctx.lineTo(startX, h)
    ctx.moveTo(endX, 0)
    ctx.lineTo(endX, h)
    ctx.stroke()

    // Handle flags
    ctx.fillStyle = '#FF4D2E'
    ctx.fillRect(startX, 0, 12 * dpr, 14 * dpr)
    ctx.fillStyle = '#FFB020'
    ctx.fillRect(endX - 12 * dpr, h - 14 * dpr, 12 * dpr, 14 * dpr)

    // Playhead cursor
    if (playheadProgress !== null && playheadProgress >= 0 && playheadProgress <= 1) {
      const px = startX + playheadProgress * (endX - startX)
      ctx.strokeStyle = '#FFFFFF'
      ctx.shadowColor = '#FFFFFF'
      ctx.shadowBlur = 8 * dpr
      ctx.lineWidth = 2 * dpr
      ctx.beginPath()
      ctx.moveTo(px, 0)
      ctx.lineTo(px, h)
      ctx.stroke()
      ctx.shadowBlur = 0
    }
  }, [pad, playheadProgress])

  const getRatioFromEvent = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect()
    return Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width))
  }

  const handleCanvasDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!pad.hasSample) return
    e.currentTarget.setPointerCapture(e.pointerId)
    const ratio = getRatioFromEvent(e)
    const distStart = Math.abs(ratio - pad.trimStart)
    const distEnd = Math.abs(ratio - pad.trimEnd)
    if (distStart < 0.08 && distStart <= distEnd) {
      setDraggingHandle('start')
    } else if (distEnd < 0.08) {
      setDraggingHandle('end')
    } else if (distStart < distEnd) {
      setDraggingHandle('start')
      onUpdatePad({ trimStart: Math.min(ratio, pad.trimEnd - 0.03) })
    } else {
      setDraggingHandle('end')
      onUpdatePad({ trimEnd: Math.max(ratio, pad.trimStart + 0.03) })
    }
  }

  const handleCanvasMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!draggingHandle) return
    const ratio = getRatioFromEvent(e)
    if (draggingHandle === 'start') {
      onUpdatePad({ trimStart: Math.max(0, Math.min(ratio, pad.trimEnd - 0.03)) })
    } else {
      onUpdatePad({ trimEnd: Math.min(1, Math.max(ratio, pad.trimStart + 0.03)) })
    }
  }

  const handleCanvasUp = () => {
    setDraggingHandle(null)
  }

  const trimmedSeconds = pad.duration * (pad.trimEnd - pad.trimStart)

  return (
    <div className="hardware-panel flex flex-col gap-3 rounded-2xl p-3.5">
      {/* Header Row */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <span
            className="h-3.5 w-3.5 rounded-sm shadow-sm"
            style={{ backgroundColor: pad.color }}
          />
          <input
            type="text"
            value={pad.name}
            onChange={(e) => onUpdatePad({ name: e.target.value.toUpperCase().slice(0, 18) })}
            className="font-mono-tech w-36 rounded bg-[#121110] px-2 py-0.5 text-xs font-bold tracking-wider text-[#F5F0E8] outline-none ring-1 ring-white/10 focus:ring-[#FF4D2E]"
          />
          <span className="font-mono-tech text-[11px] text-[#9C9489]">
            {pad.id} • {pad.hasSample ? `${trimmedSeconds.toFixed(2)}s` : 'EMPTY'}
          </span>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            disabled={!pad.hasSample}
            onClick={() => onTriggerPad(0)}
            className="flex items-center gap-1 rounded-lg bg-[#FF4D2E] px-2.5 py-1 text-xs font-bold text-white shadow transition hover:bg-[#ff6246] disabled:opacity-35"
          >
            <Play className="h-3.5 w-3.5 fill-current" /> AUDITION
          </button>
          <button
            type="button"
            disabled={!pad.hasSample}
            onClick={() => setShowKeyboard((s) => !s)}
            className={`flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-semibold transition disabled:opacity-35 ${
              showKeyboard
                ? 'bg-[#FFB020] text-[#141312]'
                : 'bg-[#2B2825] text-[#F5F0E8] hover:bg-[#37332F]'
            }`}
            title="Play selected sample chromatically"
          >
            <Piano className="h-3.5 w-3.5" /> KEYS
          </button>
          <button
            type="button"
            disabled={!pad.hasSample}
            onClick={onSendPadToSynth}
            className="flex items-center gap-1 rounded-lg border border-[#2CEAA3]/30 bg-[#2CEAA3]/15 px-2 py-1 text-xs font-bold text-[#2CEAA3] transition hover:bg-[#2CEAA3]/25 disabled:opacity-35"
            title="Play this pad polyphonically inside the OP-1 Sample-Synth with Juno Filter, Chorus & Strudel"
          >
            <AudioWaveform className="h-3.5 w-3.5" /> → SYNTH
          </button>
          <button
            type="button"
            disabled={!pad.hasSample}
            onClick={onExportWav}
            className="rounded-lg bg-[#2B2825] p-1.5 text-[#9C9489] transition hover:bg-[#37332F] hover:text-white disabled:opacity-35"
            title="Export Pad as WAV"
          >
            <Download className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            disabled={!pad.hasSample}
            onClick={onClearPad}
            className="rounded-lg bg-[#2B2825] p-1.5 text-[#9C9489] transition hover:bg-red-500/20 hover:text-red-400 disabled:opacity-35"
            title="Clear Pad"
          >
            <Trash2 className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* OLED Waveform Canvas */}
      <div className="oled-screen relative h-28 w-full overflow-hidden rounded-xl">
        <canvas
          ref={canvasRef}
          onPointerDown={handleCanvasDown}
          onPointerMove={handleCanvasMove}
          onPointerUp={handleCanvasUp}
          onPointerCancel={handleCanvasUp}
          className="block h-full w-full cursor-ew-resize"
          style={{ touchAction: 'none' }}
        />
        {pad.hasSample && (
          <div className="font-mono-tech pointer-events-none absolute top-1.5 right-2 flex gap-2 rounded bg-black/60 px-1.5 py-0.5 text-[9px] text-white/70">
            <span>IN {(pad.trimStart * pad.duration).toFixed(2)}s</span>
            <span>OUT {(pad.trimEnd * pad.duration).toFixed(2)}s</span>
          </div>
        )}
      </div>

      {/* Koala Samurai Action Tools */}
      <div className="flex flex-wrap items-center gap-1.5">
        <button
          type="button"
          disabled={!pad.hasSample}
          onClick={() => onAutoChop(8)}
          className="flex items-center gap-1 rounded-lg border border-[#FFB020]/30 bg-[#FFB020]/10 px-2.5 py-1 text-[11px] font-bold text-[#FFB020] transition hover:bg-[#FFB020]/20 disabled:opacity-35"
          title="Auto-detect transients and chop across 8 pads"
        >
          <Scissors className="h-3.5 w-3.5" /> AUTO-CHOP 8
        </button>
        <button
          type="button"
          disabled={!pad.hasSample}
          onClick={() => onAutoChop(4)}
          className="flex items-center gap-1 rounded-lg bg-[#2B2825] px-2.5 py-1 text-[11px] font-semibold text-[#F5F0E8] transition hover:bg-[#37332F] disabled:opacity-35"
        >
          CHOP 4
        </button>
        <button
          type="button"
          disabled={!pad.hasSample || (pad.trimStart === 0 && pad.trimEnd === 1)}
          onClick={onCropTrim}
          className="flex items-center gap-1 rounded-lg bg-[#2B2825] px-2.5 py-1 text-[11px] font-semibold text-[#F5F0E8] transition hover:bg-[#37332F] disabled:opacity-35"
          title="Destructively crop buffer to trim handles"
        >
          <Crop className="h-3.5 w-3.5" /> CROP
        </button>
        <button
          type="button"
          disabled={!pad.hasSample}
          onClick={onNormalize}
          className="flex items-center gap-1 rounded-lg bg-[#2B2825] px-2.5 py-1 text-[11px] font-semibold text-[#F5F0E8] transition hover:bg-[#37332F] disabled:opacity-35"
        >
          <Sparkles className="h-3.5 w-3.5" /> NORM
        </button>
        <button
          type="button"
          disabled={!pad.hasSample}
          onClick={() => onUpdatePad({ reverse: !pad.reverse })}
          className={`flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-bold transition disabled:opacity-35 ${
            pad.reverse
              ? 'bg-[#2CEAA3] text-[#11100F]'
              : 'bg-[#2B2825] text-[#F5F0E8] hover:bg-[#37332F]'
          }`}
        >
          <RotateCcw className="h-3.5 w-3.5" /> REV
        </button>
        <button
          type="button"
          disabled={!pad.hasSample}
          onClick={() =>
            onUpdatePad({
              bpmSync: !pad.bpmSync,
              originalBpm: pad.originalBpm ?? 92,
            })
          }
          className={`font-mono-tech flex items-center gap-1 rounded-lg px-2.5 py-1 text-[10px] font-extrabold transition disabled:opacity-35 ${
            pad.bpmSync
              ? 'bg-[#3B82F6] text-white shadow'
              : 'bg-[#2B2825] text-[#9C9489] hover:bg-[#37332F] hover:text-white'
          }`}
          title="Auto-stretch loop playback speed to lock to master BPM"
        >
          BPM SYNC{pad.bpmSync ? ` (${pad.originalBpm ?? 92})` : ''}
        </button>
      </div>

      {/* Play Mode & Choke Group Strip */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-[#141312] p-2">
        <div className="flex items-center gap-1">
          <span className="mr-1 text-[10px] font-bold tracking-wider text-[#9C9489] uppercase">
            MODE
          </span>
          {(['oneshot', 'gate', 'loop'] as PadPlayMode[]).map((m) => (
            <button
              key={m}
              type="button"
              onClick={() => onUpdatePad({ playMode: m })}
              className={`rounded-md px-2 py-0.5 text-[10px] font-bold uppercase transition ${
                pad.playMode === m
                  ? 'bg-[#FF4D2E] text-white'
                  : 'bg-[#23201E] text-[#9C9489] hover:text-white'
              }`}
            >
              {m === 'oneshot' ? '1-SHOT' : m}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-1">
          <span className="mr-1 text-[10px] font-bold tracking-wider text-[#9C9489] uppercase">
            CHOKE
          </span>
          {[0, 1, 2, 3, 4].map((cg) => (
            <button
              key={cg}
              type="button"
              onClick={() => onUpdatePad({ chokeGroup: cg })}
              className={`font-mono-tech h-5 w-6 rounded text-[10px] font-bold transition ${
                pad.chokeGroup === cg
                  ? 'bg-[#3B82F6] text-white'
                  : 'bg-[#23201E] text-[#9C9489] hover:text-white'
              }`}
            >
              {cg === 0 ? '—' : cg}
            </button>
          ))}
        </div>
      </div>

      {/* Knobs Row */}
      <div className="grid grid-cols-3 gap-2 rounded-xl bg-[#141312] px-2 py-3 sm:grid-cols-6">
        <RotaryKnob
          label="PITCH"
          value={pad.pitch}
          min={-24}
          max={24}
          step={1}
          defaultValue={0}
          bipolar
          accent="#FF4D2E"
          formatValue={(v) => `${v > 0 ? '+' : ''}${Math.round(v)}st`}
          onChange={(pitch) => onUpdatePad({ pitch })}
        />
        <RotaryKnob
          label="TONE"
          value={pad.tone}
          min={-1}
          max={1}
          step={0.02}
          defaultValue={0}
          bipolar
          accent="#FFB020"
          formatValue={(v) => (Math.abs(v) < 0.04 ? 'FLAT' : v < 0 ? `LP ${Math.round(-v * 100)}` : `HP ${Math.round(v * 100)}`)}
          onChange={(tone) => onUpdatePad({ tone })}
        />
        <RotaryKnob
          label="VOL"
          value={pad.volume}
          min={-24}
          max={6}
          step={0.5}
          defaultValue={0}
          accent="#2CEAA3"
          formatValue={(v) => `${v > 0 ? '+' : ''}${v.toFixed(1)}dB`}
          onChange={(volume) => onUpdatePad({ volume })}
        />
        <RotaryKnob
          label="PAN"
          value={pad.pan}
          min={-1}
          max={1}
          step={0.05}
          defaultValue={0}
          bipolar
          accent="#3B82F6"
          formatValue={(v) => (Math.abs(v) < 0.05 ? 'CTR' : v < 0 ? `L${Math.round(-v * 100)}` : `R${Math.round(v * 100)}`)}
          onChange={(pan) => onUpdatePad({ pan })}
        />
        <RotaryKnob
          label="ATK"
          value={pad.attack}
          min={0.002}
          max={0.5}
          step={0.005}
          defaultValue={0.002}
          accent="#A855F7"
          formatValue={(v) => `${Math.round(v * 1000)}ms`}
          onChange={(attack) => onUpdatePad({ attack })}
        />
        <RotaryKnob
          label="REL"
          value={pad.release}
          min={0.02}
          max={1.5}
          step={0.02}
          defaultValue={0.08}
          accent="#EC4899"
          formatValue={(v) => `${Math.round(v * 1000)}ms`}
          onChange={(release) => onUpdatePad({ release })}
        />
      </div>

      {/* Chromatic Pad Keyboard (Koala Keyboard mode) */}
      {showKeyboard && pad.hasSample && (
        <div className="rounded-xl bg-[#141312] p-2">
          <div className="mb-1.5 flex items-center justify-between text-[10px] text-[#9C9489]">
            <span className="font-bold tracking-wider uppercase">
              CHROMATIC SAMPLE KEYBOARD ({pad.name})
            </span>
            <span className="font-mono-tech">0..+12 ST</span>
          </div>
          <div className="grid grid-cols-13 gap-1">
            {CHROMATIC_NOTES.map((n) => (
              <button
                key={n.label}
                type="button"
                onPointerDown={() => onTriggerPad(n.offset)}
                className={`font-mono-tech flex h-12 flex-col items-center justify-end rounded-md pb-1 text-[9px] font-bold transition active:scale-95 ${
                  n.black
                    ? 'bg-[#1D1B1A] text-[#FFB020] ring-1 ring-white/10 hover:bg-[#2F2B28]'
                    : 'bg-[#F5F0E8] text-[#141312] hover:bg-white'
                }`}
              >
                {n.label}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}
