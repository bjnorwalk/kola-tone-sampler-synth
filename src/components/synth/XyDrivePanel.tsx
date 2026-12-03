import React from 'react'
import type { SynthParams } from '../../types/audio'
import { XYPad } from '../XYPad'
import { OledVisualizer } from '../OledVisualizer'

interface XyDrivePanelProps {
  params: SynthParams
  onChangeParams: (patch: Partial<SynthParams>) => void
}

export const XyDrivePanel: React.FC<XyDrivePanelProps> = ({ params, onChangeParams }) => {
  return (
    <div className="flex flex-col gap-2.5 rounded-xl bg-[#141312] p-3 ring-1 ring-white/5">
      <div className="flex items-center justify-between">
        <span className="text-[10px] font-extrabold tracking-widest text-[#EC4899] uppercase">
          05 // XY + DRIVE
        </span>
        <span className="font-mono-tech text-[9px] text-[#9C9489]">
          DRV {Math.round(params.drive * 100)}%
        </span>
      </div>

      <XYPad
        cutoff={params.filterCutoff}
        resonance={params.filterResonance}
        onChange={(filterCutoff, filterResonance) =>
          onChangeParams({ filterCutoff, filterResonance })
        }
      />

      <div className="flex items-center gap-2">
        <span className="font-mono-tech text-[9px] font-bold text-[#FF7A2E]">DRIVE</span>
        <input
          type="range"
          min={0}
          max={1}
          step={0.02}
          value={params.drive}
          onChange={(e) => onChangeParams({ drive: parseFloat(e.target.value) })}
          className="tactile-range flex-1"
          aria-label="Synth Drive"
        />
      </div>

      <OledVisualizer height={36} accent="#FFB020" compact />
    </div>
  )
}
