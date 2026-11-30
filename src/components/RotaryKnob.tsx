import React, { useRef, useState } from 'react'

interface RotaryKnobProps {
  label: string
  value: number
  min: number
  max: number
  step?: number
  defaultValue?: number
  accent?: string
  size?: number
  bipolar?: boolean
  formatValue?: (v: number) => string
  onChange: (value: number) => void
}

export const RotaryKnob: React.FC<RotaryKnobProps> = ({
  label,
  value,
  min,
  max,
  step = 0.01,
  defaultValue,
  accent = '#FF4D2E',
  size = 46,
  bipolar = false,
  formatValue,
  onChange,
}) => {
  const [dragging, setDragging] = useState(false)
  const startY = useRef(0)
  const startVal = useRef(value)

  const clampAndSnap = (raw: number) => {
    const clamped = Math.max(min, Math.min(max, raw))
    if (step > 0) {
      return Math.round(clamped / step) * step
    }
    return clamped
  }

  const normalized = Math.max(0, Math.min(1, (value - min) / (max - min || 1)))
  const startAngle = -135
  const sweepAngle = 270
  const currentAngle = startAngle + normalized * sweepAngle

  const cx = size / 2
  const cy = size / 2
  const r = size / 2 - 5

  const polarToCartesian = (angleDeg: number, radius: number) => {
    const rad = ((angleDeg - 90) * Math.PI) / 180
    return {
      x: cx + radius * Math.cos(rad),
      y: cy + radius * Math.sin(rad),
    }
  }

  const describeArc = (a1: number, a2: number) => {
    const start = polarToCartesian(a2, r)
    const end = polarToCartesian(a1, r)
    const largeArc = Math.abs(a2 - a1) <= 180 ? '0' : '1'
    const sweepFlag = a2 >= a1 ? '0' : '1'
    return `M ${start.x} ${start.y} A ${r} ${r} 0 ${largeArc} ${sweepFlag} ${end.x} ${end.y}`
  }

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.preventDefault()
    e.currentTarget.setPointerCapture(e.pointerId)
    setDragging(true)
    startY.current = e.clientY
    startVal.current = value
  }

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragging) return
    const dy = startY.current - e.clientY
    const sensitivity = e.shiftKey ? 450 : 150
    const delta = (dy / sensitivity) * (max - min)
    onChange(clampAndSnap(startVal.current + delta))
  }

  const handlePointerUp = () => {
    setDragging(false)
  }

  const handleWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    e.preventDefault()
    const dir = e.deltaY < 0 ? 1 : -1
    const delta = (max - min) * 0.03 * dir
    onChange(clampAndSnap(value + delta))
  }

  const handleDoubleClick = () => {
    if (defaultValue !== undefined) {
      onChange(defaultValue)
    }
  }

  const notchEnd = polarToCartesian(currentAngle, r - 6)
  const notchStart = polarToCartesian(currentAngle, r - 12)

  const displayVal = formatValue
    ? formatValue(value)
    : Math.abs(max - min) >= 20
      ? Math.round(value).toString()
      : value.toFixed(2)

  const valueArcPath = bipolar
    ? currentAngle >= 0
      ? describeArc(0, currentAngle)
      : describeArc(currentAngle, 0)
    : describeArc(startAngle, Math.max(startAngle + 0.5, currentAngle))

  return (
    <div className="flex flex-col items-center gap-1 select-none">
      <div
        role="slider"
        aria-label={label}
        aria-valuemin={min}
        aria-valuemax={max}
        aria-valuenow={Number(value.toFixed(2))}
        tabIndex={0}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        onWheel={handleWheel}
        onDoubleClick={handleDoubleClick}
        title={`${label}: ${displayVal} (drag vertical, double-click reset)`}
        className={`relative cursor-ns-resize rounded-full transition-transform ${
          dragging ? 'scale-105' : 'hover:scale-[1.03]'
        }`}
        style={{ width: size, height: size, touchAction: 'none' }}
      >
        <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
          {/* Track background arc */}
          <path
            d={describeArc(startAngle, startAngle + sweepAngle)}
            fill="none"
            stroke="rgba(255,255,255,0.1)"
            strokeWidth={3}
            strokeLinecap="round"
          />
          {/* Active arc */}
          <path
            d={valueArcPath}
            fill="none"
            stroke={accent}
            strokeWidth={3}
            strokeLinecap="round"
          />
          {/* Anodized cap */}
          <circle
            cx={cx}
            cy={cy}
            r={r - 5}
            fill="#1D1B1A"
            stroke={dragging ? accent : 'rgba(255,255,255,0.12)'}
            strokeWidth={1.2}
          />
          {/* Pointer line */}
          <line
            x1={notchStart.x}
            y1={notchStart.y}
            x2={notchEnd.x}
            y2={notchEnd.y}
            stroke={dragging ? '#FFFFFF' : accent}
            strokeWidth={2.2}
            strokeLinecap="round"
          />
        </svg>
      </div>
      <div className="text-center leading-tight">
        <div className="font-mono-tech text-[10px] font-medium text-[#F5F0E8]">{displayVal}</div>
        <div className="text-[9px] font-semibold tracking-wider text-[#9C9489] uppercase">
          {label}
        </div>
      </div>
    </div>
  )
}
