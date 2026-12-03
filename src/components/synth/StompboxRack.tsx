import React from 'react'
import type { SynthParams } from '../../types/audio'

interface StompboxRackProps {
  params: SynthParams
  onChangeParams: (patch: Partial<SynthParams>) => void
}

export const StompboxRack: React.FC<StompboxRackProps> = ({ params, onChangeParams }) => {
  return (
    <div className="grid grid-cols-1 gap-2 rounded-xl bg-[#131211] p-2.5 ring-1 ring-white/5 sm:grid-cols-2 lg:grid-cols-4">
      {/* Stomp 1: Stereo Phaser */}
      <div className="flex items-center gap-2 rounded-lg bg-[#1A1817] px-2.5 py-1.5">
        <button
          type="button"
          onClick={() =>
            onChangeParams({ phaserMix: (params.phaserMix ?? 0) > 0.05 ? 0 : 0.55 })
          }
          className={`font-mono-tech shrink-0 rounded px-2 py-1 text-[9px] font-extrabold transition ${
            (params.phaserMix ?? 0) > 0.05
              ? 'bg-[#20C4CB] text-[#11100F] shadow-[0_0_10px_rgba(32,196,203,0.45)]'
              : 'bg-[#121110] text-[#9C9489] hover:text-white'
          }`}
        >
          PHASER
        </button>
        <input
          type="range"
          min={0}
          max={1}
          step={0.02}
          value={params.phaserMix ?? 0}
          onChange={(e) => onChangeParams({ phaserMix: parseFloat(e.target.value) })}
          className="tactile-range flex-1"
          aria-label="Phaser Mix"
        />
        <span className="font-mono-tech w-7 text-right text-[9px] font-bold text-[#20C4CB]">
          {Math.round((params.phaserMix ?? 0) * 100)}%
        </span>
      </div>

      {/* Stomp 2: Tape Lo-Fi Crush */}
      <div className="flex items-center gap-2 rounded-lg bg-[#1A1817] px-2.5 py-1.5">
        <button
          type="button"
          onClick={() =>
            onChangeParams({ lofiMix: (params.lofiMix ?? 0) > 0.05 ? 0 : 0.45 })
          }
          className={`font-mono-tech shrink-0 rounded px-2 py-1 text-[9px] font-extrabold transition ${
            (params.lofiMix ?? 0) > 0.05
              ? 'bg-[#FFB020] text-[#11100F] shadow-[0_0_10px_rgba(255,176,32,0.45)]'
              : 'bg-[#121110] text-[#9C9489] hover:text-white'
          }`}
        >
          LO-FI
        </button>
        <input
          type="range"
          min={0}
          max={1}
          step={0.02}
          value={params.lofiMix ?? 0}
          onChange={(e) => onChangeParams({ lofiMix: parseFloat(e.target.value) })}
          className="tactile-range flex-1"
          aria-label="Lo-Fi Mix"
        />
        <span className="font-mono-tech w-7 text-right text-[9px] font-bold text-[#FFB020]">
          {Math.round((params.lofiMix ?? 0) * 100)}%
        </span>
      </div>

      {/* Stomp 3: Tone Tilt EQ (Low / High) */}
      <div className="flex items-center gap-2 rounded-lg bg-[#1A1817] px-2.5 py-1.5">
        <span className="font-mono-tech shrink-0 text-[9px] font-extrabold text-[#FF4D2E]">
          EQ L/H
        </span>
        <input
          type="range"
          min={-12}
          max={12}
          step={0.5}
          value={params.eqLow ?? 0}
          onChange={(e) => onChangeParams({ eqLow: parseFloat(e.target.value) })}
          className="tactile-range flex-1"
          title={`Synth Low EQ: ${params.eqLow ?? 0} dB`}
          aria-label="Synth Low EQ"
        />
        <input
          type="range"
          min={-12}
          max={12}
          step={0.5}
          value={params.eqHigh ?? 0}
          onChange={(e) => onChangeParams({ eqHigh: parseFloat(e.target.value) })}
          className="tactile-range flex-1"
          title={`Synth High EQ: ${params.eqHigh ?? 0} dB`}
          aria-label="Synth High EQ"
        />
      </div>

      {/* Stomp 4: Ping-Pong Delay Sync Rate */}
      <div className="flex items-center justify-between gap-1 rounded-lg bg-[#1A1817] px-2.5 py-1.5">
        <span className="font-mono-tech text-[9px] font-extrabold text-[#A855F7]">
          DLY TIME
        </span>
        <div className="flex gap-1">
          {(['16n', '8n', '8n.', '4n'] as const).map((dt) => (
            <button
              key={dt}
              type="button"
              onClick={() => onChangeParams({ delayTime: dt })}
              className={`font-mono-tech rounded px-1.5 py-0.5 text-[9px] font-bold transition ${
                params.delayTime === dt
                  ? 'bg-[#A855F7] text-white'
                  : 'bg-[#121110] text-[#9C9489] hover:text-white'
              }`}
            >
              {dt}
            </button>
          ))}
        </div>
      </div>
    </div>
  )
}
