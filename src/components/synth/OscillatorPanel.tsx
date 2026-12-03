import React from 'react'
import type { PadData, SynthOscType, SynthParams } from '../../types/audio'
import { VerticalFader } from '../VerticalFader'

const SAMPLE_ROOT_OPTIONS = ['C2', 'F2', 'A2', 'C3', 'D3', 'F3', 'G3', 'A3', 'C4']

const OSCS: { id: SynthOscType; label: string }[] = [
  { id: 'sawtooth', label: 'SAW' },
  { id: 'fatsawtooth', label: 'FAT SAW' },
  { id: 'square', label: 'SQR' },
  { id: 'fatsquare', label: 'FAT SQR' },
  { id: 'triangle', label: 'TRI' },
  { id: 'sine', label: 'SIN' },
]

interface OscillatorPanelProps {
  params: SynthParams
  loadedPadsOrdered: PadData[]
  activeSamplePad: PadData | null
  onChangeParams: (patch: Partial<SynthParams>) => void
}

export const OscillatorPanel: React.FC<OscillatorPanelProps> = ({
  params,
  loadedPadsOrdered,
  activeSamplePad,
  onChangeParams,
}) => {
  return (
    <div className="flex flex-col gap-2 rounded-xl bg-[#141312] p-3 ring-1 ring-white/5">
      <div className="flex items-center justify-between">
        <span
          className="text-[10px] font-extrabold tracking-widest uppercase"
          style={{ color: params.engine === 'sampler' ? '#2CEAA3' : '#FFB020' }}
        >
          {params.engine === 'sampler' ? '01 // SAMPLE-SYNTH' : '01 // DCO + SUB'}
        </span>
        <span className="font-mono-tech text-[9px] text-[#69625A]">
          {params.engine === 'sampler' ? 'OP-1 HYBRID' : '106 MIX'}
        </span>
      </div>

      {params.engine === 'sampler' ? (
        <>
          <select
            value={params.samplePadId ?? 'B0'}
            onChange={(e) => onChangeParams({ samplePadId: e.target.value })}
            className="font-mono-tech w-full rounded-lg border border-[#2CEAA3]/30 bg-[#0E0D0C] px-2 py-1 text-[10px] font-bold text-[#2CEAA3] outline-none focus:border-[#2CEAA3]"
            title="Choose any pad sample to play polyphonically through the synth"
          >
            {loadedPadsOrdered.map((pad) => (
              <option key={pad.id} value={pad.id} className="bg-[#1B1918] text-[#F5F0E8]">
                [{pad.id}] {pad.name}
              </option>
            ))}
          </select>

          <div className="oled-screen relative h-9 w-full overflow-hidden rounded-lg px-1">
            {activeSamplePad && activeSamplePad.peaks.length > 0 && (
              <svg viewBox="0 0 96 28" preserveAspectRatio="none" className="h-full w-full">
                {(params.sampleReverse
                  ? [...activeSamplePad.peaks].reverse()
                  : activeSamplePad.peaks
                )
                  .filter((_, idx) => idx % 2 === 0)
                  .slice(0, 48)
                  .map((pk, idx) => {
                    const h = Math.max(2, pk * 24)
                    const posRatio = idx / 48
                    const activeRegion = posRatio >= (params.sampleStart ?? 0)
                    return (
                      <rect
                        key={idx}
                        x={idx * 2}
                        y={(28 - h) / 2}
                        width={1.3}
                        height={h}
                        rx={0.5}
                        fill={activeRegion ? '#2CEAA3' : 'rgba(255,255,255,0.18)'}
                      />
                    )
                  })}
              </svg>
            )}
            <div
              className="pointer-events-none absolute inset-y-0 w-0.5 bg-[#FFB020] shadow-[0_0_6px_#FFB020]"
              style={{ left: `${(params.sampleStart ?? 0) * 100}%` }}
            />
          </div>

          <div className="flex items-center justify-between gap-1">
            <div className="flex gap-1">
              <button
                type="button"
                onClick={() => onChangeParams({ sampleLoop: !params.sampleLoop })}
                className={`font-mono-tech rounded px-1.5 py-0.5 text-[9px] font-bold transition ${
                  params.sampleLoop
                    ? 'bg-[#2CEAA3] text-[#11100F]'
                    : 'bg-[#23201E] text-[#9C9489] hover:text-white'
                }`}
              >
                LOOP
              </button>
              <button
                type="button"
                onClick={() => onChangeParams({ sampleReverse: !params.sampleReverse })}
                className={`font-mono-tech rounded px-1.5 py-0.5 text-[9px] font-bold transition ${
                  params.sampleReverse
                    ? 'bg-[#FF4D2E] text-white'
                    : 'bg-[#23201E] text-[#9C9489] hover:text-white'
                }`}
              >
                REV
              </button>
            </div>
            <div className="flex items-center gap-1 rounded bg-[#1D1B1A] px-1.5 py-0.5">
              <span className="font-mono-tech text-[8px] text-[#9C9489]">ROOT</span>
              <select
                value={params.sampleRootNote ?? 'C3'}
                onChange={(e) => onChangeParams({ sampleRootNote: e.target.value })}
                className="font-mono-tech bg-transparent text-[9px] font-bold text-[#FFB020] outline-none"
              >
                {SAMPLE_ROOT_OPTIONS.map((rn) => (
                  <option key={rn} value={rn} className="bg-[#1B1918]">
                    {rn}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="mt-auto flex items-end justify-around pt-0.5">
            <VerticalFader
              label="START"
              value={params.sampleStart ?? 0}
              min={0}
              max={0.75}
              step={0.01}
              defaultValue={0}
              height={82}
              accent="#2CEAA3"
              formatValue={(v) => `${Math.round(v * 100)}%`}
              onChange={(sampleStart) => onChangeParams({ sampleStart })}
            />
            <VerticalFader
              label="SUB"
              value={params.subLevel}
              min={0}
              max={1}
              step={0.02}
              defaultValue={0.15}
              height={82}
              accent="#FF4D2E"
              formatValue={(v) => `${Math.round(v * 100)}%`}
              onChange={(subLevel) => onChangeParams({ subLevel })}
            />
            <VerticalFader
              label="NOISE"
              value={params.noiseLevel}
              min={0}
              max={0.5}
              step={0.01}
              defaultValue={0}
              height={82}
              accent="#F5F0E8"
              formatValue={(v) => `${Math.round(v * 200)}%`}
              onChange={(noiseLevel) => onChangeParams({ noiseLevel })}
            />
            <VerticalFader
              label="TUNE"
              value={params.detune}
              min={-100}
              max={100}
              step={1}
              defaultValue={0}
              height={82}
              accent="#FFB020"
              formatValue={(v) => `${Math.round(v)}c`}
              onChange={(detune) => onChangeParams({ detune })}
            />
          </div>
        </>
      ) : (
        <>
          <div className="grid grid-cols-3 gap-1">
            {OSCS.map((osc) => (
              <button
                key={osc.id}
                type="button"
                onClick={() => onChangeParams({ oscType: osc.id })}
                className={`font-mono-tech rounded py-1 text-[9px] font-bold transition ${
                  params.oscType === osc.id
                    ? 'bg-[#FFB020] text-[#141312]'
                    : 'bg-[#23201E] text-[#9C9489] hover:text-white'
                }`}
              >
                {osc.label}
              </button>
            ))}
          </div>

          <div className="flex items-center justify-between rounded-lg bg-[#1C1A19] px-1.5 py-1">
            <span className="font-mono-tech text-[8px] font-bold text-[#9C9489]">OSC2 INT</span>
            <div className="flex gap-0.5">
              {([-12, 0, 7, 12] as const).map((semi) => (
                <button
                  key={semi}
                  type="button"
                  onClick={() =>
                    onChangeParams({
                      osc2Semi: semi,
                      osc2Level: (params.osc2Level ?? 0) < 0.05 ? 0.45 : params.osc2Level,
                    })
                  }
                  className={`font-mono-tech rounded px-1.5 py-0.5 text-[8px] font-bold transition ${
                    (params.osc2Semi ?? 7) === semi && (params.osc2Level ?? 0) > 0.02
                      ? 'bg-[#20C4CB] text-[#11100F]'
                      : 'bg-[#121110] text-[#9C9489] hover:text-white'
                  }`}
                >
                  {semi > 0 ? `+${semi}` : semi}
                </button>
              ))}
            </div>
          </div>

          <div className="mt-auto flex items-end justify-around pt-0.5">
            <VerticalFader
              label="OSC2"
              value={params.osc2Level ?? 0}
              min={0}
              max={1}
              step={0.02}
              defaultValue={0}
              height={86}
              accent="#20C4CB"
              formatValue={(v) => `${Math.round(v * 100)}%`}
              onChange={(osc2Level) => onChangeParams({ osc2Level })}
            />
            <VerticalFader
              label="SUB"
              value={params.subLevel}
              min={0}
              max={1}
              step={0.02}
              defaultValue={0.3}
              height={86}
              accent="#FF4D2E"
              formatValue={(v) => `${Math.round(v * 100)}%`}
              onChange={(subLevel) => onChangeParams({ subLevel })}
            />
            <VerticalFader
              label="NOISE"
              value={params.noiseLevel}
              min={0}
              max={0.5}
              step={0.01}
              defaultValue={0}
              height={86}
              accent="#F5F0E8"
              formatValue={(v) => `${Math.round(v * 200)}%`}
              onChange={(noiseLevel) => onChangeParams({ noiseLevel })}
            />
            <VerticalFader
              label={params.engine === 'mono' ? 'GLIDE' : 'DETUNE'}
              value={params.engine === 'mono' ? params.glide : params.detune}
              min={params.engine === 'mono' ? 0 : -50}
              max={params.engine === 'mono' ? 0.25 : 50}
              step={params.engine === 'mono' ? 0.005 : 1}
              defaultValue={params.engine === 'mono' ? 0.05 : 10}
              height={86}
              accent="#FFB020"
              formatValue={(v) =>
                params.engine === 'mono' ? `${Math.round(v * 1000)}m` : `${Math.round(v)}c`
              }
              onChange={(val) =>
                params.engine === 'mono'
                  ? onChangeParams({ glide: val })
                  : onChangeParams({ detune: val })
              }
            />
          </div>
        </>
      )}
    </div>
  )
}
