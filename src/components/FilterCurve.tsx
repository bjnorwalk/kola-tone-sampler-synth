import React, { useMemo } from 'react'

interface FilterCurveProps {
  filterType: 'lowpass' | 'bandpass' | 'highpass'
  cutoff: number // 80..12000 Hz
  resonance: number // 0.5..18
  hpfLevel: 0 | 1 | 2 | 3
}

const HPF_MAP: Record<0 | 1 | 2 | 3, number> = {
  0: 20,
  1: 120,
  2: 320,
  3: 680,
}

/**
 * Draws an approximate real-time 24dB/oct frequency response curve combining the Juno HPF and Ladder VCF.
 */
export const FilterCurve: React.FC<FilterCurveProps> = ({
  filterType,
  cutoff,
  resonance,
  hpfLevel,
}) => {
  const path = useMemo(() => {
    const w = 140
    const h = 38
    const baseLineY = 17
    const minFreq = 30
    const maxFreq = 16000
    const fc = Math.max(60, Math.min(14000, cutoff))
    const hpfFreq = HPF_MAP[hpfLevel]
    const qNorm = Math.max(0, Math.min(1, (resonance - 0.5) / 17.5))

    const pts: string[] = []
    const steps = 48
    for (let i = 0; i <= steps; i++) {
      const nx = i / steps
      const f = minFreq * Math.pow(maxFreq / minFreq, nx)
      const ratio = f / fc

      let db = 0
      if (filterType === 'lowpass') {
        if (ratio > 1) {
          db -= 24 * Math.log2(ratio)
        }
      } else if (filterType === 'highpass') {
        if (ratio < 1) {
          db -= 24 * Math.log2(1 / Math.max(0.01, ratio))
        }
      } else {
        // bandpass
        const distOct = Math.abs(Math.log2(Math.max(0.01, ratio)))
        db -= 18 * distOct
      }

      // Resonance peak around cutoff
      const distFromCutoff = Math.abs(Math.log2(Math.max(0.01, ratio)))
      if (distFromCutoff < 0.75) {
        const bell = Math.exp(-Math.pow(distFromCutoff / 0.22, 2))
        db += qNorm * 14 * bell
      }

      // Pre-VCF Juno HPF rolloff
      if (hpfLevel > 0 && f < hpfFreq) {
        db -= 12 * Math.log2(hpfFreq / Math.max(10, f))
      }

      const clampedDb = Math.max(-28, Math.min(14, db))
      const y = baseLineY - clampedDb * 0.82
      const x = nx * w
      pts.push(`${i === 0 ? 'M' : 'L'} ${x.toFixed(1)} ${Math.max(3, Math.min(h - 2, y)).toFixed(1)}`)
    }
    return pts.join(' ')
  }, [filterType, cutoff, resonance, hpfLevel])

  const cutoffX = useMemo(() => {
    const nx = Math.log(Math.max(30, cutoff) / 30) / Math.log(16000 / 30)
    return Math.max(4, Math.min(136, nx * 140))
  }, [cutoff])

  return (
    <div className="oled-screen relative h-10 w-full overflow-hidden rounded-lg px-1">
      <svg viewBox="0 0 140 38" preserveAspectRatio="none" className="h-full w-full">
        <line x1="0" y1="17" x2="140" y2="17" stroke="rgba(255,255,255,0.08)" strokeDasharray="2 2" />
        <line x1={cutoffX} y1="0" x2={cutoffX} y2="38" stroke="rgba(44,234,163,0.3)" strokeWidth="1" />
        <path d={`${path} L 140 38 L 0 38 Z`} fill="rgba(44, 234, 163, 0.14)" />
        <path d={path} fill="none" stroke="#2CEAA3" strokeWidth="1.8" strokeLinejoin="round" />
      </svg>
    </div>
  )
}
