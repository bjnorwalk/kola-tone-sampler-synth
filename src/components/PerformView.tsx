import React, { useRef } from 'react'
import {
  Lock,
  Unlock,
  RotateCcw,
  Radio,
  Square,
  Sliders,
} from 'lucide-react'
import type { PadData, PerformFxId, PerformFxState } from '../types/audio'
import { OledVisualizer } from './OledVisualizer'

interface PerformViewProps {
  fxState: PerformFxState
  onUpdateFx: (id: PerformFxId, amount: number) => void
  onToggleHold: (id: PerformFxId) => void
  onToggleHoldAll: () => void
  onResetAllFx: () => void
  pads: PadData[]
  resampleTargetPadId: string
  onChangeResampleTargetPad: (padId: string) => void
  isResampling: boolean
  onToggleResample: () => void
}

const FX_STRIPS: {
  id: PerformFxId
  label: string
  sub: string
  color: string
}[] = [
  { id: 'stutter', label: 'STUTTER', sub: 'BEAT GATE', color: '#FF4D2E' },
  { id: 'crush', label: 'CRUSH', sub: 'LO-FI BITS', color: '#FFB020' },
  { id: 'lpf', label: 'LPF', sub: 'LOW SWEEP', color: '#2CEAA3' },
  { id: 'hpf', label: 'HPF', sub: 'HIGH SWEEP', color: '#20C4CB' },
  { id: 'delay', label: 'DUB ECHO', sub: 'TAPE DELAY', color: '#3B82F6' },
  { id: 'reverb', label: 'WASH', sub: 'HALL REVERB', color: '#A855F7' },
  { id: 'vibrato', label: 'WARBLE', sub: 'TAPE PITCH', color: '#EC4899' },
  { id: 'drive', label: 'DIRTY', sub: 'OVERDRIVE', color: '#FF7A2E' },
]

interface FxFaderStripProps {
  id: PerformFxId
  label: string
  sub: string
  color: string
  amount: number
  hold: boolean
  onAmountChange: (amount: number) => void
  onToggleHold: () => void
}

const FxFaderStrip: React.FC<FxFaderStripProps> = ({
  label,
  sub,
  color,
  amount,
  hold,
  onAmountChange,
  onToggleHold,
}) => {
  const trackRef = useRef<HTMLDivElement | null>(null)
  const draggingRef = useRef(false)

  const calcValueFromPointer = (clientY: number) => {
    const el = trackRef.current
    if (!el) return 0
    const rect = el.getBoundingClientRect()
    const norm = 1 - (clientY - rect.top) / rect.height
    return Math.max(0, Math.min(1, norm))
  }

  const handleDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.preventDefault()
    e.currentTarget.setPointerCapture(e.pointerId)
    draggingRef.current = true
    onAmountChange(calcValueFromPointer(e.clientY))
  }

  const handleMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!draggingRef.current) return
    onAmountChange(calcValueFromPointer(e.clientY))
  }

  const handleUp = () => {
    if (!draggingRef.current) return
    draggingRef.current = false
    if (!hold) {
      onAmountChange(0)
    }
  }

  const pct = Math.round(amount * 100)
  const active = amount > 0.02

  return (
    <div className="flex flex-col items-center gap-2 rounded-2xl bg-[#141312] p-2.5 ring-1 ring-white/5">
      <div className="text-center">
        <div
          className="text-[11px] font-extrabold tracking-wider"
          style={{ color: active ? color : '#F5F0E8' }}
        >
          {label}
        </div>
        <div className="font-mono-tech text-[9px] text-[#69625A]">{sub}</div>
      </div>

      {/* Koala-style vertical punch-in touch strip */}
      <div
        ref={trackRef}
        role="slider"
        aria-label={label}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={pct}
        tabIndex={0}
        onPointerDown={handleDown}
        onPointerMove={handleMove}
        onPointerUp={handleUp}
        onPointerCancel={handleUp}
        style={{ touchAction: 'none' }}
        className="relative flex h-56 w-full cursor-ns-resize flex-col justify-end overflow-hidden rounded-xl border border-white/10 bg-[#0B0A09] shadow-inner select-none"
      >
        {/* Background graduation ticks */}
        <div className="pointer-events-none absolute inset-0 flex flex-col justify-between p-2 opacity-20">
          {[0, 1, 2, 3, 4, 5, 6].map((t) => (
            <div key={t} className="h-px w-full bg-white/40" />
          ))}
        </div>

        {/* Active vertical fill */}
        <div
          className="pointer-events-none w-full transition-[height] duration-75"
          style={{
            height: `${pct}%`,
            background: `linear-gradient(180deg, ${color} 0%, ${color}44 100%)`,
            boxShadow: active ? `0 0 24px ${color}66` : 'none',
          }}
        />

        {/* Fader thumb bar */}
        <div
          className="pointer-events-none absolute inset-x-1.5 h-2 rounded-full bg-[#F5F0E8] shadow"
          style={{
            bottom: `calc(${pct}% - 4px)`,
            opacity: active ? 1 : 0.35,
          }}
        />

        {/* Percentage readout */}
        <div className="font-mono-tech pointer-events-none absolute top-2 inset-x-0 text-center text-[11px] font-bold text-white/80">
          {pct}%
        </div>
      </div>

      {/* HOLD toggle */}
      <button
        type="button"
        onClick={onToggleHold}
        className={`flex w-full items-center justify-center gap-1 rounded-lg py-1.5 text-[10px] font-extrabold tracking-wider uppercase transition ${
          hold
            ? 'text-[#11100F] shadow'
            : 'bg-[#23201E] text-[#9C9489] hover:bg-[#2F2B28] hover:text-white'
        }`}
        style={hold ? { backgroundColor: color } : undefined}
      >
        {hold ? <Lock className="h-3 w-3" /> : <Unlock className="h-3 w-3" />}
        HOLD
      </button>
    </div>
  )
}

