import React, { useState } from 'react'
import { Download, FileArchive, RotateCcw, Sliders, Volume2 } from 'lucide-react'
import {
  BANKS,
  type BankId,
  type MixerChannelId,
  type MixerChannelState,
  type MixerState,
  type PadData,
} from '../types/audio'
import type { ExportScope } from '../audio/stemExporter'
import { RotaryKnob } from './RotaryKnob'
import { VerticalFader } from './VerticalFader'
import { OledVisualizer } from './OledVisualizer'

interface MixerViewProps {
  mixer: MixerState
  onUpdateChannel: (id: MixerChannelId, patch: Partial<MixerChannelState>) => void
  onResetMixer: () => void
  masterVol: number
  onChangeMasterVol: (db: number) => void
  activeBank: BankId
  onChangeBank: (bank: BankId) => void
  pads: PadData[]
  onUpdatePad: (padId: string, patch: Partial<PadData>) => void
  onAuditionPad: (pad: PadData) => void
  activePatternIndex?: number
  songChainLength?: number
  isExportingWav?: boolean
  exportStatus?: string | null
  onExportMasterWav?: (scope: ExportScope) => void
  onExportStemsZip?: (scope: ExportScope) => void
}

const CHANNEL_META: { id: MixerChannelId; label: string; sub: string; color: string }[] = [
  { id: 'A', label: 'BANK A', sub: 'EP-40 / DRUMS', color: '#FF4D2E' },
  { id: 'B', label: 'BANK B', sub: 'AEONER OP-1', color: '#FFB020' },
  { id: 'C', label: 'BANK C', sub: 'SNAPSPACK', color: '#2CEAA3' },
  { id: 'D', label: 'BANK D', sub: 'DUB FX / CHOP', color: '#A855F7' },
  { id: 'synth', label: 'SYNTH', sub: 'TONE.JS ENGINE', color: '#3B82F6' },
]

