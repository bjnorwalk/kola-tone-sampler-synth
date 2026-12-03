import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type Dispatch,
  type MutableRefObject,
  type SetStateAction,
} from 'react'
import {
  NOTES_ORDER,
  PAD_COLORS,
  type AppMode,
  type BankId,
  type PadData,
  type PatternData,
  type SynthParams,
} from '../types/audio'
import { audioEngine } from '../audio/engine'
import { normalizeAudioBuffer } from '../audio/sampleUtils'
import { SYNTH_PRESETS } from '../audio/synthPresets'
import { compileStrudelPattern, STRUDEL_PRESETS } from '../audio/strudelMini'
import {
  decodePatchFromUrl,
  encodePatchToShareUrl,
  exportPatchesJson,
  parseImportedPatchesJson,
  playPatchAudition,
  stopPatchAudition,
} from '../audio/patchTools'
import type { SavedSessionState } from '../storage/projectStore'
import type { RecordingState } from './useSamplerState'
import type { CommitSnapshotFn } from './useWorkstationHistory'

const USER_PATCHES_KEY = 'kola-tone-user-patches-v1'
const FAV_PATCHES_KEY = 'kola-tone-fav-patches-v1'

interface UseSynthStateArgs {
  initialSaved: SavedSessionState | null
  bpm: number
  bootAudio: () => Promise<void>
  showToast: (msg: string) => void
  setMode: Dispatch<SetStateAction<AppMode>>
  setActiveBank: Dispatch<SetStateAction<BankId>>
  recordingState: RecordingState
  setRecordingState: Dispatch<SetStateAction<RecordingState>>
  assignBufferToPad: (
    padId: string,
    buffer: AudioBuffer,
    name: string,
    color?: string,
    recordHistory?: boolean
  ) => void
  onUpdatePad: (padId: string, patch: Partial<PadData>) => void
  onExportStrudelNotesToActivePattern: (events: PatternData['synthNotes']) => number
  commitSnapshotRef: MutableRefObject<CommitSnapshotFn | null>
}

