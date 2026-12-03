import React, { useMemo } from 'react'
import type { SynthParams } from '../../types/audio'
import { VerticalFader } from '../VerticalFader'

interface EnvelopePanelProps {
  params: SynthParams
  onChangeParams: (patch: Partial<SynthParams>) => void
}

export const EnvelopePanel: React.FC<EnvelopePanelProps> = ({ params, onChangeParams }) => {
  const adsrPath = useMemo(() => {
    const aX = Math.min(34, (params.attack / 1.5) * 34 + 4)
    const dX = aX + Math.min(34, (params.decay / 1.5) * 34 + 6)
    const sY = 42 - params.sustain * 34
    const rX = Math.min(118, dX + 18 + (params.release / 2.5) * 30)
    return `M 2 42 L ${aX} 6 L ${dX} ${sY} L ${dX + 18} ${sY} L ${rX} 42`
  }, [params.attack, params.decay, params.sustain, params.release])

  return (
    <div className="flex flex-col gap-2.5 rounded-xl bg-[#141312] p-3 ring-1 ring-white/5">
      <div className="flex items-center justify-between">
        <span className="text-[10px] font-extrabold tracking-widest text-[#FF4D2E] uppercase">
          03 // ENV ADSR
        </span>
        <span className="font-mono-tech text-[9px] text-[#69625A]">VCA</span>
      </div>

      <div className="oled-screen flex h-10 items-center justify-center rounded-lg px-2">
        <svg viewBox="0 0 120 46" className="h-full w-full">
          <path d={`${adsrPath} L 2 42 Z`} fill="rgba(255, 77, 46, 0.18)" />
          <path d={adsrPath} fill="none" stroke="#FF4D2E" strokeWidth={2} strokeLinejoin="round" />
        </svg>
      </div>

      <div className="mt-auto flex items-end justify-around pt-1">
        <VerticalFader
          label="ATK"
          value={params.attack}
          min={0.002}
          max={1.5}
          step={0.005}
          defaultValue={0.02}
          accent="#FF4D2E"
          formatValue={(v) => (v < 0.1 ? `${Math.round(v * 1000)}m` : `${v.toFixed(2)}s`)}
          onChange={(attack) => onChangeParams({ attack })}
        />
        <VerticalFader
          label="DEC"
          value={params.decay}
          min={0.02}
          max={1.8}
          step={0.02}
          defaultValue={0.35}
          accent="#FF4D2E"
          formatValue={(v) => `${v.toFixed(2)}s`}
          onChange={(decay) => onChangeParams({ decay })}
        />
        <VerticalFader
          label="SUS"
          value={params.sustain}
          min={0}
          max={1}
          step={0.02}
          defaultValue={0.6}
          accent="#FF4D2E"
          formatValue={(v) => `${Math.round(v * 100)}%`}
          onChange={(sustain) => onChangeParams({ sustain })}
        />
        <VerticalFader
          label="REL"
          value={params.release}
          min={0.03}
          max={3.0}
          step={0.03}
          defaultValue={0.5}
          accent="#FF4D2E"
          formatValue={(v) => `${v.toFixed(2)}s`}
          onChange={(release) => onChangeParams({ release })}
        />
      </div>
    </div>
  )
}
