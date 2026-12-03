import { useCallback, useEffect, useRef, useState } from 'react'
import type {
  MixerChannelId,
  MixerChannelState,
  MixerState,
  PerformFxId,
  PerformFxState,
} from '../types/audio'
import { audioEngine } from '../audio/engine'
import { INITIAL_FX, INITIAL_MIXER } from './defaults'

interface UseMixerAndPerformArgs {
  initialMixer?: MixerState
  showToast: (msg: string) => void
}

export function useMixerAndPerform({ initialMixer, showToast }: UseMixerAndPerformArgs) {
  const [mixer, setMixer] = useState<MixerState>(
    () => initialMixer ?? structuredClone(INITIAL_MIXER)
  )
  const [masterVol, setMasterVol] = useState<number>(0)
  const [fxState, setFxState] = useState<PerformFxState>(INITIAL_FX)
  const [resampleTargetPadId, setResampleTargetPadId] = useState<string>('D13')

  const mixerRef = useRef(mixer)
  mixerRef.current = mixer
  const masterVolRef = useRef(masterVol)
  masterVolRef.current = masterVol
  const fxStateRef = useRef(fxState)
  fxStateRef.current = fxState

  // Sync Mixer Buses & Aux Sends
  useEffect(() => {
    if (audioEngine.isReady()) {
      audioEngine.applyMixerState(mixer)
    }
  }, [mixer])

  // Sync Perform FX
  useEffect(() => {
    if (audioEngine.isReady()) {
      audioEngine.applyPerformFx(fxState)
    }
  }, [fxState])

  // Sync Master Volume
  useEffect(() => {
    if (audioEngine.isReady()) {
      audioEngine.setMasterVolume(masterVol)
    }
  }, [masterVol])

  const updateMixerChannel = useCallback(
    (id: MixerChannelId, patch: Partial<MixerChannelState>) => {
      setMixer((prev) => ({
        ...prev,
        [id]: { ...prev[id], ...patch },
      }))
    },
    []
  )

  const resetMixer = useCallback(() => {
    setMixer(structuredClone(INITIAL_MIXER))
    showToast('Reset Mixer EQ, pan, sends, and levels')
  }, [showToast])

  const updatePerformFx = useCallback((id: PerformFxId, amount: number) => {
    setFxState((prev) => ({
      ...prev,
      [id]: { ...prev[id], amount },
    }))
  }, [])

  const togglePerformHold = useCallback((id: PerformFxId) => {
    setFxState((prev) => ({
      ...prev,
      [id]: {
        ...prev[id],
        hold: !prev[id].hold,
        amount: prev[id].hold ? 0 : prev[id].amount,
      },
    }))
  }, [])

  const togglePerformHoldAll = useCallback(() => {
    setFxState((prev) => {
      const allHeld = Object.values(prev).every((f) => f.hold)
      const next = { ...prev }
      ;(Object.keys(next) as PerformFxId[]).forEach((k) => {
        next[k] = {
          hold: !allHeld,
          amount: allHeld ? 0 : next[k].amount,
        }
      })
      return next
    })
  }, [])

  const resetAllPerformFx = useCallback(() => {
    setFxState(INITIAL_FX)
  }, [])

  const activeFxCount = Object.values(fxState).filter((f) => f.amount > 0.02).length

  return {
    mixer,
    mixerRef,
    setMixer,
    masterVol,
    masterVolRef,
    setMasterVol,
    fxState,
    fxStateRef,
    setFxState,
    resampleTargetPadId,
    setResampleTargetPadId,
    activeFxCount,
    updateMixerChannel,
    resetMixer,
    updatePerformFx,
    togglePerformHold,
    togglePerformHoldAll,
    resetAllPerformFx,
  }
}
