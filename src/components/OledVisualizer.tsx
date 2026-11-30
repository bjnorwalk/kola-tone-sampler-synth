import React, { useEffect, useRef, useState } from 'react'
import { audioEngine } from '../audio/engine'

interface OledVisualizerProps {
  height?: number
  accent?: string
  compact?: boolean
  defaultMode?: 'scope' | 'fft'
}

export const OledVisualizer: React.FC<OledVisualizerProps> = ({
  height = 44,
  accent = '#2CEAA3',
  compact = false,
  defaultMode = 'scope',
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const [mode, setMode] = useState<'scope' | 'fft'>(defaultMode)

  useEffect(() => {
    let rafId = 0
    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return

    const draw = () => {
      const dpr = window.devicePixelRatio || 1
      const rect = canvas.getBoundingClientRect()
      if (canvas.width !== Math.floor(rect.width * dpr) || canvas.height !== Math.floor(rect.height * dpr)) {
        canvas.width = Math.max(1, Math.floor(rect.width * dpr))
        canvas.height = Math.max(1, Math.floor(rect.height * dpr))
      }

      const w = canvas.width
      const h = canvas.height
      ctx.clearRect(0, 0, w, h)

      // Subtle OLED grid lines
      ctx.strokeStyle = 'rgba(255,255,255,0.045)'
      ctx.lineWidth = 1
      ctx.beginPath()
      ctx.moveTo(0, h / 2)
      ctx.lineTo(w, h / 2)
      ctx.stroke()

      if (mode === 'scope') {
        const wave = audioEngine.getWaveformValues()
        ctx.strokeStyle = accent
        ctx.lineWidth = Math.max(1.5, 1.8 * dpr)
        ctx.shadowColor = accent
        ctx.shadowBlur = 6 * dpr
        ctx.beginPath()

        const len = wave.length
        for (let i = 0; i < len; i++) {
          const x = (i / (len - 1)) * w
          const v = Math.max(-1, Math.min(1, wave[i] || 0))
          const y = h / 2 - v * (h * 0.42)
          if (i === 0) ctx.moveTo(x, y)
          else ctx.lineTo(x, y)
        }
        ctx.stroke()
        ctx.shadowBlur = 0
      } else {
        const fft = audioEngine.getFftValues()
        const bars = Math.min(36, fft.length)
        const barW = w / bars
        for (let i = 0; i < bars; i++) {
          const db = fft[i] ?? -100
          const norm = Math.max(0.03, Math.min(1, (db + 92) / 80))
          const bh = norm * (h * 0.85)
          const x = i * barW + barW * 0.14
          const y = h - bh
          ctx.fillStyle = norm > 0.78 ? '#FF4D2E' : norm > 0.55 ? '#FFB020' : accent
          ctx.fillRect(x, y, Math.max(2, barW * 0.72), bh)
        }
      }

      // Level meter bar at right edge
      const db = audioEngine.getMasterLevelDb()
      const levelNorm = Math.max(0, Math.min(1, (db + 54) / 54))
      const meterW = 4 * dpr
      const meterH = levelNorm * (h - 6 * dpr)
      ctx.fillStyle = levelNorm > 0.88 ? '#FF4D2E' : levelNorm > 0.65 ? '#FFB020' : '#2CEAA3'
      ctx.fillRect(w - meterW - 3 * dpr, h - meterH - 3 * dpr, meterW, meterH)

      rafId = requestAnimationFrame(draw)
    }

    rafId = requestAnimationFrame(draw)
    return () => cancelAnimationFrame(rafId)
  }, [accent, mode])

  return (
    <button
      type="button"
      onClick={() => setMode((m) => (m === 'scope' ? 'fft' : 'scope'))}
      title="Click to switch Oscilloscope / Spectrum"
      className="oled-screen relative w-full overflow-hidden rounded-lg text-left transition-colors hover:border-white/20"
      style={{ height }}
    >
      <canvas ref={canvasRef} className="block h-full w-full" />
      {!compact && (
        <span className="font-mono-tech pointer-events-none absolute top-1.5 left-2 text-[9px] font-semibold tracking-widest text-white/45 uppercase">
          {mode === 'scope' ? 'OLED // SCOPE' : 'OLED // FFT'}
        </span>
      )}
    </button>
  )
}