export const MixerView: React.FC<MixerViewProps> = ({
  mixer,
  onUpdateChannel,
  onResetMixer,
  masterVol,
  onChangeMasterVol,
  activeBank,
  onChangeBank,
  pads,
  onUpdatePad,
  onAuditionPad,
  activePatternIndex = 0,
  songChainLength = 0,
  isExportingWav = false,
  exportStatus = null,
  onExportMasterWav,
  onExportStemsZip,
}) => {
  const [exportScope, setExportScope] = useState<ExportScope>('pattern')
  const bankPads = pads.filter((p) => p.bank === activeBank && p.hasSample)

  return (
    <div className="flex flex-col gap-4">
      {/* Top Bus Mixer Console */}
      <div className="hardware-panel flex flex-col gap-3 rounded-2xl p-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#A855F7]/20 text-[#A855F7]">
              <Sliders className="h-4 w-4" />
            </div>
            <div>
              <h2 className="text-sm font-extrabold tracking-wide text-[#F5F0E8] uppercase">
                BUS MIXER &amp; AUX FX SENDS
              </h2>
              <p className="text-[11px] text-[#9C9489]">
                3-Band EQ, stereo pan, solo/mute, and shared studio Reverb &amp; Ping-Pong Delay sends per bus.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {(onExportMasterWav || onExportStemsZip) && (
              <div className="flex flex-wrap items-center gap-1.5 rounded-xl border border-[#2CEAA3]/25 bg-[#2CEAA3]/10 px-2.5 py-1">
                <select
                  aria-label="Mixer Export Scope"
                  value={exportScope}
                  disabled={isExportingWav}
                  onChange={(e) => setExportScope(e.target.value as ExportScope)}
                  className="font-mono-tech rounded bg-[#141312] px-1.5 py-0.5 text-[10px] font-bold text-[#F5F0E8] outline-none disabled:opacity-50"
                >
                  <option value="pattern">PATTERN P{activePatternIndex + 1}</option>
                  <option value="song" disabled={songChainLength === 0}>
                    SONG ({songChainLength})
                  </option>
                </select>
                {onExportMasterWav && (
                  <button
                    type="button"
                    disabled={isExportingWav}
                    onClick={() => onExportMasterWav(exportScope)}
                    className={`flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-extrabold transition disabled:opacity-60 ${
                      isExportingWav
                        ? 'rec-pulse bg-[#FF4D2E] text-white'
                        : 'bg-[#2CEAA3] text-[#11100F] hover:bg-[#49f3b4]'
                    }`}
                    title="Render Master stereo WAV with current mute/solo/level/pan routing"
                  >
                    <Download className="h-3.5 w-3.5" />
                    MASTER .WAV
                  </button>
                )}
                {onExportStemsZip && (
                  <button
                    type="button"
                    disabled={isExportingWav}
                    onClick={() => onExportStemsZip(exportScope)}
                    className="flex items-center gap-1 rounded-lg bg-[#FFB020] px-2.5 py-1 text-[11px] font-extrabold text-[#11100F] transition hover:bg-[#ffc34d] disabled:opacity-60"
                    title="Render isolated Bank A–D, Synth, and Master WAV stems into a .zip archive"
                  >
                    <FileArchive className="h-3.5 w-3.5" />
                    STEMS .ZIP
                  </button>
                )}
                {exportStatus && (
                  <span
                    role="status"
                    aria-live="polite"
                    className="font-mono-tech rounded bg-[#141312]/90 px-2 py-0.5 text-[10px] font-bold text-[#2CEAA3]"
                  >
                    {exportStatus}
                  </span>
                )}
              </div>
            )}

            <button
              type="button"
              onClick={onResetMixer}
              className="flex items-center gap-1 rounded-lg bg-[#2B2825] px-3 py-1.5 text-xs font-bold text-[#F5F0E8] hover:bg-[#3A3531]"
            >
              <RotateCcw className="h-3.5 w-3.5 text-[#FFB020]" /> RESET MIX
            </button>
          </div>
        </div>

        {/* 5 Bus Strips + Master Strip */}
        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-6">
          {CHANNEL_META.map((meta) => {
            const ch = mixer[meta.id]
            return (
              <div
                key={meta.id}
                className="flex flex-col items-center gap-2.5 rounded-2xl bg-[#141312] p-3 ring-1 ring-white/5"
              >
                <div className="w-full border-b border-white/5 pb-1.5 text-center">
                  <div className="text-xs font-extrabold tracking-wider" style={{ color: meta.color }}>
                    {meta.label}
                  </div>
                  <div className="font-mono-tech text-[9px] text-[#69625A]">{meta.sub}</div>
                </div>

                {/* 3-Band EQ */}
                <div className="grid w-full grid-cols-3 gap-1">
                  <RotaryKnob
                    label="LOW"
                    value={ch.eqLow}
                    min={-12}
                    max={12}
                    step={0.5}
                    defaultValue={0}
                    size={36}
                    bipolar
                    accent="#FF4D2E"
                    formatValue={(v) => `${v > 0 ? '+' : ''}${Math.round(v)}`}
                    onChange={(eqLow) => onUpdateChannel(meta.id, { eqLow })}
                  />
                  <RotaryKnob
                    label="MID"
                    value={ch.eqMid}
                    min={-12}
                    max={12}
                    step={0.5}
                    defaultValue={0}
                    size={36}
                    bipolar
                    accent="#FFB020"
                    formatValue={(v) => `${v > 0 ? '+' : ''}${Math.round(v)}`}
                    onChange={(eqMid) => onUpdateChannel(meta.id, { eqMid })}
                  />
                  <RotaryKnob
                    label="HI"
                    value={ch.eqHigh}
                    min={-12}
                    max={12}
                    step={0.5}
                    defaultValue={0}
                    size={36}
                    bipolar
                    accent="#2CEAA3"
                    formatValue={(v) => `${v > 0 ? '+' : ''}${Math.round(v)}`}
                    onChange={(eqHigh) => onUpdateChannel(meta.id, { eqHigh })}
                  />
                </div>

                {/* Aux Sends + Pan */}
                <div className="grid w-full grid-cols-3 gap-1 rounded-xl bg-[#1A1817] py-1.5">
                  <RotaryKnob
                    label="VERB"
                    value={ch.reverbSend}
                    min={0}
                    max={1}
                    step={0.02}
                    defaultValue={0}
                    size={36}
                    accent="#A855F7"
                    formatValue={(v) => `${Math.round(v * 100)}`}
                    onChange={(reverbSend) => onUpdateChannel(meta.id, { reverbSend })}
                  />
                  <RotaryKnob
                    label="DLY"
                    value={ch.delaySend}
                    min={0}
                    max={1}
                    step={0.02}
                    defaultValue={0}
                    size={36}
                    accent="#3B82F6"
                    formatValue={(v) => `${Math.round(v * 100)}`}
                    onChange={(delaySend) => onUpdateChannel(meta.id, { delaySend })}
                  />
                  <RotaryKnob
                    label="PAN"
                    value={ch.pan}
                    min={-1}
                    max={1}
                    step={0.05}
                    defaultValue={0}
                    size={36}
                    bipolar
                    accent="#F5F0E8"
                    formatValue={(v) =>
                      Math.abs(v) < 0.05 ? 'C' : v < 0 ? `L${Math.round(-v * 10)}` : `R${Math.round(v * 10)}`
                    }
                    onChange={(pan) => onUpdateChannel(meta.id, { pan })}
                  />
                </div>

                {/* Bus Volume Fader */}
                <VerticalFader
                  label="LEVEL"
                  value={ch.volume}
                  min={-30}
                  max={6}
                  step={0.5}
                  defaultValue={0}
                  height={110}
                  accent={meta.color}
                  formatValue={(v) => `${v > 0 ? '+' : ''}${v.toFixed(1)}dB`}
                  onChange={(volume) => onUpdateChannel(meta.id, { volume })}
                />

                {/* MUTE / SOLO */}
                <div className="grid w-full grid-cols-2 gap-1.5">
                  <button
                    type="button"
                    onClick={() => onUpdateChannel(meta.id, { mute: !ch.mute })}
                    className={`font-mono-tech rounded-lg py-1 text-[10px] font-extrabold transition ${
                      ch.mute
                        ? 'bg-[#FF4D2E] text-white shadow'
                        : 'bg-[#23201E] text-[#9C9489] hover:text-white'
                    }`}
                  >
                    MUTE
                  </button>
                  <button
                    type="button"
                    onClick={() => onUpdateChannel(meta.id, { solo: !ch.solo })}
                    className={`font-mono-tech rounded-lg py-1 text-[10px] font-extrabold transition ${
                      ch.solo
                        ? 'bg-[#FFB020] text-[#11100F] shadow'
                        : 'bg-[#23201E] text-[#9C9489] hover:text-white'
                    }`}
                  >
                    SOLO
                  </button>
                </div>
              </div>
            )
          })}

          {/* MASTER BUS STRIP */}
          <div className="flex flex-col items-center justify-between gap-3 rounded-2xl border border-[#2CEAA3]/25 bg-[#121413] p-3">
            <div className="w-full border-b border-white/10 pb-1.5 text-center">
              <div className="text-xs font-extrabold tracking-wider text-[#2CEAA3]">MASTER</div>
              <div className="font-mono-tech text-[9px] text-[#9C9489]">LIMITER -1dB</div>
            </div>

            <div className="w-full">
              <OledVisualizer height={74} accent="#2CEAA3" defaultMode="fft" />
            </div>

            <VerticalFader
              label="MASTER"
              value={masterVol}
              min={-24}
              max={4}
              step={0.5}
              defaultValue={0}
              height={130}
              accent="#2CEAA3"
              formatValue={(v) => `${v > 0 ? '+' : ''}${v.toFixed(1)}dB`}
              onChange={onChangeMasterVol}
            />

            <div className="font-mono-tech w-full rounded-lg bg-[#1A1D1B] py-1.5 text-center text-[10px] font-bold text-[#2CEAA3]">
              STEREO OUT
            </div>
          </div>
        </div>
      </div>

      {/* Bottom Per-Pad Quick Mix Matrix */}
      <div className="hardware-panel flex flex-col gap-3 rounded-2xl p-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-xs font-extrabold tracking-wider text-[#F5F0E8] uppercase">
            PER-PAD LEVEL &amp; TONE TRIM
          </span>
          <div className="flex items-center gap-1 rounded-lg bg-[#141312] p-0.5">
            {BANKS.map((b) => (
              <button
                key={b}
                type="button"
                onClick={() => onChangeBank(b)}
                className={`font-mono-tech rounded px-2.5 py-0.5 text-[10px] font-bold ${
                  activeBank === b ? 'bg-[#FF4D2E] text-white' : 'text-[#9C9489] hover:text-white'
                }`}
              >
                BANK {b}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-8">
          {bankPads.map((pad) => (
            <div
              key={pad.id}
              className="flex flex-col gap-1.5 rounded-xl bg-[#141312] p-2 ring-1 ring-white/5"
            >
              <button
                type="button"
                onClick={() => onAuditionPad(pad)}
                className="flex items-center justify-between gap-1 text-left"
                title={`Audition ${pad.name}`}
              >
                <span className="truncate text-[10px] font-extrabold text-[#F5F0E8]">
                  {pad.name}
                </span>
                <Volume2 className="h-3 w-3 shrink-0" style={{ color: pad.color }} />
              </button>

              <div className="flex items-center gap-1.5">
                <span className="font-mono-tech w-6 text-[8px] text-[#9C9489]">VOL</span>
                <input
                  type="range"
                  min={-24}
                  max={6}
                  step={0.5}
                  value={pad.volume}
                  onChange={(e) => onUpdatePad(pad.id, { volume: parseFloat(e.target.value) })}
                  className="tactile-range flex-1"
                />
              </div>

              <div className="flex items-center gap-1.5">
                <span className="font-mono-tech w-6 text-[8px] text-[#9C9489]">PAN</span>
                <input
                  type="range"
                  min={-1}
                  max={1}
                  step={0.05}
                  value={pad.pan}
                  onChange={(e) => onUpdatePad(pad.id, { pan: parseFloat(e.target.value) })}
                  className="tactile-range flex-1"
                />
              </div>

              <div className="flex items-center gap-1.5">
                <span className="font-mono-tech w-6 text-[8px] text-[#9C9489]">TON</span>
                <input
                  type="range"
                  min={-1}
                  max={1}
                  step={0.04}
                  value={pad.tone}
                  onChange={(e) => onUpdatePad(pad.id, { tone: parseFloat(e.target.value) })}
                  className="tactile-range flex-1"
                />
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}
