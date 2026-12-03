import React from 'react'
import { ListMusic, Play, Sparkles, Square, Terminal } from 'lucide-react'
import { STRUDEL_PRESETS } from '../../audio/strudelMini'

interface StrudelDeckProps {
  strudelCode: string
  onChangeStrudelCode: (code: string) => void
  strudelCodeB: string
  onChangeStrudelCodeB: (code: string) => void
  strudelEnabledA: boolean
  onToggleStrudelLaneA: () => void
  strudelEnabledB: boolean
  onToggleStrudelLaneB: () => void
  isStrudelRunning: boolean
  strudelStep: number
  onToggleStrudelRun: () => void
  captureTargetPadId: string
  isRecordingSynthToPad: boolean
  onBounceStrudelToPad: () => void
  onExportStrudelToSeq: () => void
}

export const StrudelDeck: React.FC<StrudelDeckProps> = ({
  strudelCode,
  onChangeStrudelCode,
  strudelCodeB,
  onChangeStrudelCodeB,
  strudelEnabledA,
  onToggleStrudelLaneA,
  strudelEnabledB,
  onToggleStrudelLaneB,
  isStrudelRunning,
  strudelStep,
  onToggleStrudelRun,
  captureTargetPadId,
  isRecordingSynthToPad,
  onBounceStrudelToPad,
  onExportStrudelToSeq,
}) => {
  return (
    <div className="hardware-panel flex flex-col gap-2.5 rounded-2xl p-3.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Terminal className="h-4 w-4 text-[#2CEAA3]" />
          <span className="text-xs font-extrabold tracking-wider text-[#F5F0E8] uppercase">
            STRUDEL LIVE PATTERN ENGINE
          </span>
          <span className="font-mono-tech hidden rounded bg-[#2CEAA3]/15 px-2 py-0.5 text-[10px] text-[#2CEAA3] sm:inline">
            MINI-NOTATION: [c3,eb3,g3] • c2(5,16) • &lt;a b&gt; • ~
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {STRUDEL_PRESETS.map((sp) => (
            <button
              key={sp.name}
              type="button"
              onClick={() => onChangeStrudelCode(sp.code)}
              className="font-mono-tech rounded-md border border-white/10 bg-[#1B1918] px-2 py-1 text-[10px] font-bold text-[#9C9489] transition hover:border-[#2CEAA3]/50 hover:text-[#2CEAA3]"
            >
              {sp.name}
            </button>
          ))}
        </div>
      </div>

      <div className="flex flex-col gap-2">
        {/* Lane A */}
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onToggleStrudelRun}
            className={`flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-extrabold tracking-wider transition ${
              isStrudelRunning
                ? 'bg-[#FF4D2E] text-white shadow-[0_0_16px_rgba(255,77,46,0.5)]'
                : 'bg-[#2CEAA3] text-[#11100F] hover:bg-[#49f3b4]'
            }`}
          >
            {isStrudelRunning ? (
              <>
                <Square className="h-3.5 w-3.5 fill-current" /> STOP
              </>
            ) : (
              <>
                <Play className="h-3.5 w-3.5 fill-current" /> RUN CODE
              </>
            )}
          </button>

          <button
            type="button"
            onClick={onToggleStrudelLaneA}
            className={`font-mono-tech rounded-lg px-2 py-1.5 text-[10px] font-extrabold transition ${
              strudelEnabledA
                ? 'bg-[#2CEAA3]/20 text-[#2CEAA3] ring-1 ring-[#2CEAA3]/40'
                : 'bg-[#23201E] text-[#69625A]'
            }`}
            title="Enable / Mute Strudel Lane A"
          >
            A: {strudelEnabledA ? 'ON' : 'MUTE'}
          </button>

          <div className="oled-screen flex min-w-[200px] flex-1 items-center gap-2 rounded-xl px-3 py-1.5">
            <span className="font-mono-tech text-xs font-bold text-[#2CEAA3]">note(</span>
            <input
              type="text"
              value={strudelCode}
              onChange={(e) => onChangeStrudelCode(e.target.value)}
              spellCheck={false}
              placeholder="c2 [c2 c3] ~ eb2 f2 ~ [g2 f2] <bb1 g1>"
              aria-label="Strudel Lane A Pattern"
              className="font-mono-tech w-full bg-transparent text-xs font-semibold text-[#F5F0E8] outline-none placeholder:text-white/25"
            />
            <span className="font-mono-tech text-xs font-bold text-[#2CEAA3]">)</span>
          </div>

          <button
            type="button"
            onClick={onExportStrudelToSeq}
            className="flex items-center gap-1 rounded-xl bg-[#2B2825] px-3 py-2 text-xs font-bold text-[#2CEAA3] transition hover:bg-[#3A3531]"
            title="Send Strudel lanes directly into the SEQUENCE tab Synth Piano Roll"
          >
            <ListMusic className="h-3.5 w-3.5" /> → SEQ
          </button>

          <button
            type="button"
            disabled={isRecordingSynthToPad}
            onClick={onBounceStrudelToPad}
            className="flex items-center gap-1 rounded-xl bg-[#2B2825] px-3 py-2 text-xs font-bold text-[#FFB020] transition hover:bg-[#3A3531] disabled:opacity-40"
            title={`Record 1 bar of this Strudel pattern straight into pad ${captureTargetPadId}`}
          >
            <Sparkles className="h-3.5 w-3.5" /> BOUNCE → {captureTargetPadId}
          </button>
        </div>

        {/* Lane B (Layered Chords / Counter-Melody) */}
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onToggleStrudelLaneB}
            className={`font-mono-tech rounded-lg px-2.5 py-1.5 text-[10px] font-extrabold transition ${
              strudelEnabledB
                ? 'bg-[#FFB020] text-[#11100F] shadow'
                : 'bg-[#23201E] text-[#9C9489] hover:text-white'
            }`}
            title="Enable / Mute Strudel Lane B (layered chords or counter-melody)"
          >
            LANE B: {strudelEnabledB ? 'ON' : 'OFF'}
          </button>

          <div className="oled-screen flex min-w-[200px] flex-1 items-center gap-2 rounded-xl px-3 py-1.5">
            <span className="font-mono-tech text-xs font-bold text-[#FFB020]">layer(</span>
            <input
              type="text"
              value={strudelCodeB}
              onChange={(e) => onChangeStrudelCodeB(e.target.value)}
              spellCheck={false}
              placeholder="[c3,eb3,g3,bb3] ~ ~ [ab2,c3,eb3] ~ [f2,ab2,c3] ~ [g2,b2,d3]"
              aria-label="Strudel Lane B Pattern"
              className="font-mono-tech w-full bg-transparent text-xs font-semibold text-[#F5F0E8] outline-none placeholder:text-white/25"
            />
            <span className="font-mono-tech text-xs font-bold text-[#FFB020]">)</span>
          </div>
        </div>
      </div>

      {/* Live 16-Step Strudel Beat Bar */}
      <div className="grid grid-cols-16 gap-1">
        {Array.from({ length: 16 }).map((_, s) => {
          const active = isStrudelRunning && strudelStep === s
          return (
            <div
              key={s}
              className={`h-1.5 rounded-full transition-colors ${
                active
                  ? 'bg-[#2CEAA3] shadow-[0_0_8px_#2CEAA3]'
                  : s % 4 === 0
                    ? 'bg-white/15'
                    : 'bg-white/5'
              }`}
            />
          )
        })}
      </div>
    </div>
  )
}
