import React from 'react'
import { Zap } from 'lucide-react'
import type {
  JunoChorusMode,
  LfoSyncDivision,
  LfoTarget,
  LfoWaveform,
  SynthParams,
} from '../../types/audio'
import { RotaryKnob } from '../RotaryKnob'

interface ModulationPanelProps {
  params: SynthParams
  onChangeParams: (patch: Partial<SynthParams>) => void
}

export const ModulationPanel: React.FC<ModulationPanelProps> = ({
  params,
  onChangeParams,
}) => {
  return (
    <div className="flex flex-col gap-2.5 rounded-xl bg-[#141312] p-3 ring-1 ring-white/5">
      <div className="flex items-center justify-between">
        <span className="text-[10px] font-extrabold tracking-widest text-[#3B82F6] uppercase">
          04 // CHORUS + LFO
        </span>
        <button
          type="button"
          onClick={() => onChangeParams({ arpEnabled: !params.arpEnabled })}
          className={`flex items-center gap-0.5 rounded px-1.5 py-0.5 text-[9px] font-extrabold transition ${
            params.arpEnabled
              ? 'bg-[#FFB020] text-[#141312]'
              : 'bg-[#23201E] text-[#9C9489] hover:text-white'
          }`}
        >
          <Zap className="h-2.5 w-2.5" /> ARP
        </button>
      </div>

      {/* Iconic Roland Juno-106 Chorus I / II / I+II Buttons */}
      <div className="flex items-center justify-between gap-1 rounded-lg bg-[#1C1A19] p-1.5">
        <span className="font-mono-tech text-[9px] font-bold text-[#93C5FD]">JUNO</span>
        <div className="flex gap-1">
          {(['off', 'I', 'II', 'I+II'] as JunoChorusMode[]).map((cm) => (
            <button
              key={cm}
              type="button"
              onClick={() => onChangeParams({ junoChorus: cm })}
              className={`font-mono-tech rounded px-2 py-0.5 text-[9px] font-extrabold uppercase transition ${
                params.junoChorus === cm
                  ? cm === 'off'
                    ? 'bg-white/20 text-white'
                    : 'bg-[#3B82F6] text-white shadow-[0_0_10px_rgba(59,130,246,0.7)]'
                  : 'bg-[#121110] text-[#69625A] hover:text-white'
              }`}
            >
              {cm}
            </button>
          ))}
        </div>
      </div>

      {/* LFO Target + Shape */}
      <div className="flex items-center justify-between gap-1">
        <div className="flex gap-0.5">
          {(['filter', 'pitch', 'amp'] as LfoTarget[]).map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => onChangeParams({ lfoTarget: t })}
              className={`font-mono-tech rounded px-1.5 py-0.5 text-[8px] font-bold uppercase ${
                params.lfoTarget === t
                  ? 'bg-[#20C4CB] text-[#11100F]'
                  : 'bg-[#23201E] text-[#9C9489]'
              }`}
            >
              {t === 'filter' ? 'VCF' : t === 'pitch' ? 'VIB' : 'AMP'}
            </button>
          ))}
        </div>
        <div className="flex gap-0.5">
          {(['sine', 'triangle', 'square', 'sawtooth'] as LfoWaveform[]).map((w) => (
            <button
              key={w}
              type="button"
              onClick={() => onChangeParams({ lfoWaveform: w })}
              className={`font-mono-tech rounded px-1 py-0.5 text-[8px] font-bold uppercase ${
                params.lfoWaveform === w
                  ? 'bg-[#FFB020] text-[#11100F]'
                  : 'bg-[#23201E] text-[#69625A]'
              }`}
            >
              {w.slice(0, 3)}
            </button>
          ))}
        </div>
      </div>

      {/* LFO BPM Sync Row */}
      <div className="flex items-center justify-between gap-1 rounded-lg bg-[#1C1A19] px-1.5 py-1">
        <button
          type="button"
          onClick={() => onChangeParams({ lfoSync: !params.lfoSync })}
          className={`font-mono-tech rounded px-1.5 py-0.5 text-[8px] font-extrabold transition ${
            params.lfoSync
              ? 'bg-[#2CEAA3] text-[#11100F]'
              : 'bg-[#121110] text-[#9C9489] hover:text-white'
          }`}
          title="Sync LFO rate to master BPM"
        >
          {params.lfoSync ? 'BPM SYNC' : 'FREE HZ'}
        </button>
        <div className="flex gap-0.5">
          {(['2n', '4n', '8n', '8n.', '16n'] as LfoSyncDivision[]).map((div) => (
            <button
              key={div}
              type="button"
              onClick={() => onChangeParams({ lfoSync: true, lfoDivision: div })}
              className={`font-mono-tech rounded px-1 py-0.5 text-[8px] font-bold transition ${
                params.lfoSync && (params.lfoDivision ?? '8n') === div
                  ? 'bg-[#2CEAA3] text-[#11100F]'
                  : 'bg-[#121110] text-[#69625A] hover:text-white'
              }`}
            >
              {div}
            </button>
          ))}
        </div>
      </div>

      <div className="mt-auto grid grid-cols-4 gap-1 pt-0.5">
        <RotaryKnob
          label="LFO HZ"
          value={params.lfoRate}
          min={0.1}
          max={16}
          step={0.1}
          defaultValue={1.5}
          size={40}
          accent="#20C4CB"
          formatValue={(v) => `${v.toFixed(1)}`}
          onChange={(lfoRate) => onChangeParams({ lfoRate })}
        />
        <RotaryKnob
          label="DEPTH"
          value={params.lfoDepth}
          min={0}
          max={1}
          step={0.02}
          defaultValue={0.16}
          size={40}
          accent="#20C4CB"
          formatValue={(v) => `${Math.round(v * 100)}%`}
          onChange={(lfoDepth) => onChangeParams({ lfoDepth })}
        />
        <RotaryKnob
          label="DELAY"
          value={params.delayMix}
          min={0}
          max={0.8}
          step={0.02}
          defaultValue={0.22}
          size={40}
          accent="#A855F7"
          formatValue={(v) => `${Math.round(v * 100)}%`}
          onChange={(delayMix) => onChangeParams({ delayMix })}
        />
        <RotaryKnob
          label="VERB"
          value={params.reverbMix}
          min={0}
          max={0.85}
          step={0.02}
          defaultValue={0.32}
          size={40}
          accent="#EC4899"
          formatValue={(v) => `${Math.round(v * 100)}%`}
          onChange={(reverbMix) => onChangeParams({ reverbMix })}
        />
      </div>
    </div>
  )
}
