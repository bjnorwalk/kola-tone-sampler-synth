import React, { useRef } from 'react'

interface VerticalFaderProps {
  label: string
  value: number
  min: number
  max: number
  step?: number
  defaultValue?: number
  accent?: string
  height?: number
  logarithmic?: boolean
  formatValue?: (v: number) => string
  onChange: (value: number) => void
}

export const VerticalFader: React.FC<VerticalFaderProps> = ({
  label,
  value,
  min,
  max,
  step = 0.01,
  defaultValue,
  accent = '#FFB020',
  height = 104,
  logarithmic = false,
  formatValue,
  onChange,
}) => {
  const trackRef = useRef<HTMLDivElement | null>(null)
  const draggingRef = useRef(false)

  const valueToNorm = (v: number) => {
    const clamped = Math.max(min, Math.min(max, v))
    if (logarithmic && min > 0) {
      return Math.log(clamped / min) / Math.log(max / min)
    }
    return (clamped - min) / (max - min || 1)
  }

  const normToValue = (n: number) => {
    const c = Math.max(0, Math.min(1, n))
    let raw: number
    if (logarithmic && min > 0) {
      raw = min * Math.pow(max / min, c)
    } else {
      raw = min + c * (max - min)
    }
    if (step > 0) raw = Math.round(raw / step) * step
    return Math.max(min, Math.min(max, raw))
  }

  const norm = valueToNorm(value)
  const pct = Math.round(norm * 100)

  const updateFromPointer = (clientY: number) => {
    const el = trackRef.current
    if (!el) return
    const rect = el.getBoundingClientRect()
    const n = 1 - (clientY - rect.top) / rect.height
    onChange(normToValue(n))
  }

  const handleDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.preventDefault()
    e.currentTarget.setPointerCapture(e.pointerId)
    draggingRef.current = true
    updateFromPointer(e.clientY)
  }

  const handleMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!draggingRef.current) return
    updateFromPointer(e.clientY)
  }

  const handleUp = () => {
    draggingRef.current = false
  }

  const handleWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    e.preventDefault()
    const dir = e.deltaY < 0 ? 1 : -1
    onChange(normToValue(norm + dir * 0.04))
  }

  const display = formatValue
    ? formatValue(value)
    : max >= 100
      ? Math.round(value).toString()
      : value.toFixed(2)

  return (
    <div className="flex flex-col items-center gap-1.5 select-none">
      <div className="font-mono-tech text-[9px] font-bold text-[#F5F0E8]">{display}</div>

      <div
        ref={trackRef}
        role="slider"
        aria-label={label}
        aria-valuemin={min}
        aria-valuemax={max}
        aria-valuenow={Number(value.toFixed(2))}
        tabIndex={0}
        onPointerDown={handleDown}
        onPointerMove={handleMove}
        onPointerUp={handleUp}
        onPointerCancel={handleUp}
        onWheel={handleWheel}
        onDoubleClick={() => defaultValue !== undefined && onChange(defaultValue)}
        style={{ height, touchAction: 'none' }}
        title={`${label}: ${display} (drag vertical, double-click reset)`}
        className="relative flex w-7 cursor-ns-resize items-center justify-center rounded-md bg-[#0B0A09] ring-1 ring-white/10"
      >
        {/* Recessed fader slot */}
        <div className="pointer-events-none absolute inset-y-2 w-1 rounded-full bg-black shadow-inner" />

        {/* Tick marks */}
        <div className="pointer-events-none absolute inset-y-2 inset-x-1 flex flex-col justify-between opacity-25">
          {[0, 1, 2, 3, 4].map((t) => (
            <div key={t} className="h-px w-full bg-white/50" />
          ))}
        </div>

        {/* Active LED bar */}
        <div
          className="pointer-events-none absolute bottom-1.5 w-1.5 rounded-full"
          style={{
            height: `calc(${pct}% - 8px)`,
            minHeight: pct > 3 ? 4 : 0,
            backgroundColor: accent,
            boxShadow: pct > 5 ? `0 0 8px ${accent}88` : 'none',
          }}
        />

        {/* Juno-106 style slider cap */}
        <div
          className="pointer-events-none absolute flex h-3.5 w-6 items-center justify-center rounded-[3px] border border-white/20 bg-gradient-to-b from-[#3A3632] to-[#1D1B1A] shadow-[0_2px_6px_rgba(0,0,0,0.85)]"
          style={{
            bottom: `calc(${pct}% * 0.84 + 2px)`,
          }}
        >
          <span
            className="h-[2px] w-4 rounded-full"
            style={{ backgroundColor: accent }}
          />
        </div>
      </div>

      <span className="text-[9px] font-extrabold tracking-wider text-[#9C9489] uppercase">
        {label}
      </span>
    </div>
  )
}
