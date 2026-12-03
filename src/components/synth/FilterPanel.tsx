import React from 'react'
import type { SynthParams } from '../../types/audio'
import { FilterCurve } from '../FilterCurve'
import { VerticalFader } from '../VerticalFader'

interface FilterPanelProps {
  params: SynthParams
  onChangeParams: (patch: Partial<SynthParams>) => void
}

export const FilterPanel: React.FC<FilterPanelProps> = ({ params, onChangeParams }) => {
  return (
    <div className="flex flex-col gap-2.5 rounded-xl bg-[#141312] p-3 ring-1 ring-white/5">
      <div className="flex items-center justify-between">
        <span className="text-[10px] font-extrabold tracking-widest text-[#2CEAA3] uppercase">
          02 // HPF + VCF
        </span>
        <div className="flex gap-1">
          {(['lowpass', 'bandpass', 'highpass'] as const).map((ft) => (
            <button
              key={ft}
              type="button"
              onClick={() => onChangeParams({ filterType: ft })}
              className={`font-mono-tech rounded px-1.5 py-0.5 text-[9px] font-bold ${
                params.filterType === ft
                  ? 'bg-[#2CEAA3] text-[#11100F]'
                  : 'bg-[#23201E] text-[#9C9489]'
              }`}
            >
              {ft === 'lowpass' ? 'LP' : ft === 'bandpass' ? 'BP' : 'HP'}
            </button>
          ))}
        </div>
      </div>

      <FilterCurve
        filterType={params.filterType}
        cutoff={params.filterCutoff}
        resonance={params.filterResonance}
        hpfLevel={params.hpfLevel}
      />

      <div className="flex items-center justify-between rounded-lg bg-[#1C1A19] px-2 py-1">
        <span className="font-mono-tech text-[9px] font-bold text-[#9C9489]">HPF</span>
        <div className="flex gap-1">
          {([0, 1, 2, 3] as const).map((lvl) => (
            <button
              key={lvl}
              type="button"
              onClick={() => onChangeParams({ hpfLevel: lvl })}
              className={`font-mono-tech h-5 w-6 rounded text-[10px] font-bold transition ${
                params.hpfLevel === lvl
                  ? 'bg-[#2CEAA3] text-[#11100F]'
                  : 'bg-[#121110] text-[#9C9489] hover:text-white'
              }`}
            >
              {lvl}
            </button>
          ))}
        </div>
      </div>

      <div className="mt-auto flex items-end justify-around pt-0.5">
        <VerticalFader
          label="FREQ"
          value={params.filterCutoff}
          min={80}
          max={12000}
          step={10}
          defaultValue={1800}
          height={86}
          logarithmic
          accent="#2CEAA3"
          formatValue={(v) => (v >= 1000 ? `${(v / 1000).toFixed(1)}k` : `${Math.round(v)}`)}
          onChange={(filterCutoff) => onChangeParams({ filterCutoff })}
        />
        <VerticalFader
          label="RESO"
          value={params.filterResonance}
          min={0.5}
          max={18}
          step={0.2}
          defaultValue={2.5}
          height={86}
          accent="#2CEAA3"
          formatValue={(v) => v.toFixed(1)}
          onChange={(filterResonance) => onChangeParams({ filterResonance })}
        />
        <VerticalFader
          label="ENV"
          value={params.filterEnvAmount}
          min={0}
          max={4}
          step={0.1}
          defaultValue={1.8}
          height={86}
          accent="#FFB020"
          formatValue={(v) => `+${v.toFixed(1)}o`}
          onChange={(filterEnvAmount) => onChangeParams({ filterEnvAmount })}
        />
        <VerticalFader
          label="F.DEC"
          value={params.filterDecay}
          min={0.04}
          max={1.8}
          step={0.02}
          defaultValue={0.35}
          height={86}
          accent="#FFB020"
          formatValue={(v) => `${v.toFixed(2)}s`}
          onChange={(filterDecay) => onChangeParams({ filterDecay })}
        />
      </div>
    </div>
  )
}
