import { useCallback, useEffect, useRef, useState, type Dispatch, type MutableRefObject, type SetStateAction } from 'react'
import {
  NOTES_ORDER,
  type AppMode,
  type BankId,
  type PadData,
  type PerformFxId,
  type PerformFxState,
  type SynthParams,
} from '../types/audio'
import type { MidiTargetId } from '../components/MidiLearnModal'

const MIDI_STORAGE_KEY = 'kola-tone-midi-cc-v1'

interface UseMidiMappingArgs {
  mode: AppMode
  activeBank: BankId
  padsRef: MutableRefObject<PadData[]>
  onPadDown: (pad: PadData, pitchOffset?: number) => void
  onSynthNoteOn: (note: string) => void
  onSynthNoteOff: (note: string) => void
  onUpdateSynthParams: (patch: Partial<SynthParams>) => void
  onChangeMorphAmount: (val: number) => void
  setFxState: Dispatch<SetStateAction<PerformFxState>>
  showToast: (msg: string) => void
}

export function useMidiMapping({
  mode,
  activeBank,
  padsRef,
  onPadDown,
  onSynthNoteOn,
  onSynthNoteOff,
  onUpdateSynthParams,
  onChangeMorphAmount,
  setFxState,
  showToast,
}: UseMidiMappingArgs) {
  const [midiModalOpen, setMidiModalOpen] = useState<boolean>(false)
  const [midiDevices, setMidiDevices] = useState<string[]>([])
  const [midiMappings, setMidiMappings] = useState<Partial<Record<MidiTargetId, number>>>(() => {
    try {
      const raw = localStorage.getItem(MIDI_STORAGE_KEY)
      return raw ? (JSON.parse(raw) as Partial<Record<MidiTargetId, number>>) : {}
    } catch {
      return {}
    }
  })
  const [learningTarget, setLearningTarget] = useState<MidiTargetId | null>(null)
  const [lastCcEvent, setLastCcEvent] = useState<{ cc: number; value: number } | null>(null)

  const midiMappingsRef = useRef(midiMappings)
  midiMappingsRef.current = midiMappings
  const learningTargetRef = useRef(learningTarget)
  learningTargetRef.current = learningTarget

  useEffect(() => {
    const nav = navigator as Navigator & {
      requestMIDIAccess?: () => Promise<{
        inputs: Map<
          string,
          { name?: string; onmidimessage: ((e: { data: Uint8Array }) => void) | null }
        >
      }>
    }
    if (!nav.requestMIDIAccess) return
    let active = true
    nav
      .requestMIDIAccess()
      .then((access) => {
        if (!active) return
        const names: string[] = []
        access.inputs.forEach((input) => {
          if (input.name) names.push(input.name)
          input.onmidimessage = (msg) => {
            if (!msg.data || msg.data.length < 3) return
            const status = msg.data[0]
            const data1 = msg.data[1]
            const data2 = msg.data[2]
            const cmd = status & 0xf0

            if (cmd === 0xb0) {
              const cc = data1
              const norm = data2 / 127
              setLastCcEvent({ cc, value: data2 })

              if (learningTargetRef.current) {
                const target = learningTargetRef.current
                setMidiMappings((prev) => {
                  const next = { ...prev, [target]: cc }
                  try {
                    localStorage.setItem(MIDI_STORAGE_KEY, JSON.stringify(next))
                  } catch {
                    // ignore
                  }
                  return next
                })
                setLearningTarget(null)
                showToast(`Bound MIDI CC#${cc} → ${target}`)
                return
              }

              const map = midiMappingsRef.current
              ;(Object.entries(map) as [MidiTargetId, number | undefined][]).forEach(
                ([target, boundCc]) => {
                  if (boundCc !== cc) return
                  if (target === 'cutoff') {
                    const hz = Math.round(80 * Math.pow(12000 / 80, norm))
                    onUpdateSynthParams({ filterCutoff: hz })
                  } else if (target === 'resonance') {
                    onUpdateSynthParams({
                      filterResonance: Number((0.5 + norm * 17.5).toFixed(1)),
                    })
                  } else if (target === 'drive') {
                    onUpdateSynthParams({ drive: Number(norm.toFixed(2)) })
                  } else if (target === 'morph') {
                    onChangeMorphAmount(Number(norm.toFixed(2)))
                  } else if (target.startsWith('fx_')) {
                    const fxId = target.replace('fx_', '') as PerformFxId
                    setFxState((prev) => ({
                      ...prev,
                      [fxId]: { ...prev[fxId], amount: norm },
                    }))
                  }
                }
              )
              return
            }

            if (cmd === 0x90 && data2 > 0) {
              if (mode === 'synth') {
                const n = NOTES_ORDER[data1 % 12]
                const oct = Math.floor(data1 / 12) - 1
                onSynthNoteOn(`${n}${oct}`)
              } else {
                const padIdx = (data1 - 36) % 16
                if (padIdx >= 0) {
                  const pad = padsRef.current.find(
                    (p) => p.bank === activeBank && p.index === padIdx
                  )
                  if (pad) onPadDown(pad)
                }
              }
            } else if (cmd === 0x80 || (cmd === 0x90 && data2 === 0)) {
              if (mode === 'synth') {
                const n = NOTES_ORDER[data1 % 12]
                const oct = Math.floor(data1 / 12) - 1
                onSynthNoteOff(`${n}${oct}`)
              }
            }
          }
        })
        setMidiDevices(names)
      })
      .catch(() => {
        // Ignore MIDI permission denial
      })
    return () => {
      active = false
    }
  }, [
    mode,
    activeBank,
    padsRef,
    onPadDown,
    onSynthNoteOn,
    onSynthNoteOff,
    onUpdateSynthParams,
    onChangeMorphAmount,
    setFxState,
    showToast,
  ])

  const clearMidiMapping = useCallback((target: MidiTargetId) => {
    setMidiMappings((prev) => {
      const next = { ...prev }
      delete next[target]
      try {
        localStorage.setItem(MIDI_STORAGE_KEY, JSON.stringify(next))
      } catch {
        // ignore
      }
      return next
    })
  }, [])

  const clearAllMidiMappings = useCallback(() => {
    setMidiMappings({})
    try {
      localStorage.removeItem(MIDI_STORAGE_KEY)
    } catch {
      // ignore
    }
  }, [])

  return {
    midiModalOpen,
    setMidiModalOpen,
    midiDevices,
    midiMappings,
    learningTarget,
    setLearningTarget,
    lastCcEvent,
    clearMidiMapping,
    clearAllMidiMappings,
  }
}
