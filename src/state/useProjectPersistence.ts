import { useCallback, useEffect, useRef, type MutableRefObject } from 'react'
import type { MixerState, PadData, PatternData, SynthParams } from '../types/audio'
import { audioEngine } from '../audio/engine'
import { extractPeaks } from '../audio/sampleUtils'
import { generateStarterKitA, hydratePadWithSample } from '../audio/starterKits'
import { loadSamplePack } from '../audio/userSamplePacks'
import {
  clearAllCustomPadAudio,
  clearSessionState,
  exportKolaProjectFile,
  importKolaProjectFile,
  loadAllCustomPadAudio,
  saveSessionState,
  type SavedSessionState,
} from '../storage/projectStore'
import { extractPadOverrides } from './defaults'

interface UseProjectPersistenceArgs {
  initialSaved: SavedSessionState | null
  kitLoaded: boolean
  setKitLoaded: (loaded: boolean) => void
  pads: PadData[]
  padsRef: MutableRefObject<PadData[]>
  applyPads: (pads: PadData[]) => void
  onHydrated: (hydratedPads: PadData[]) => void
  bpm: number
  swing: number
  activePatternIndex: number
  songModeEnabled: boolean
  songChain: number[]
  patterns: PatternData[]
  synthParams: SynthParams
  strudelCode: string
  strudelCodeB: string
  strudelEnabledB: boolean
  mixer: MixerState
  showToast: (msg: string) => void
}