export const PerformView: React.FC<PerformViewProps> = ({
  fxState,
  onUpdateFx,
  onToggleHold,
  onToggleHoldAll,
  onResetAllFx,
  pads,
  resampleTargetPadId,
  onChangeResampleTargetPad,
  isResampling,
  onToggleResample,
}) => {
  const allHeld = FX_STRIPS.every((s) => fxState[s.id].hold)

  return (
    <div className="flex flex-col gap-4">
      {/* Top Perform Console Header + Dual OLED Analyzers */}
      <div className="hardware-panel flex flex-col gap-3 rounded-2xl p-3.5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#3B82F6]/20 text-[#3B82F6]">
              <Sliders className="h-4 w-4" />
            </div>
            <div>
              <h2 className="text-sm font-extrabold tracking-wide text-[#F5F0E8] uppercase">
                MASTER PERFORM FX BUS
              </h2>
              <p className="text-[11px] text-[#9C9489]">
                Drag strips vertically for momentary Koala-style punch-in FX, or engage HOLD to latch.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Resample Live Performance -> Pad */}
            <div className="flex items-center gap-1.5 rounded-xl border border-[#3B82F6]/30 bg-[#3B82F6]/10 px-2.5 py-1.5">
              <span className="font-mono-tech text-[10px] font-bold text-[#93C5FD]">
                RESAMPLE →
              </span>
              <select
                value={resampleTargetPadId}
                onChange={(e) => onChangeResampleTargetPad(e.target.value)}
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
                onClick={onToggleResample}
                className={`flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-bold transition ${
                  isResampling
                    ? 'rec-pulse bg-[#FF4D2E] text-white'
                    : 'bg-[#3B82F6] text-white hover:bg-[#5294ff]'
                }`}
              >
                {isResampling ? (
                  <>
                    <Square className="h-3 w-3 fill-current" /> STOP
                  </>
                ) : (
                  <>
                    <Radio className="h-3.5 w-3.5" /> CAPTURE FX
                  </>
                )}
              </button>
            </div>

            <button
              type="button"
              onClick={onToggleHoldAll}
              className={`flex items-center gap-1 rounded-lg px-3 py-1.5 text-xs font-bold transition ${
                allHeld
                  ? 'bg-[#FFB020] text-[#141312]'
                  : 'bg-[#2B2825] text-[#F5F0E8] hover:bg-[#3A3531]'
              }`}
            >
              {allHeld ? <Lock className="h-3.5 w-3.5" /> : <Unlock className="h-3.5 w-3.5" />}
              {allHeld ? 'HOLD ALL: ON' : 'HOLD ALL'}
            </button>

            <button
              type="button"
              onClick={onResetAllFx}
              className="flex items-center gap-1 rounded-lg bg-[#2B2825] px-3 py-1.5 text-xs font-bold text-[#F5F0E8] transition hover:bg-red-500/20 hover:text-red-300"
            >
              <RotateCcw className="h-3.5 w-3.5" /> KILL FX
            </button>
          </div>
        </div>

        {/* Dual Wide OLED Monitors */}
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          <OledVisualizer height={68} accent="#2CEAA3" defaultMode="scope" />
          <OledVisualizer height={68} accent="#3B82F6" defaultMode="fft" />
        </div>
      </div>

      {/* 8 Koala Perform FX Vertical Strips */}
      <div className="hardware-panel rounded-2xl p-3.5">
        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4 lg:grid-cols-8">
          {FX_STRIPS.map((strip) => (
            <FxFaderStrip
              key={strip.id}
              id={strip.id}
              label={strip.label}
              sub={strip.sub}
              color={strip.color}
              amount={fxState[strip.id].amount}
              hold={fxState[strip.id].hold}
              onAmountChange={(amt) => onUpdateFx(strip.id, amt)}
              onToggleHold={() => onToggleHold(strip.id)}
            />
          ))}
        </div>
      </div>
    </div>
  )
}