export function useSynthState({
  initialSaved,
  bpm,
  bootAudio,
  showToast,
  setMode,
  setActiveBank,
  recordingState,
  setRecordingState,
  assignBufferToPad,
  onUpdatePad,
  onExportStrudelNotesToActivePattern,
  commitSnapshotRef,
}: UseSynthStateArgs) {
  const [synthParams, setSynthParams] = useState<SynthParams>(() => {
    const defaultPatch =
      SYNTH_PRESETS.find((p) => p.presetName === 'Juno-106 Brass Pad') ?? SYNTH_PRESETS[0]
    if (initialSaved?.synthParams) {
      return { ...defaultPatch, ...initialSaved.synthParams }
    }
    return { ...defaultPatch }
  })
  const [morphAmount, setMorphAmount] = useState<number>(0)
  const [userPresets, setUserPresets] = useState<SynthParams[]>(() => {
    try {
      const saved = localStorage.getItem(USER_PATCHES_KEY)
      if (!saved) return []
      const parsed = JSON.parse(saved) as Partial<SynthParams>[]
      return Array.isArray(parsed)
        ? parsed.map((p) => ({ ...SYNTH_PRESETS[0], ...p }))
        : []
    } catch {
      return []
    }
  })
  const [favorites, setFavorites] = useState<Set<string>>(() => {
    try {
      const raw = localStorage.getItem(FAV_PATCHES_KEY)
      return raw
        ? new Set(JSON.parse(raw) as string[])
        : new Set(['Juno-106 Brass Pad', 'TB-303 Acid Squelch', 'Lo-Fi Rhodes'])
    } catch {
      return new Set(['Juno-106 Brass Pad', 'TB-303 Acid Squelch', 'Lo-Fi Rhodes'])
    }
  })
  const [auditioningName, setAuditioningName] = useState<string | null>(null)
  const [activeNotes, setActiveNotes] = useState<Set<string>>(() => new Set())
  const [captureTargetPadId, setCaptureTargetPadId] = useState<string>('D12')

  // Strudel Multi-Lane Live Coding State
  const [strudelCode, setStrudelCode] = useState<string>(
    () => initialSaved?.strudelCode ?? STRUDEL_PRESETS[0].code
  )
  const [strudelCodeB, setStrudelCodeB] = useState<string>(
    () => initialSaved?.strudelCodeB ?? STRUDEL_PRESETS[1].code
  )
  const [strudelEnabledA, setStrudelEnabledA] = useState<boolean>(true)
  const [strudelEnabledB, setStrudelEnabledB] = useState<boolean>(
    () => initialSaved?.strudelEnabledB ?? false
  )
  const [isStrudelRunning, setIsStrudelRunning] = useState<boolean>(false)
  const [strudelStep, setStrudelStep] = useState<number>(0)

  const synthParamsRef = useRef(synthParams)
  synthParamsRef.current = synthParams

  const applySynthParamsState = useCallback((next: SynthParams) => {
    synthParamsRef.current = next
    setSynthParams(next)
  }, [])

  // Load shared SynthLib patch from ?patch=... URL parameter on startup
  useEffect(() => {
    const shared = decodePatchFromUrl()
    if (shared) {
      applySynthParamsState(shared)
      setMode('synth')
      showToast(`Loaded shared SynthLib patch: "${shared.presetName}"`)
    }
  }, [applySynthParamsState, setMode, showToast])

  // Sync synth parameters to Tone.js engine
  useEffect(() => {
    if (audioEngine.isReady()) {
      audioEngine.applySynthParams(synthParams)
    }
  }, [synthParams])

  // Keep Strudel live coder locked to BPM changes while running
  useEffect(() => {
    if (!isStrudelRunning) return
    audioEngine.startStrudelLoop(
      strudelCode,
      bpm,
      (step) => setStrudelStep(step),
      strudelCodeB,
      strudelEnabledA,
      strudelEnabledB
    )
    return () => {
      audioEngine.stopStrudelLoop()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bpm])

  const updateSynthParams = useCallback(
    (patch: Partial<SynthParams>, recordHistory = true) => {
      const next: SynthParams = { ...synthParamsRef.current, ...patch }
      applySynthParamsState(next)
      if (recordHistory) {
        const isMutate = patch.presetName === 'MUTATED PATCH'
        commitSnapshotRef.current?.(
          { synthParams: next },
          {
            label: isMutate ? 'Mutate Synth Patch' : 'Edit Synth Params',
            coalesceKey: isMutate ? undefined : 'synth:param',
          }
        )
      }
    },
    [applySynthParamsState, commitSnapshotRef]
  )

  const selectSynthPreset = useCallback(
    (preset: SynthParams, recordHistory = true) => {
      const next = { ...preset }
      applySynthParamsState(next)
      if (recordHistory) {
        commitSnapshotRef.current?.(
          { synthParams: next },
          { label: `Synth Preset: ${preset.presetName}` }
        )
      }
    },
    [applySynthParamsState, commitSnapshotRef]
  )

  const handleSendPadToSynth = useCallback(
    (pad: PadData) => {
      if (!pad.hasSample) return
      const next: SynthParams = {
        ...synthParamsRef.current,
        presetName: `SAMPLE: ${pad.name}`,
        synthModel: 'OP-1 Field',
        engine: 'sampler',
        samplePadId: pad.id,
        sampleRootNote: 'C3',
        sampleStart: pad.trimStart,
        sampleLoop: pad.playMode === 'loop',
        sampleReverse: pad.reverse,
        detune: 0,
      }
      applySynthParamsState(next)
      commitSnapshotRef.current?.(
        { synthParams: next },
        { label: `Sample-Synth: ${pad.name}` }
      )
      setMode('synth')
      showToast(`Loaded "${pad.name}" (${pad.id}) into OP-1 Sample-Synth!`)
    },
    [applySynthParamsState, commitSnapshotRef, setMode, showToast]
  )

  const handleSynthNoteOn = useCallback(
    async (note: string) => {
      await bootAudio()
      audioEngine.noteOn(note, 0.88)
      setActiveNotes((prev) => {
        const next = new Set(prev)
        next.add(note)
        return next
      })
    },
    [bootAudio]
  )

  const handleSynthNoteOff = useCallback((note: string) => {
    audioEngine.noteOff(note)
    setActiveNotes((prev) => {
      if (!prev.has(note)) return prev
      const next = new Set(prev)
      next.delete(note)
      return next
    })
  }, [])

  const handleReleaseAllNotes = useCallback(() => {
    audioEngine.releaseAllSynthNotes()
    setActiveNotes(new Set())
  }, [])

  const handleToggleSynthRecordToPad = useCallback(async () => {
    await bootAudio()
    if (recordingState.mode === 'synth') {
      const buf = await audioEngine.stopResample('synth')
      const dest = recordingState.targetPadId ?? captureTargetPadId
      setRecordingState({ mode: 'idle', targetPadId: null })
      if (buf) {
        const norm = normalizeAudioBuffer(audioEngine.getRawContext(), buf)
        assignBufferToPad(
          dest,
          norm,
          synthParamsRef.current.presetName.slice(0, 12),
          '#FFB020'
        )
        showToast(`Sampled Tone.js Synth to pad ${dest} — switch to SAMPLE to chop it!`)
      }
    } else {
      await audioEngine.startResample('synth')
      setRecordingState({ mode: 'synth', targetPadId: captureTargetPadId })
      showToast(
        `Recording Tone.js Synth to pad ${captureTargetPadId}... Play keys then tap STOP`
      )
    }
  }, [bootAudio, recordingState, captureTargetPadId, setRecordingState, assignBufferToPad, showToast])

  const handleQuickBounceChordToPad = useCallback(async () => {
    await bootAudio()
    const dest = captureTargetPadId
    const p = synthParamsRef.current
    const rootIdx = NOTES_ORDER.indexOf(p.rootNote)
    const noteAt = (semi: number) => {
      const total = rootIdx + semi
      const n = NOTES_ORDER[((total % 12) + 12) % 12]
      const o = p.octave + Math.floor(total / 12)
      return `${n}${o}`
    }
    const chordNotes =
      p.engine === 'mono'
        ? [noteAt(0)]
        : [noteAt(0), noteAt(3), noteAt(7), noteAt(10)]

    setRecordingState({ mode: 'synth', targetPadId: dest })
    await audioEngine.startResample('synth')
    chordNotes.forEach((n) =>
      audioEngine.triggerSynthAttackRelease(n, '2n', undefined, 0.88)
    )

    window.setTimeout(async () => {
      const buf = await audioEngine.stopResample('synth')
      setRecordingState({ mode: 'idle', targetPadId: null })
      if (buf) {
        const norm = normalizeAudioBuffer(audioEngine.getRawContext(), buf)
        assignBufferToPad(
          dest,
          norm,
          `${p.presetName.slice(0, 9)} ${p.rootNote}`,
          '#FFB020'
        )
        showToast(`Bounced Tone.js "${p.presetName}" chord to pad ${dest}!`)
      }
    }, 1350)
  }, [bootAudio, captureTargetPadId, setRecordingState, assignBufferToPad, showToast])

  const handleBounceChordBankToPads = useCallback(async () => {
    await bootAudio()
    const p = synthParamsRef.current
    const rootIdx = NOTES_ORDER.indexOf(p.rootNote)
    const noteAt = (semi: number) => {
      const total = rootIdx + semi
      const n = NOTES_ORDER[((total % 12) + 12) % 12]
      const o = p.octave + Math.floor(total / 12)
      return `${n}${o}`
    }
    const chordDefs = [
      { label: `${p.rootNote}m9`, notes: [noteAt(0), noteAt(3), noteAt(7), noteAt(10), noteAt(14)] },
      { label: 'III maj7', notes: [noteAt(3), noteAt(7), noteAt(10), noteAt(14)] },
      { label: 'iv min7', notes: [noteAt(5), noteAt(8), noteAt(12), noteAt(15)] },
      { label: 'v min7', notes: [noteAt(7), noteAt(10), noteAt(14), noteAt(17)] },
      { label: 'VI maj7', notes: [noteAt(8), noteAt(12), noteAt(15), noteAt(19)] },
      { label: 'VII 9', notes: [noteAt(10), noteAt(14), noteAt(17), noteAt(20)] },
    ]
    const targetIds = ['D10', 'D11', 'D12', 'D13', 'D14', 'D15']

    showToast(`Bouncing 6-chord bank (${p.presetName}) to Bank D...`)
    for (let i = 0; i < chordDefs.length; i++) {
      const dest = targetIds[i]
      const ch = chordDefs[i]
      setRecordingState({ mode: 'synth', targetPadId: dest })
      await audioEngine.startResample('synth')
      const notesToPlay = p.engine === 'mono' ? [ch.notes[0]] : ch.notes
      notesToPlay.forEach((n) =>
        audioEngine.triggerSynthAttackRelease(n, '4n.', undefined, 0.86)
      )
      await new Promise((r) => window.setTimeout(r, 950))
      const buf = await audioEngine.stopResample('synth')
      if (buf) {
        const norm = normalizeAudioBuffer(audioEngine.getRawContext(), buf)
        assignBufferToPad(
          dest,
          norm,
          `${p.presetName.slice(0, 6)} ${ch.label}`,
          PAD_COLORS[(10 + i) % 16],
          false
        )
        onUpdatePad(dest, { chokeGroup: 3, playMode: 'oneshot' })
      }
    }
    setRecordingState({ mode: 'idle', targetPadId: null })
    setActiveBank('D')
    setMode('sample')
    showToast(`Bounced 6-chord bank into Bank D (D11–D16, Choke 3)!`)
  }, [bootAudio, setRecordingState, assignBufferToPad, onUpdatePad, setActiveBank, setMode, showToast])

  const handleSaveUserPreset = useCallback(
    (name: string) => {
      const savedPatch: SynthParams = {
        ...synthParamsRef.current,
        presetName: name,
        synthModel: synthParamsRef.current.synthModel ?? 'Custom',
      }
      setUserPresets((prev) => {
        const next = [...prev.filter((p) => p.presetName !== name), savedPatch]
        try {
          localStorage.setItem(USER_PATCHES_KEY, JSON.stringify(next))
        } catch {
          // ignore storage quota
        }
        return next
      })
      applySynthParamsState(savedPatch)
      showToast(`Saved "${name}" to SynthLib`)
    },
    [applySynthParamsState, showToast]
  )

  const handleDeleteUserPreset = useCallback(
    (name: string) => {
      setUserPresets((prev) => {
        const next = prev.filter((p) => p.presetName !== name)
        try {
          localStorage.setItem(USER_PATCHES_KEY, JSON.stringify(next))
        } catch {
          // ignore
        }
        return next
      })
      showToast(`Deleted user patch "${name}"`)
    },
    [showToast]
  )

  const handleToggleFavorite = useCallback((name: string) => {
    setFavorites((prev) => {
      const next = new Set(prev)
      if (next.has(name)) next.delete(name)
      else next.add(name)
      try {
        localStorage.setItem(FAV_PATCHES_KEY, JSON.stringify([...next]))
      } catch {
        // ignore
      }
      return next
    })
  }, [])

  const handleAuditionPatch = useCallback(
    async (patch: SynthParams) => {
      await bootAudio()
      setAuditioningName(patch.presetName)
      playPatchAudition(patch, () => {
        setAuditioningName(null)
        audioEngine.applySynthParams(synthParamsRef.current)
      })
    },
    [bootAudio]
  )

  const handleStopAudition = useCallback(() => {
    stopPatchAudition()
    setAuditioningName(null)
    if (audioEngine.isReady()) {
      audioEngine.applySynthParams(synthParamsRef.current)
    }
  }, [])

  const handleShareCurrentPatch = useCallback(async () => {
    const url = encodePatchToShareUrl(synthParamsRef.current)
    try {
      await navigator.clipboard.writeText(url)
      showToast(
        `Copied shareable SynthLib link for "${synthParamsRef.current.presetName}"!`
      )
    } catch {
      window.history.replaceState({}, '', url)
      showToast('Updated page URL with shareable patch link!')
    }
  }, [showToast])

  const handleExportBank = useCallback(() => {
    const patches = userPresets.length > 0 ? userPresets : [synthParamsRef.current]
    exportPatchesJson(patches)
    showToast(`Exported ${patches.length} patch${patches.length === 1 ? '' : 'es'} to JSON`)
  }, [userPresets, showToast])

  const handleImportBankFile = useCallback(
    async (file: File) => {
      try {
        const text = await file.text()
        const imported = parseImportedPatchesJson(text)
        if (imported.length === 0) {
          showToast('No valid patches found in JSON file.')
          return
        }
        setUserPresets((prev) => {
          const map = new Map(prev.map((p) => [p.presetName, p]))
          imported.forEach((p) => map.set(p.presetName, p))
          const next = [...map.values()]
          try {
            localStorage.setItem(USER_PATCHES_KEY, JSON.stringify(next))
          } catch {
            // ignore
          }
          return next
        })
        selectSynthPreset(imported[0])
        showToast(
          `Imported ${imported.length} SynthLib patch${imported.length === 1 ? '' : 'es'}!`
        )
      } catch {
        showToast('Could not parse JSON patch file.')
      }
    },
    [selectSynthPreset, showToast]
  )

  const handleChangeStrudelCode = useCallback(
    (code: string) => {
      setStrudelCode(code)
      audioEngine.updateStrudelCode(code, strudelCodeB, strudelEnabledA, strudelEnabledB)
    },
    [strudelCodeB, strudelEnabledA, strudelEnabledB]
  )

  const handleChangeStrudelCodeB = useCallback(
    (codeB: string) => {
      setStrudelCodeB(codeB)
      audioEngine.updateStrudelCode(strudelCode, codeB, strudelEnabledA, strudelEnabledB)
    },
    [strudelCode, strudelEnabledA, strudelEnabledB]
  )

  const handleToggleStrudelLaneA = useCallback(() => {
    setStrudelEnabledA((prev) => {
      const next = !prev
      audioEngine.updateStrudelCode(strudelCode, strudelCodeB, next, strudelEnabledB)
      return next
    })
  }, [strudelCode, strudelCodeB, strudelEnabledB])

  const handleToggleStrudelLaneB = useCallback(() => {
    setStrudelEnabledB((prev) => {
      const next = !prev
      audioEngine.updateStrudelCode(strudelCode, strudelCodeB, strudelEnabledA, next)
      return next
    })
  }, [strudelCode, strudelCodeB, strudelEnabledA])

  const handleToggleStrudelRun = useCallback(async () => {
    await bootAudio()
    if (isStrudelRunning) {
      audioEngine.stopStrudelLoop()
      setIsStrudelRunning(false)
      setStrudelStep(0)
    } else {
      setIsStrudelRunning(true)
      audioEngine.startStrudelLoop(
        strudelCode,
        bpm,
        (step) => setStrudelStep(step),
        strudelCodeB,
        strudelEnabledA,
        strudelEnabledB
      )
    }
  }, [
    bootAudio,
    isStrudelRunning,
    strudelCode,
    strudelCodeB,
    strudelEnabledA,
    strudelEnabledB,
    bpm,
  ])

  const handleBounceStrudelToPad = useCallback(async () => {
    await bootAudio()
    const dest = captureTargetPadId
    const wasRunning = isStrudelRunning
    const barMs = (60 / Math.max(40, bpm)) * 4 * 1000

    setRecordingState({ mode: 'synth', targetPadId: dest })
    await audioEngine.startResample('synth')
    if (!wasRunning) {
      setIsStrudelRunning(true)
      audioEngine.startStrudelLoop(
        strudelCode,
        bpm,
        (step) => setStrudelStep(step),
        strudelCodeB,
        strudelEnabledA,
        strudelEnabledB
      )
    }

    window.setTimeout(async () => {
      if (!wasRunning) {
        audioEngine.stopStrudelLoop()
        setIsStrudelRunning(false)
        setStrudelStep(0)
      }
      const buf = await audioEngine.stopResample('synth')
      setRecordingState({ mode: 'idle', targetPadId: null })
      if (buf) {
        const norm = normalizeAudioBuffer(audioEngine.getRawContext(), buf)
        assignBufferToPad(dest, norm, `STRUDEL ${bpm}`, '#2CEAA3')
        onUpdatePad(dest, { playMode: 'loop' })
        showToast(`Bounced 1-bar Strudel synth loop into pad ${dest} (LOOP)`)
      }
    }, Math.round(barMs + 60))
  }, [
    bootAudio,
    captureTargetPadId,
    isStrudelRunning,
    bpm,
    strudelCode,
    strudelCodeB,
    strudelEnabledA,
    strudelEnabledB,
    setRecordingState,
    assignBufferToPad,
    onUpdatePad,
    showToast,
  ])

  const handleExportStrudelToSeq = useCallback(() => {
    const events: PatternData['synthNotes'] = []
    const collect = (code: string, tag: string) => {
      const slots = compileStrudelPattern(code, 0, 16)
      slots.forEach((slot, step) => {
        slot.notes.forEach((note, idx) => {
          events.push({
            id: `strudel-${tag}-${step}-${idx}-${Date.now()}`,
            step,
            note,
            durationSteps: Math.max(1, slot.durationSteps),
            velocity: slot.velocity,
          })
        })
      })
    }
    if (strudelEnabledA && strudelCode.trim()) collect(strudelCode, 'a')
    if (strudelEnabledB && strudelCodeB.trim()) collect(strudelCodeB, 'b')

    const patternNumber = onExportStrudelNotesToActivePattern(events)
    setMode('sequence')
    showToast(
      `Exported ${events.length} Strudel note${events.length === 1 ? '' : 's'} into Pattern P${patternNumber} Synth Roll!`
    )
  }, [
    strudelCode,
    strudelCodeB,
    strudelEnabledA,
    strudelEnabledB,
    onExportStrudelNotesToActivePattern,
    setMode,
    showToast,
  ])

  return {
    synthParams,
    synthParamsRef,
    applySynthParamsState,
    updateSynthParams,
    selectSynthPreset,
    morphAmount,
    setMorphAmount,
    userPresets,
    favorites,
    auditioningName,
    activeNotes,
    captureTargetPadId,
    setCaptureTargetPadId,
    strudelCode,
    strudelCodeB,
    strudelEnabledA,
    strudelEnabledB,
    isStrudelRunning,
    strudelStep,
    handleSendPadToSynth,
    handleSynthNoteOn,
    handleSynthNoteOff,
    handleReleaseAllNotes,
    handleToggleSynthRecordToPad,
    handleQuickBounceChordToPad,
    handleBounceChordBankToPads,
    handleSaveUserPreset,
    handleDeleteUserPreset,
    handleToggleFavorite,
    handleAuditionPatch,
    handleStopAudition,
    handleShareCurrentPatch,
    handleExportBank,
    handleImportBankFile,
    handleChangeStrudelCode,
    handleChangeStrudelCodeB,
    handleToggleStrudelLaneA,
    handleToggleStrudelLaneB,
    handleToggleStrudelRun,
    handleBounceStrudelToPad,
    handleExportStrudelToSeq,
  }
}