export function useProjectPersistence({
  initialSaved,
  kitLoaded,
  setKitLoaded,
  pads,
  padsRef,
  applyPads,
  onHydrated,
  bpm,
  swing,
  activePatternIndex,
  songModeEnabled,
  songChain,
  patterns,
  synthParams,
  strudelCode,
  strudelCodeB,
  strudelEnabledB,
  mixer,
  showToast,
}: UseProjectPersistenceArgs) {
  const projectImportRef = useRef<HTMLInputElement | null>(null)
  const initialSavedRef = useRef(initialSaved)
  const onHydratedRef = useRef(onHydrated)
  onHydratedRef.current = onHydrated

  // Load curated sample packs + restore saved custom IndexedDB pads & pad settings
  useEffect(() => {
    let cancelled = false
    async function loadInitialKits() {
      const [ep40, aeoner, snapspack, dub, customStored] = await Promise.all([
        loadSamplePack('ep40'),
        loadSamplePack('aeoner'),
        loadSamplePack('snapspack'),
        loadSamplePack('dub'),
        loadAllCustomPadAudio(),
      ])
      if (cancelled) return

      const bankA = ep40.length > 0 ? ep40 : await generateStarterKitA()
      if (cancelled) return

      bankA.forEach((s) => audioEngine.setPadBuffer(`A${s.padIndex}`, s.buffer))
      aeoner.forEach((s) => audioEngine.setPadBuffer(`B${s.padIndex}`, s.buffer))
      snapspack.forEach((s) => audioEngine.setPadBuffer(`C${s.padIndex}`, s.buffer))
      dub.forEach((s) => audioEngine.setPadBuffer(`D${s.padIndex}`, s.buffer))

      const decodedCustom = new Map<
        string,
        { name: string; color: string; buffer: AudioBuffer }
      >()
      if (customStored.length > 0) {
        const decoderCtx = new OfflineAudioContext(2, 1, 44100)
        for (const item of customStored) {
          try {
            const ab = await item.wavBlob.arrayBuffer()
            const audioBuf = await decoderCtx.decodeAudioData(ab)
            audioEngine.setPadBuffer(item.padId, audioBuf)
            decodedCustom.set(item.padId, {
              name: item.name,
              color: item.color,
              buffer: audioBuf,
            })
          } catch {
            // ignore corrupted entry
          }
        }
      }
      if (cancelled) return

      const savedOverrides = initialSavedRef.current?.padOverrides ?? {}

      const hydrated = padsRef.current.map((pad) => {
        let nextPad = pad
        if (pad.bank === 'A') {
          const match = bankA.find((s) => s.padIndex === pad.index)
          if (match) nextPad = hydratePadWithSample(pad, match)
        } else if (pad.bank === 'B') {
          const match = aeoner.find((s) => s.padIndex === pad.index)
          if (match) nextPad = hydratePadWithSample(pad, match)
        } else if (pad.bank === 'C') {
          const match = snapspack.find((s) => s.padIndex === pad.index)
          if (match) nextPad = hydratePadWithSample(pad, match)
        } else if (pad.bank === 'D') {
          const match = dub.find((s) => s.padIndex === pad.index)
          if (match) nextPad = hydratePadWithSample(pad, match)
        }

        const customHit = decodedCustom.get(pad.id)
        if (customHit) {
          nextPad = {
            ...nextPad,
            name: customHit.name,
            color: customHit.color,
            hasSample: true,
            duration: customHit.buffer.duration,
            peaks: extractPeaks(customHit.buffer, 96),
          }
        }

        const ov = savedOverrides[pad.id]
        if (ov && nextPad.hasSample) {
          nextPad = {
            ...nextPad,
            name: ov.name,
            color: ov.color,
            trimStart: ov.trimStart,
            trimEnd: ov.trimEnd,
            pitch: ov.pitch,
            volume: ov.volume,
            pan: ov.pan,
            tone: ov.tone,
            attack: ov.attack,
            release: ov.release,
            reverse: ov.reverse,
            playMode: ov.playMode,
            chokeGroup: ov.chokeGroup,
            bpmSync: ov.bpmSync ?? nextPad.bpmSync,
            originalBpm: ov.originalBpm ?? nextPad.originalBpm,
          }
        }
        return nextPad
      })

      applyPads(hydrated)
      onHydratedRef.current(hydrated)
      setKitLoaded(true)
    }
    void loadInitialKits()
    return () => {
      cancelled = true
    }
  }, [applyPads, padsRef, setKitLoaded])

  // Auto-save beat session to localStorage (debounced 800ms) once kits are loaded
  useEffect(() => {
    if (!kitLoaded) return
    const timer = window.setTimeout(() => {
      saveSessionState({
        version: 1,
        savedAt: Date.now(),
        bpm,
        swing,
        activePatternIndex,
        songModeEnabled,
        songChain,
        patterns,
        synthParams,
        strudelCode,
        strudelCodeB,
        strudelEnabledB,
        mixer,
        padOverrides: extractPadOverrides(pads),
      })
    }, 800)
    return () => window.clearTimeout(timer)
  }, [
    kitLoaded,
    bpm,
    swing,
    activePatternIndex,
    songModeEnabled,
    songChain,
    patterns,
    synthParams,
    strudelCode,
    strudelCodeB,
    strudelEnabledB,
    mixer,
    pads,
  ])

  const handleResetProject = useCallback(async () => {
    if (
      !window.confirm(
        'Reset project session, patterns, and custom recorded pads back to factory defaults?'
      )
    ) {
      return
    }
    clearSessionState()
    await clearAllCustomPadAudio()
    window.location.reload()
  }, [])

  const handleExportKolaProject = useCallback(async () => {
    await exportKolaProjectFile({
      version: 1,
      savedAt: Date.now(),
      bpm,
      swing,
      activePatternIndex,
      songModeEnabled,
      songChain,
      patterns,
      synthParams,
      strudelCode,
      strudelCodeB,
      strudelEnabledB,
      mixer,
      padOverrides: extractPadOverrides(padsRef.current),
    })
    showToast(`Exported kola-tone-project-${bpm}bpm.kola.json!`)
  }, [
    bpm,
    swing,
    activePatternIndex,
    songModeEnabled,
    songChain,
    patterns,
    synthParams,
    strudelCode,
    strudelCodeB,
    strudelEnabledB,
    mixer,
    padsRef,
    showToast,
  ])

  const handleImportKolaProject = useCallback(
    async (file: File) => {
      try {
        await importKolaProjectFile(file)
        showToast('Imported .kola.json project — reloading studio...')
        window.setTimeout(() => window.location.reload(), 400)
      } catch {
        showToast('Invalid .kola.json project file.')
      }
    },
    [showToast]
  )

  return {
    projectImportRef,
    handleResetProject,
    handleExportKolaProject,
    handleImportKolaProject,
  }
}
