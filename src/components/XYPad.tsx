import React, { useRef } from 'react'

interface XYPadProps {
  cutoff: number // 80..12000
  resonance: number // 0.5..18
  onChange: (cutoff: number, resonance: number) => void
}

export const XYPad: React.FC<XYPadProps> = ({ cutoff, resonance, onChange }) => {
  const padRef = useRef<HTMLDivElement | null>(null)
  const draggingRef = useRef(false)

  const xNorm = Math.max(0, Math.min(1, Math.log(Math.max(80, cutoff) / 80) / Math.log(12000 / 80)))
  const yNorm = Math.max(0, Math.min(1, (resonance - 0.5) / (18 - 0.5)))

  const update = (clientX: number, clientY: number) => {
    const el = padRef.current
    if (!el) return
    const rect = el.getBoundingClientRect()
    const nx = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width))
    const ny = Math.max(0, Math.min(1, 1 - (clientY - rect.top) / rect.height))
    const nextCutoff = Math.round(80 * Math.pow(12000 / 80, nx))
    const nextReso = Number((0.5 + ny * 17.5).toFixed(1))
    onChange(nextCutoff, nextReso)
  }

  return (
    <div
      ref={padRef}
      role="application"
      aria-label="Filter Cutoff and Resonance XY Pad"
      onPointerDown={(e) => {
        e.preventDefault()
        e.currentTarget.setPointerCapture(e.pointerId)
        draggingRef.current = true
        update(e.clientX, e.clientY)
      }}
      onPointerMove={(e) => {
        if (!draggingRef.current) return
        update(e.clientX, e.clientY)
      }}
      onPointerUp={() => {
        draggingRef.current = false
      }}
      onPointerCancel={() => {
        draggingRef.current = false
      }}
      style={{ touchAction: 'none' }}
      className="oled-screen relative h-28 w-full cursor-crosshair overflow-hidden rounded-xl select-none"
    >
      {/* Grid */}
      <div className="pointer-events-none absolute inset-0 grid grid-cols-4 grid-rows-3 opacity-15">
        {Array.from({ length: 12 }).map((_, i) => (
          <div key={i} className="border border-white/20" />
        ))}
      </div>

      {/* Crosshair lines */}
      <div
        className="pointer-events-none absolute inset-y-0 w-px bg-[#2CEAA3]/45"
        style={{ left: `${xNorm * 100}%` }}
      />
      <div
        className="pointer-events-none absolute inset-x-0 h-px bg-[#FFB020]/45"
        style={{ top: `${(1 - yNorm) * 100}%` }}
      />

      {/* Glowing Puck */}
      <div
        className="pointer-events-none absolute h-4 w-4 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white bg-[#2CEAA3] shadow-[0_0_16px_#2CEAA3]"
        style={{
          left: `${xNorm * 100}%`,
          top: `${(1 - yNorm) * 100}%`,
        }}
      />

      {/* Labels */}
      <div className="font-mono-tech pointer-events-none absolute top-1.5 left-2 text-[9px] font-bold text-[#2CEAA3]">
        XY MORPH
      </div>
      <div className="font-mono-tech pointer-events-none absolute right-2 bottom-1.5 text-[9px] text-white/65">
        {cutoff >= 1000 ? `${(cutoff / 1000).toFixed(1)}kHz` : `${Math.round(cutoff)}Hz`} • Q{' '}
        {resonance.toFixed(1)}
      </div>
    </div>
  )
}
