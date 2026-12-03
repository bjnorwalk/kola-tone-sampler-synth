import { useEffect, type MutableRefObject } from 'react'
import {
  NOTES_ORDER,
  PAD_KEYS,
  type AppMode,
  type BankId,
  type PadData,
  type SynthParams,
} from '../types/audio'
import { SYNTH_KEY_MAP } from './defaults'

interface UseKeyboardShortcutsArgs {
  mode: AppMode
  activeBank: BankId
  padsRef: MutableRefObject<PadData[]>
  synthParamsRef: MutableRefObject<SynthParams>
  onSelectPad: (padId: string) => void
  onTogglePlay: () => void
  onPadDown: (pad: PadData, pitchOffset?: number) => void
  onPadUp: (pad: PadData) => void
  onSynthNoteOn: (note: string) => void
  onSynthNoteOff: (note: string) => void
  onUpdateSynthParams: (patch: Partial<SynthParams>, recordHistory?: boolean) => void
  onUndo: () => void
  onRedo: () => void
}

export function useKeyboardShortcuts({
  mode,
  activeBank,
  padsRef,
  synthParamsRef,
  onSelectPad,
  onTogglePlay,
  onPadDown,
  onPadUp,
  onSynthNoteOn,
  onSynthNoteOff,
  onUpdateSynthParams,
  onUndo,
  onRedo,
}: UseKeyboardShortcutsArgs) {
  useEffect(() => {
    const pressedKeys = new Set<string>()

    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'SELECT' ||
          target.tagName === 'TEXTAREA' ||
          target.isContentEditable)
      ) {
        return
      }

      const keyLower = e.key.toLowerCase()

      // Bounded Undo / Redo: Ctrl+Z / Cmd+Z and Ctrl+Shift+Z / Cmd+Shift+Z / Ctrl+Y
      if (e.ctrlKey || e.metaKey) {
        if (keyLower === 'z') {
          e.preventDefault()
          if (e.shiftKey) onRedo()
          else onUndo()
          return
        }
        if (keyLower === 'y' && !e.shiftKey) {
          e.preventDefault()
          onRedo()
          return
        }
        return
      }

      if (e.altKey || e.repeat) return

      if (e.code === 'Space') {
        e.preventDefault()
        onTogglePlay()
        return
      }

      const keyUpper = e.key.toUpperCase()

      if (mode === 'synth') {
        if (keyLower === 'z') {
          onUpdateSynthParams(
            { octave: Math.max(1, synthParamsRef.current.octave - 1) },
            false
          )
          return
        }
        if (keyLower === 'x') {
          onUpdateSynthParams(
            { octave: Math.min(5, synthParamsRef.current.octave + 1) },
            false
          )
          return
        }
        const idx = SYNTH_KEY_MAP.indexOf(keyLower)
        if (idx !== -1 && !pressedKeys.has(keyLower)) {
          pressedKeys.add(keyLower)
          const oct = synthParamsRef.current.octave + Math.floor(idx / 12)
          const note = `${NOTES_ORDER[idx % 12]}${oct}`
          onSynthNoteOn(note)
        }
        return
      }

      // Sampler 4x4 pad keys
      const padIdx = PAD_KEYS.indexOf(keyUpper)
      if (padIdx !== -1 && !pressedKeys.has(keyUpper)) {
        pressedKeys.add(keyUpper)
        const pad = padsRef.current.find(
          (p) => p.bank === activeBank && p.index === padIdx
        )
        if (pad) {
          onSelectPad(pad.id)
          onPadDown(pad)
        }
      }
    }

    const onKeyUp = (e: KeyboardEvent) => {
      const keyLower = e.key.toLowerCase()
      const keyUpper = e.key.toUpperCase()

      if (mode === 'synth') {
        const idx = SYNTH_KEY_MAP.indexOf(keyLower)
        if (idx !== -1) {
          pressedKeys.delete(keyLower)
          const oct = synthParamsRef.current.octave + Math.floor(idx / 12)
          const note = `${NOTES_ORDER[idx % 12]}${oct}`
          onSynthNoteOff(note)
        }
        return
      }

      const padIdx = PAD_KEYS.indexOf(keyUpper)
      if (padIdx !== -1) {
        pressedKeys.delete(keyUpper)
        const pad = padsRef.current.find(
          (p) => p.bank === activeBank && p.index === padIdx
        )
        if (pad) onPadUp(pad)
      }
    }

    window.addEventListener('keydown', onKeyDown)
    window.addEventListener('keyup', onKeyUp)
    return () => {
      window.removeEventListener('keydown', onKeyDown)
      window.removeEventListener('keyup', onKeyUp)
    }
  }, [
    mode,
    activeBank,
    padsRef,
    synthParamsRef,
    onSelectPad,
    onTogglePlay,
    onPadDown,
    onPadUp,
    onSynthNoteOn,
    onSynthNoteOff,
    onUpdateSynthParams,
    onUndo,
    onRedo,
  ])
}
