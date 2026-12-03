import React, { useMemo, useRef, useState } from 'react'
import { ChevronLeft, ChevronRight, Lock, Unlock } from 'lucide-react'
import {
  NOTES_ORDER,
  SCALE_INTERVALS,
  type NoteName,
  type ScaleName,
  type SynthParams,
} from '../../types/audio'

const KEYBOARD_SHORTHAND = ['A', 'W', 'S', 'E', 'D', 'F', 'T', 'G', 'Y', 'H', 'U', 'J', 'K']

interface KeyboardDeckProps {
  params: SynthParams
  activeNotes: Set<string>
  onChangeParams: (patch: Partial<SynthParams>) => void
  onNoteOn: (note: string) => void
  onNoteOff: (note: string) => void
  onReleaseAllNotes: () => void
  onPitchBend: (semitones: number) => void
  onModWheel: (amount: number) => void
}

export const KeyboardDeck: React.FC<KeyboardDeckProps> = ({
  params,
  activeNotes,
  onChangeParams,
  onNoteOn,
  onNoteOff,
  onReleaseAllNotes,
  onPitchBend,
  onModWheel,
}) => {
  const [pointerDown, setPointerDown] = useState(false)
  const [holdLatch, setHoldLatch] = useState(false)
  const [pitchWheelVal, setPitchWheelVal] = useState(0)
  const [modWheelVal, setModWheelVal] = useState(0)

  const pitchRef = useRef<HTMLDivElement | null>(null)
  const modRef = useRef<HTMLDivElement | null>(null)

  const keys = useMemo(() => {
    const result: {
      note: string
      name: NoteName
      isBlack: boolean
      inScale: boolean
      keyHint?: string
    }[] = []
    const rootIdx = NOTES_ORDER.indexOf(params.rootNote)
    const intervals = SCALE_INTERVALS[params.scaleLock]

    for (let octOffset = 0; octOffset < 2; octOffset++) {
      const oct = params.octave + octOffset
      NOTES_ORDER.forEach((name, i) => {
        const semi = octOffset * 12 + i
        const rel = (i - rootIdx + 12) % 12
        const inScale = intervals.includes(rel)
        const isBlack = name.includes('#')
        result.push({
          note: `${name}${oct}`,
          name,
          isBlack,
          inScale,
          keyHint: semi < KEYBOARD_SHORTHAND.length ? KEYBOARD_SHORTHAND[semi] : undefined,
        })
      })
    }
    return result
  }, [params.octave, params.rootNote, params.scaleLock])

  const chords = useMemo(() => {
    const rootIdx = NOTES_ORDER.indexOf(params.rootNote)
    const oct = params.octave
    const noteAt = (semitones: number) => {
      const total = rootIdx + semitones
      const n = NOTES_ORDER[((total % 12) + 12) % 12]
      const o = oct + Math.floor(total / 12)
      return `${n}${o}`
    }
    return [
      { label: `${params.rootNote}m9`, notes: [noteAt(0), noteAt(3), noteAt(7), noteAt(10), noteAt(14)] },
      { label: 'III maj7', notes: [noteAt(3), noteAt(7), noteAt(10), noteAt(14)] },
      { label: 'iv min7', notes: [noteAt(5), noteAt(8), noteAt(12), noteAt(15)] },
      { label: 'v min7', notes: [noteAt(7), noteAt(10), noteAt(14), noteAt(17)] },
      { label: 'VI maj7', notes: [noteAt(8), noteAt(12), noteAt(15), noteAt(19)] },
      { label: 'VII 9', notes: [noteAt(10), noteAt(14), noteAt(17), noteAt(20)] },
    ]
  }, [params.rootNote, params.octave])

  const whiteKeys = keys.filter((k) => !k.isBlack)

  const handleKeyDown = (note: string) => {
    if (holdLatch && activeNotes.has(note)) {
      onNoteOff(note)
      return
    }
    onNoteOn(note)
  }

  const handleKeyUp = (note: string) => {
    if (holdLatch) return
    onNoteOff(note)
  }

  return (
    <div className="hardware-panel flex flex-col gap-3 rounded-2xl p-3.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        {/* Chord Pads */}
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-[10px] font-bold tracking-wider text-[#9C9489] uppercase">
            CHORDS
          </span>
          {chords.map((ch) => (
            <button
              key={ch.label}
              type="button"
              onPointerDown={(e) => {
                e.preventDefault()
                if (holdLatch) onReleaseAllNotes()
                ch.notes.forEach((n) => onNoteOn(n))
              }}
              onPointerUp={() => {
                if (!holdLatch) ch.notes.forEach((n) => onNoteOff(n))
              }}
              onPointerLeave={() => {
                if (!holdLatch) ch.notes.forEach((n) => onNoteOff(n))
              }}
              className="font-mono-tech rounded-lg border border-white/10 bg-[#252220] px-2.5 py-1.5 text-[11px] font-bold text-[#F5F0E8] transition hover:border-[#FFB020]/60 hover:bg-[#322E2B] active:scale-95 active:bg-[#FFB020] active:text-[#141312]"
            >
              {ch.label}
            </button>
          ))}
        </div>

        {/* Hold / Scale Lock / Octave */}
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => {
              if (holdLatch) onReleaseAllNotes()
              setHoldLatch((h) => !h)
            }}
            className={`flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-extrabold transition ${
              holdLatch
                ? 'bg-[#FF4D2E] text-white shadow'
                : 'bg-[#23201E] text-[#9C9489] hover:text-white'
            }`}
            title="Latch notes/chords hands-free while sculpting filter & chorus"
          >
            {holdLatch ? <Lock className="h-3 w-3" /> : <Unlock className="h-3 w-3" />}
            HOLD
          </button>

          <div className="flex items-center gap-1 rounded-lg bg-[#141312] px-2 py-1">
            <span className="text-[10px] font-bold text-[#9C9489]">SCALE</span>
            <select
              aria-label="Scale Root Note"
              value={params.rootNote}
              onChange={(e) => onChangeParams({ rootNote: e.target.value as NoteName })}
              className="font-mono-tech bg-transparent text-xs font-bold text-[#2CEAA3] outline-none"
            >
              {NOTES_ORDER.map((n) => (
                <option key={n} value={n} className="bg-[#1B1918]">
                  {n}
                </option>
              ))}
            </select>
            <select
              aria-label="Scale Lock Mode"
              value={params.scaleLock}
              onChange={(e) => onChangeParams({ scaleLock: e.target.value as ScaleName })}
              className="font-mono-tech bg-transparent text-xs font-bold text-[#F5F0E8] uppercase outline-none"
            >
              {(['chromatic', 'minor', 'major', 'dorian', 'pentatonic', 'blues'] as ScaleName[]).map(
                (sc) => (
                  <option key={sc} value={sc} className="bg-[#1B1918]">
                    {sc}
                  </option>
                )
              )}
            </select>
          </div>

          <div className="flex items-center gap-1 rounded-lg bg-[#141312] px-1.5 py-1">
            <button
              type="button"
              onClick={() => onChangeParams({ octave: Math.max(1, params.octave - 1) })}
              className="rounded p-0.5 text-[#9C9489] hover:bg-white/10 hover:text-white"
              aria-label="Octave Down"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <span className="font-mono-tech px-1 text-xs font-bold text-[#FFB020]">
              OCT {params.octave}
            </span>
            <button
              type="button"
              onClick={() => onChangeParams({ octave: Math.min(5, params.octave + 1) })}
              className="rounded p-0.5 text-[#9C9489] hover:bg-white/10 hover:text-white"
              aria-label="Octave Up"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        </div>
      </div>

      {/* Wheels + 2-Octave Keyboard */}
      <div className="flex gap-2.5">
        {/* Pitch Bend & Mod Wheels */}
        <div className="hidden items-center gap-2 rounded-xl bg-[#0E0D0C] px-2.5 py-2 sm:flex">
          {/* Pitch Bend Wheel (spring return) */}
          <div className="flex flex-col items-center gap-1">
            <div
              ref={pitchRef}
              onPointerDown={(e) => {
                e.preventDefault()
                e.currentTarget.setPointerCapture(e.pointerId)
                const rect = e.currentTarget.getBoundingClientRect()
                const norm = 1 - (e.clientY - rect.top) / rect.height
                const semi = (Math.max(0, Math.min(1, norm)) - 0.5) * 4
                setPitchWheelVal(semi)
                onPitchBend(semi)
              }}
              onPointerMove={(e) => {
                if (e.buttons === 0) return
                const rect = e.currentTarget.getBoundingClientRect()
                const norm = 1 - (e.clientY - rect.top) / rect.height
                const semi = (Math.max(0, Math.min(1, norm)) - 0.5) * 4
                setPitchWheelVal(semi)
                onPitchBend(semi)
              }}
              onPointerUp={() => {
                setPitchWheelVal(0)
                onPitchBend(0)
              }}
              onPointerCancel={() => {
                setPitchWheelVal(0)
                onPitchBend(0)
              }}
              style={{ touchAction: 'none' }}
              className="relative h-24 w-7 cursor-ns-resize overflow-hidden rounded-md bg-[#1B1918] ring-1 ring-white/10"
              title="Pitch Bend (-2 to +2 semitones, springs back)"
            >
              <div className="pointer-events-none absolute inset-x-0 top-1/2 h-px bg-white/20" />
              <div
                className="pointer-events-none absolute inset-x-1 h-4 -translate-y-1/2 rounded bg-gradient-to-b from-[#FF7A2E] to-[#FF4D2E] shadow"
                style={{ top: `${50 - (pitchWheelVal / 2) * 38}%` }}
              />
            </div>
            <span className="font-mono-tech text-[8px] font-bold text-[#9C9489]">BEND</span>
          </div>

          {/* Mod Wheel (latches) */}
          <div className="flex flex-col items-center gap-1">
            <div
              ref={modRef}
              onPointerDown={(e) => {
                e.preventDefault()
                e.currentTarget.setPointerCapture(e.pointerId)
                const rect = e.currentTarget.getBoundingClientRect()
                const norm = Math.max(0, Math.min(1, 1 - (e.clientY - rect.top) / rect.height))
                setModWheelVal(norm)
                onModWheel(norm)
              }}
              onPointerMove={(e) => {
                if (e.buttons === 0) return
                const rect = e.currentTarget.getBoundingClientRect()
                const norm = Math.max(0, Math.min(1, 1 - (e.clientY - rect.top) / rect.height))
                setModWheelVal(norm)
                onModWheel(norm)
              }}
              onDoubleClick={() => {
                setModWheelVal(0)
                onModWheel(0)
              }}
              style={{ touchAction: 'none' }}
              className="relative h-24 w-7 cursor-ns-resize overflow-hidden rounded-md bg-[#1B1918] ring-1 ring-white/10"
              title="Mod Wheel (scales LFO depth, double-click to reset)"
            >
              <div
                className="pointer-events-none absolute inset-x-1 bottom-1 rounded-sm bg-[#20C4CB]/30"
                style={{ height: `${modWheelVal * 88}%` }}
              />
              <div
                className="pointer-events-none absolute inset-x-1 h-4 translate-y-1/2 rounded bg-gradient-to-b from-[#2CEAA3] to-[#20C4CB] shadow"
                style={{ bottom: `${modWheelVal * 78 + 10}%` }}
              />
            </div>
            <span className="font-mono-tech text-[8px] font-bold text-[#9C9489]">MOD</span>
          </div>
        </div>

        {/* 2-Octave Playable Keyboard */}
        <div
          className="relative h-32 flex-1 select-none overflow-hidden rounded-xl bg-[#0E0D0C] p-1.5"
          style={{ touchAction: 'none' }}
          onPointerUp={() => setPointerDown(false)}
          onPointerLeave={() => setPointerDown(false)}
        >
          <div className="flex h-full gap-1">
            {whiteKeys.map((k) => {
              const isActive = activeNotes.has(k.note)
              return (
                <button
                  key={k.note}
                  type="button"
                  onPointerDown={(e) => {
                    e.preventDefault()
                    setPointerDown(true)
                    handleKeyDown(k.note)
                  }}
                  onPointerEnter={() => {
                    if (pointerDown) onNoteOn(k.note)
                  }}
                  onPointerUp={() => handleKeyUp(k.note)}
                  onPointerLeave={() => handleKeyUp(k.note)}
                  className={`relative flex flex-1 flex-col items-center justify-end rounded-b-lg border pb-1.5 transition-colors ${
                    isActive
                      ? 'border-[#FFB020] bg-[#FFB020] text-[#141312]'
                      : 'border-black/40 bg-[#EFE9DF] text-[#3A3531] hover:bg-white'
                  }`}
                >
                  {k.inScale && params.scaleLock !== 'chromatic' && (
                    <span
                      className={`mb-1 h-1.5 w-1.5 rounded-full ${
                        k.name === params.rootNote ? 'bg-[#FF4D2E]' : 'bg-[#2CEAA3]'
                      }`}
                    />
                  )}
                  <span className="font-mono-tech text-[10px] font-bold">{k.note}</span>
                  {k.keyHint && (
                    <span className="font-mono-tech text-[8px] opacity-55">{k.keyHint}</span>
                  )}
                </button>
              )
            })}
          </div>

          <div className="pointer-events-none absolute inset-x-1.5 top-1.5 h-[58%]">
            {keys.map((k, idx) => {
              if (!k.isBlack) return null
              const whiteBefore = keys.slice(0, idx).filter((x) => !x.isBlack).length
              const leftPct = (whiteBefore / whiteKeys.length) * 100
              const widthPct = (1 / whiteKeys.length) * 64
              const isActive = activeNotes.has(k.note)
              return (
                <button
                  key={k.note}
                  type="button"
                  onPointerDown={(e) => {
                    e.preventDefault()
                    e.stopPropagation()
                    setPointerDown(true)
                    handleKeyDown(k.note)
                  }}
                  onPointerEnter={() => {
                    if (pointerDown) onNoteOn(k.note)
                  }}
                  onPointerUp={(e) => {
                    e.stopPropagation()
                    handleKeyUp(k.note)
                  }}
                  onPointerLeave={() => handleKeyUp(k.note)}
                  style={{
                    left: `calc(${leftPct}% - ${widthPct / 2}%)`,
                    width: `${widthPct}%`,
                  }}
                  className={`pointer-events-auto absolute top-0 flex h-full flex-col items-center justify-end rounded-b-md border pb-1 shadow-lg transition-colors ${
                    isActive
                      ? 'border-[#FF4D2E] bg-[#FF4D2E] text-white'
                      : 'border-white/10 bg-[#1B1918] text-[#9C9489] hover:bg-[#2B2825]'
                  }`}
                >
                  {k.inScale && params.scaleLock !== 'chromatic' && (
                    <span className="mb-0.5 h-1.5 w-1.5 rounded-full bg-[#2CEAA3]" />
                  )}
                  {k.keyHint && (
                    <span className="font-mono-tech text-[8px] font-bold">{k.keyHint}</span>
                  )}
                </button>
              )
            })}
          </div>
        </div>
      </div>
    </div>
  )
}
