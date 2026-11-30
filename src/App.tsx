import React, { useCallback, useEffect, useRef, useState } from 'react'
import {
  Play,
  Square,
  Grid2x2,
  AudioWaveform,
  ListMusic,
  SlidersHorizontal,
  Volume2,
  Bell,
  Hand,
  Sparkles,
  Usb,
  RotateCcw,
  Sliders,
  FolderDown,
  FolderUp,
} from 'lucide-react'
import {
  BANKS,
  NOTES_ORDER,
  PAD_COLORS,
  PAD_KEYS,
  type AppMode,
  type BankId,
  type MixerChannelId,
  type MixerChannelState,
  type MixerState,
  type PadData,
  type PatternData,
  type PerformFxId,
  type PerformFxState,
  type SynthParams,
} from './types/audio'
import { audioEngine } from './audio/engine'
import {
  audioBufferToWavBlob,
  detectTransients,
  extractPeaks,
  normalizeAudioBuffer,
  sliceAudioBuffer,
} from './audio/sampleUtils'
import {
  createEmptyPad,
  generateStarterKitA,
  hydratePadWithSample,
} from './audio/starterKits'
import { loadSamplePack, PACK_LABELS } from './audio/userSamplePacks'
import { SYNTH_PRESETS } from './audio/synthPresets'
import { compileStrudelPattern, STRUDEL_PRESETS } from './audio/strudelMini'
import {
  decodePatchFromUrl,
  encodePatchToShareUrl,
  exportPatchesJson,
  parseImportedPatchesJson,
  playPatchAudition,
  stopPatchAudition,
} from './audio/patchTools'
import { DEMO_BEATS, createEmptyPattern } from './audio/demoBeats'
import {
  clearAllCustomPadAudio,
  clearSessionState,
  deleteCustomPadAudio,
  exportKolaProjectFile,
  importKolaProjectFile,
  loadAllCustomPadAudio,
  loadSessionState,
  saveCustomPadAudio,
  saveSessionState,
  type SavedPadOverride,
} from './storage/projectStore'
import { SamplerView } from './components/SamplerView'
import { SynthView } from './components/SynthView'
import { SequencerView } from './components/SequencerView'
import { MixerView } from './components/MixerView'
import { PerformView } from './components/PerformView'
import { OledVisualizer } from './components/OledVisualizer'
import { MidiLearnModal, type MidiTargetId } from './components/MidiLearnModal'

const DEFAULT_MIXER_CHANNEL: MixerChannelState = {
  volume: 0,
  pan: 0,
  mute: false,
  solo: false,
  eqLow: 0,
  eqMid: 0,
  eqHigh: 0,
  reverbSend: 0,
  delaySend: 0,
}

const INITIAL_MIXER: MixerState = {
  A: { ...DEFAULT_MIXER_CHANNEL },
  B: { ...DEFAULT_MIXER_CHANNEL },
  C: { ...DEFAULT_MIXER_CHANNEL },
  D: { ...DEFAULT_MIXER_CHANNEL },
  synth: { ...DEFAULT_MIXER_CHANNEL },
}

const INITIAL_FX: PerformFxState = {
  stutter: { amount: 0, hold: false },
  crush: { amount: 0, hold: false },
  lpf: { amount: 0, hold: false },
  hpf: { amount: 0, hold: false },
  delay: { amount: 0, hold: false },
  reverb: { amount: 0, hold: false },
  vibrato: { amount: 0, hold: false },
  drive: { amount: 0, hold: false },
}

const SYNTH_KEY_MAP = ['a', 'w', 's', 'e', 'd', 'f', 't', 'g', 'y', 'h', 'u', 'j', 'k']

function buildInitialPads(): PadData[] {
  const all: PadData[] = []
  BANKS.forEach((bank) => {
    for (let i = 0; i < 16; i++) {
      all.push(createEmptyPad(bank, i))
    }
  })
  return all
}

function buildInitialPatterns(): PatternData[] {
  const pats: PatternData[] = []
  for (let i = 0; i < 8; i++) {
    if (i < DEMO_BEATS.length) {
      pats.push(structuredClone(DEMO_BEATS[i].pattern))
    } else {
      pats.push(createEmptyPattern(i))
    }
  }
  return pats
}

export function App() {
  const initialSaved = useRef(loadSessionState())
  const [mode, setMode] = useState<AppMode>('sample')
  const [audioStarted, setAudioStarted] = useState(false)
  const [kitLoaded, setKitLoaded] = useState(false)

  // Sampler State
  const [activeBank, setActiveBank] = useState<BankId>('A')
  const [pads, setPads] = useState<PadData[]>(() => buildInitialPads())
  const [selectedPadId, setSelectedPadId] = useState<string>('A0')
  const [playheads, setPlayheads] = useState<Record<string, number>>({})
  const [triggeredPadIds, setTriggeredPadIds] = useState<Record<string, boolean>>({})

  // Synth State (restore saved patch or default to Juno-106 Brass Pad)
  const [synthParams, setSynthParams] = useState<SynthParams>(() => {
    const defaultPatch =
      SYNTH_PRESETS.find((p) => p.presetName === 'Juno-106 Brass Pad') ?? SYNTH_PRESETS[0]
    if (initialSaved.current?.synthParams) {
      return { ...defaultPatch, ...initialSaved.current.synthParams }
    }
    return { ...defaultPatch }
  })
  const [morphAmount, setMorphAmount] = useState<number>(0)
  const [userPresets, setUserPresets] = useState<SynthParams[]>(() => {
    try {
      const saved = localStorage.getItem('kola-tone-user-patches-v1')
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
      const raw = localStorage.getItem('kola-tone-fav-patches-v1')
      return raw ? new Set(JSON.parse(raw) as string[]) : new Set(['Juno-106 Brass Pad', 'TB-303 Acid Squelch', 'Lo-Fi Rhodes'])
    } catch {
      return new Set(['Juno-106 Brass Pad', 'TB-303 Acid Squelch', 'Lo-Fi Rhodes'])
    }
  })
  const [auditioningName, setAuditioningName] = useState<string | null>(null)
  const [activeNotes, setActiveNotes] = useState<Set<string>>(() => new Set())
  const [captureTargetPadId, setCaptureTargetPadId] = useState<string>('D12')

  // Strudel Multi-Lane Live Coding State (Lane A + Lane B)
  const [strudelCode, setStrudelCode] = useState<string>(
    () => initialSaved.current?.strudelCode ?? STRUDEL_PRESETS[0].code
  )
  const [strudelCodeB, setStrudelCodeB] = useState<string>(
    () => initialSaved.current?.strudelCodeB ?? STRUDEL_PRESETS[1].code
  )
  const [strudelEnabledA, setStrudelEnabledA] = useState<boolean>(true)
  const [strudelEnabledB, setStrudelEnabledB] = useState<boolean>(
    () => initialSaved.current?.strudelEnabledB ?? false
  )
  const [isStrudelRunning, setIsStrudelRunning] = useState<boolean>(false)
  const [strudelStep, setStrudelStep] = useState<number>(0)

  // Bus Mixer State
  const [mixer, setMixer] = useState<MixerState>(
    () => initialSaved.current?.mixer ?? structuredClone(INITIAL_MIXER)
  )
  const projectImportRef = useRef<HTMLInputElement | null>(null)

  // Sequencer, Song Chain & Transport State
  const [patterns, setPatterns] = useState<PatternData[]>(
    () => initialSaved.current?.patterns ?? buildInitialPatterns()
  )
  const [activePatternIndex, setActivePatternIndex] = useState<number>(
    () => initialSaved.current?.activePatternIndex ?? 0
  )
  const [songModeEnabled, setSongModeEnabled] = useState<boolean>(
    () => initialSaved.current?.songModeEnabled ?? false
  )
  const [songChain, setSongChain] = useState<number[]>(
    () => initialSaved.current?.songChain ?? [0, 0, 1, 2]
  )
  const [songChainIndex, setSongChainIndex] = useState<number>(0)
  const [isExportingWav, setIsExportingWav] = useState<boolean>(false)
  const [isPlaying, setIsPlaying] = useState<boolean>(false)
  const [currentStep, setCurrentStep] = useState<number>(0)
  const [bpm, setBpm] = useState<number>(() => initialSaved.current?.bpm ?? 92)
  const [swing, setSwing] = useState<number>(() => initialSaved.current?.swing ?? 0.28)
  const [metronome, setMetronome] = useState<boolean>(false)
  const [isOverdubRec, setIsOverdubRec] = useState<boolean>(false)
  const [masterVol, setMasterVol] = useState<number>(0)

  // Hardware MIDI Learn State
  const [midiModalOpen, setMidiModalOpen] = useState<boolean>(false)
  const [midiDevices, setMidiDevices] = useState<string[]>([])
  const [midiMappings, setMidiMappings] = useState<Partial<Record<MidiTargetId, number>>>(() => {
    try {
      const raw = localStorage.getItem('kola-tone-midi-cc-v1')
      return raw ? (JSON.parse(raw) as Partial<Record<MidiTargetId, number>>) : {}
    } catch {
      return {}
    }
  })
  const [learningTarget, setLearningTarget] = useState<MidiTargetId | null>(null)
  const [lastCcEvent, setLastCcEvent] = useState<{ cc: number; value: number } | null>(null)

  // Perform FX State
  const [fxState, setFxState] = useState<PerformFxState>(INITIAL_FX)
  const [resampleTargetPadId, setResampleTargetPadId] = useState<string>('D13')

  // Recording state (mic / resample / synth-to-pad)
  const [recordingState, setRecordingState] = useState<{
    mode: 'idle' | 'mic' | 'resample' | 'synth'
    targetPadId: string | null
  }>({ mode: 'idle', targetPadId: null })

  // Toast feedback
  const [toast, setToast] = useState<string | null>(null)
  const toastTimer = useRef<number | null>(null)
  const tapTimesRef = useRef<number[]>([])

  // Latest refs for Transport callbacks (avoid stale closures)
  const padsRef = useRef(pads)
  padsRef.current = pads
  const patternsRef = useRef(patterns)
  patternsRef.current = patterns
  const activePatternIdxRef = useRef(activePatternIndex)
  activePatternIdxRef.current = activePatternIndex
  const currentStepRef = useRef(currentStep)
  currentStepRef.current = currentStep
  const isPlayingRef = useRef(isPlaying)
  isPlayingRef.current = isPlaying
  const isOverdubRef = useRef(isOverdubRec)
  isOverdubRef.current = isOverdubRec
  const synthParamsRef = useRef(synthParams)
  synthParamsRef.current = synthParams
  const songModeRef = useRef(songModeEnabled)
  songModeRef.current = songModeEnabled
  const songChainRef = useRef(songChain)
  songChainRef.current = songChain
  const songChainIdxRef = useRef(songChainIndex)
  songChainIdxRef.current = songChainIndex
  const midiMappingsRef = useRef(midiMappings)
  midiMappingsRef.current = midiMappings
  const learningTargetRef = useRef(learningTarget)
  learningTargetRef.current = learningTarget

  const showToast = useCallback((msg: string) => {
    setToast(msg)
    if (toastTimer.current) window.clearTimeout(toastTimer.current)
    toastTimer.current = window.setTimeout(() => setToast(null), 3200)
  }, [])

  const bootAudio = useCallback(async () => {
    if (!audioEngine.isReady()) {
      await audioEngine.ensureStarted(synthParamsRef.current)
      audioEngine.applyPerformFx(fxState)
      audioEngine.applyMixerState(mixer)
      audioEngine.setMasterVolume(masterVol)
      setAudioStarted(true)
    }
  }, [fxState, mixer, masterVol])

  // Load shared SynthLib patch from ?patch=... URL parameter on startup
  useEffect(() => {
    const shared = decodePatchFromUrl()
    if (shared) {
      setSynthParams(shared)
      setMode('synth')
      showToast(`Loaded shared SynthLib patch: "${shared.presetName}"`)
    }
  }, [showToast])

  // Load user's curated audio packs + restore saved custom IndexedDB pads & pad settings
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

      // Decode any persisted custom user recordings/imports from IndexedDB
      const decodedCustom = new Map<string, { name: string; color: string; buffer: AudioBuffer }>()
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

      const savedOverrides = initialSaved.current?.padOverrides ?? {}

      setPads((prev) =>
        prev.map((pad) => {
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
      )
      setKitLoaded(true)
    }
    loadInitialKits()
    return () => {
      cancelled = true
    }
  }, [])

  // Auto-save beat session to localStorage (debounced 800ms) once kits are loaded
  useEffect(() => {
    if (!kitLoaded) return
    const timer = window.setTimeout(() => {
      const padOverrides: Record<string, SavedPadOverride> = {}
      pads.forEach((p) => {
        if (!p.hasSample) return
        padOverrides[p.id] = {
          id: p.id,
          name: p.name,
          color: p.color,
          trimStart: p.trimStart,
          trimEnd: p.trimEnd,
          pitch: p.pitch,
          volume: p.volume,
          pan: p.pan,
          tone: p.tone,
          attack: p.attack,
          release: p.release,
          reverse: p.reverse,
          playMode: p.playMode,
          chokeGroup: p.chokeGroup,
          bpmSync: p.bpmSync,
          originalBpm: p.originalBpm,
        }
      })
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
        padOverrides,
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

  // Sync transport parameters whenever bpm/swing/patternLength/metronome changes
  useEffect(() => {
    const len = patterns[activePatternIndex]?.length ?? 16
    audioEngine.setTransportConfig(bpm, swing, len, metronome)
  }, [bpm, swing, patterns, activePatternIndex, metronome])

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

  // Sync Mixer Buses & Aux Sends
  useEffect(() => {
    if (audioEngine.isReady()) {
      audioEngine.applyMixerState(mixer)
    }
  }, [mixer])

  // Sync synth parameters
  useEffect(() => {
    if (audioEngine.isReady()) {
      audioEngine.applySynthParams(synthParams)
    }
  }, [synthParams])

  // Sync Perform FX
  useEffect(() => {
    if (audioEngine.isReady()) {
      audioEngine.applyPerformFx(fxState)
    }
  }, [fxState])

  // Sync master volume
  useEffect(() => {
    if (audioEngine.isReady()) {
      audioEngine.setMasterVolume(masterVol)
    }
  }, [masterVol])

  // 60fps Playhead animation polling
  useEffect(() => {
    let rafId = 0
    const loop = () => {
      const heads = audioEngine.getActivePlayheads()
      if (heads.length > 0) {
        const map: Record<string, number> = {}
        heads.forEach((h) => {
          map[h.padId] = h.progress
        })
        setPlayheads(map)
      } else {
        setPlayheads((prev) => (Object.keys(prev).length > 0 ? {} : prev))
      }
      rafId = requestAnimationFrame(loop)
    }
    rafId = requestAnimationFrame(loop)
    return () => cancelAnimationFrame(rafId)
  }, [])

  const flashPad = useCallback((padId: string) => {
    setTriggeredPadIds((prev) => ({ ...prev, [padId]: true }))
    window.setTimeout(() => {
      setTriggeredPadIds((prev) => {
        if (!prev[padId]) return prev
        const next = { ...prev }
        delete next[padId]
        return next
      })
    }, 130)
  }, [])

  // Assign a new AudioBuffer to a pad cleanly and persist custom audio in IndexedDB
  const assignBufferToPad = useCallback(
    (padId: string, buffer: AudioBuffer, name: string, color?: string) => {
      audioEngine.setPadBuffer(padId, buffer)
      const peaks = extractPeaks(buffer, 96)
      const upperName = name.toUpperCase().slice(0, 18)
      const padColor = color ?? '#FFB020'
      setPads((prev) =>
        prev.map((p) =>
          p.id === padId
            ? {
                ...p,
                name: upperName,
                color: color ?? p.color,
                hasSample: true,
                duration: buffer.duration,
                trimStart: 0,
                trimEnd: 1,
                pitch: 0,
                reverse: false,
                peaks,
              }
            : p
        )
      )
      setSelectedPadId(padId)
      const wavBlob = audioBufferToWavBlob(buffer)
      void saveCustomPadAudio({ padId, name: upperName, color: padColor, wavBlob })
    },
    []
  )

  const handleSendPadToSynth = useCallback(
    (pad: PadData) => {
      if (!pad.hasSample) return
      setSynthParams((prev) => ({
        ...prev,
        presetName: `SAMPLE: ${pad.name}`,
        synthModel: 'OP-1 Field',
        engine: 'sampler',
        samplePadId: pad.id,
        sampleRootNote: 'C3',
        sampleStart: pad.trimStart,
        sampleLoop: pad.playMode === 'loop',
        sampleReverse: pad.reverse,
        detune: 0,
      }))
      setMode('synth')
      showToast(`Loaded "${pad.name}" (${pad.id}) into OP-1 Sample-Synth!`)
    },
    [showToast]
  )

  // Trigger pad (with optional live overdub into sequencer!)
  const handlePadDown = useCallback(
    async (pad: PadData, pitchOffset = 0) => {
      await bootAudio()
      if (!pad.hasSample) return
      audioEngine.triggerPad(pad, { velocity: 1, pitchOffset })
      flashPad(pad.id)

      if (isPlayingRef.current && isOverdubRef.current) {
        const step = currentStepRef.current
        const patIdx = activePatternIdxRef.current
        setPatterns((prev) =>
          prev.map((pat, i) => {
            if (i !== patIdx) return pat
            const existing = pat.padSteps[pad.id]
              ? [...pat.padSteps[pad.id]]
              : Array.from({ length: pat.length }, () => ({
                  active: false,
                  velocity: 0.88,
                  pitchOffset: 0,
                }))
            if (step < existing.length) {
              existing[step] = { active: true, velocity: 0.95, pitchOffset }
            }
            return {
              ...pat,
              padSteps: { ...pat.padSteps, [pad.id]: existing },
            }
          })
        )
      }
    },
    [bootAudio, flashPad]
  )

  const handlePadUp = useCallback((pad: PadData) => {
    audioEngine.releasePad(pad)
  }, [])

  const handleUpdatePad = useCallback((padId: string, patch: Partial<PadData>) => {
    setPads((prev) => prev.map((p) => (p.id === padId ? { ...p, ...patch } : p)))
  }, [])

  // Auto-Chop sample across consecutive pads (Koala Samurai style!)
  const handleAutoChop = useCallback(
    async (padId: string, slices: number) => {
      await bootAudio()
      const buf = audioEngine.getPadBuffer(padId)
      const sourcePad = padsRef.current.find((p) => p.id === padId)
      if (!buf || !sourcePad) return

      const ctx = audioEngine.getRawContext()
      const cropped = sliceAudioBuffer(ctx, buf, sourcePad.trimStart, sourcePad.trimEnd)
      const boundaries = detectTransients(cropped, slices)
      const count = boundaries.length

      // Place 4-slice chops into open scratch row D12-D15, and 8-slice chops into D8-D15
      const targetBank: BankId = 'D'
      const startSlot = count <= 4 ? 12 : count <= 8 ? 8 : 0

      const updatedPads: { id: string; buf: AudioBuffer; name: string; color: string }[] = []
      for (let i = 0; i < count; i++) {
        const startRatio = boundaries[i]
        const endRatio = i < count - 1 ? boundaries[i + 1] : 1
        const sliceBuf = sliceAudioBuffer(ctx, cropped, startRatio, endRatio)
        const targetIndex = (startSlot + i) % 16
        const targetId = `${targetBank}${targetIndex}`
        audioEngine.setPadBuffer(targetId, sliceBuf)
        updatedPads.push({
          id: targetId,
          buf: sliceBuf,
          name: `${sourcePad.name.slice(0, 8)} #${i + 1}`,
          color: PAD_COLORS[targetIndex % PAD_COLORS.length],
        })
      }

      setPads((prev) =>
        prev.map((p) => {
          const hit = updatedPads.find((u) => u.id === p.id)
          if (!hit) return p
          return {
            ...p,
            name: hit.name,
            color: hit.color,
            hasSample: true,
            duration: hit.buf.duration,
            trimStart: 0,
            trimEnd: 1,
            pitch: 0,
            reverse: false,
            playMode: 'oneshot',
            chokeGroup: 4,
            peaks: extractPeaks(hit.buf, 96),
          }
        })
      )

      setActiveBank(targetBank)
      setSelectedPadId(`${targetBank}${startSlot}`)
      showToast(`Auto-chopped "${sourcePad.name}" into ${count} pads (${targetBank}${startSlot + 1}–${targetBank}${startSlot + count}, Choke 4)`)
    },
    [bootAudio, showToast]
  )

  const handleCropTrim = useCallback(
    async (padId: string) => {
      await bootAudio()
      const buf = audioEngine.getPadBuffer(padId)
      const pad = padsRef.current.find((p) => p.id === padId)
      if (!buf || !pad) return
      const sliced = sliceAudioBuffer(audioEngine.getRawContext(), buf, pad.trimStart, pad.trimEnd)
      assignBufferToPad(padId, sliced, pad.name)
      showToast(`Cropped ${pad.name} to ${sliced.duration.toFixed(2)}s`)
    },
    [bootAudio, assignBufferToPad, showToast]
  )

  const handleNormalize = useCallback(
    async (padId: string) => {
      await bootAudio()
      const buf = audioEngine.getPadBuffer(padId)
      const pad = padsRef.current.find((p) => p.id === padId)
      if (!buf || !pad) return
      const norm = normalizeAudioBuffer(audioEngine.getRawContext(), buf)
      assignBufferToPad(padId, norm, pad.name)
      showToast(`Normalized ${pad.name} to -0.5 dB`)
    },
    [bootAudio, assignBufferToPad, showToast]
  )

  const handleExportWav = useCallback(
    (padId: string) => {
      const buf = audioEngine.getPadBuffer(padId)
      const pad = padsRef.current.find((p) => p.id === padId)
      if (!buf || !pad) return
      const blob = audioBufferToWavBlob(buf)
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = `${pad.name.toLowerCase().replace(/[^a-z0-9]+/g, '_')}.wav`
      a.click()
      URL.revokeObjectURL(url)
      showToast(`Exported ${pad.name}.wav`)
    },
    [showToast]
  )

  const handleClearPad = useCallback(
    (padId: string) => {
      audioEngine.setPadBuffer(padId, null)
      void deleteCustomPadAudio(padId)
      setPads((prev) =>
        prev.map((p) => (p.id === padId ? createEmptyPad(p.bank, p.index) : p))
      )
      showToast(`Cleared pad ${padId}`)
    },
    [showToast]
  )

  const handleImportAudioFile = useCallback(
    async (padId: string, file: File) => {
      try {
        await bootAudio()
        const buf = await audioEngine.decodeFileToBuffer(file)
        const cleanName = file.name.replace(/\.[^.]+$/, '')
        assignBufferToPad(padId, buf, cleanName)
        showToast(`Loaded "${cleanName}" onto pad ${padId}`)
      } catch {
        showToast('Could not decode audio file. Try WAV, MP3, or OGG.')
      }
    },
    [bootAudio, assignBufferToPad, showToast]
  )

  const handleToggleMicRecord = useCallback(
    async (targetPadId: string) => {
      await bootAudio()
      if (recordingState.mode === 'mic') {
        const buf = await audioEngine.stopMicRecord()
        const dest = recordingState.targetPadId ?? targetPadId
        setRecordingState({ mode: 'idle', targetPadId: null })
        if (buf) {
          const norm = normalizeAudioBuffer(audioEngine.getRawContext(), buf)
          assignBufferToPad(dest, norm, `MIC ${dest}`, '#FF4D2E')
          showToast(`Recorded mic clip (${norm.duration.toFixed(2)}s) to pad ${dest}`)
        }
      } else {
        try {
          await audioEngine.startMicRecord()
          setRecordingState({ mode: 'mic', targetPadId })
          showToast(`Recording microphone into pad ${targetPadId}... Tap STOP when done`)
        } catch {
          showToast('Microphone access denied or unavailable.')
        }
      }
    },
    [bootAudio, recordingState, assignBufferToPad, showToast]
  )

  const handleToggleResample = useCallback(
    async (targetPadId: string) => {
      await bootAudio()
      if (recordingState.mode === 'resample') {
        const buf = await audioEngine.stopResample('master')
        const dest = recordingState.targetPadId ?? targetPadId
        setRecordingState({ mode: 'idle', targetPadId: null })
        if (buf) {
          const norm = normalizeAudioBuffer(audioEngine.getRawContext(), buf)
          assignBufferToPad(dest, norm, `RESAMP ${dest}`, '#3B82F6')
          showToast(`Resampled master (${norm.duration.toFixed(2)}s) into pad ${dest}`)
        }
      } else {
        await audioEngine.startResample('master')
        setRecordingState({ mode: 'resample', targetPadId })
        showToast(`Resampling master output into pad ${targetPadId}...`)
      }
    },
    [bootAudio, recordingState, assignBufferToPad, showToast]
  )

  // Synth note triggers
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

  // Synth -> Koala Pad Recording Bridge
  const handleToggleSynthRecordToPad = useCallback(async () => {
    await bootAudio()
    if (recordingState.mode === 'synth') {
      const buf = await audioEngine.stopResample('synth')
      const dest = recordingState.targetPadId ?? captureTargetPadId
      setRecordingState({ mode: 'idle', targetPadId: null })
      if (buf) {
        const norm = normalizeAudioBuffer(audioEngine.getRawContext(), buf)
        assignBufferToPad(dest, norm, synthParamsRef.current.presetName.slice(0, 12), '#FFB020')
        showToast(`Sampled Tone.js Synth to pad ${dest} — switch to SAMPLE to chop it!`)
      }
    } else {
      await audioEngine.startResample('synth')
      setRecordingState({ mode: 'synth', targetPadId: captureTargetPadId })
      showToast(`Recording Tone.js Synth to pad ${captureTargetPadId}... Play keys then tap STOP`)
    }
  }, [bootAudio, recordingState, captureTargetPadId, assignBufferToPad, showToast])

  // Instant 1-Click Bounce Synth Chord -> Pad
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
    const chordNotes = p.engine === 'mono' ? [noteAt(0)] : [noteAt(0), noteAt(3), noteAt(7), noteAt(10)]

    setRecordingState({ mode: 'synth', targetPadId: dest })
    await audioEngine.startResample('synth')
    chordNotes.forEach((n) => audioEngine.triggerSynthAttackRelease(n, '2n', undefined, 0.88))

    window.setTimeout(async () => {
      const buf = await audioEngine.stopResample('synth')
      setRecordingState({ mode: 'idle', targetPadId: null })
      if (buf) {
        const norm = normalizeAudioBuffer(audioEngine.getRawContext(), buf)
        assignBufferToPad(dest, norm, `${p.presetName.slice(0, 9)} ${p.rootNote}`, '#FFB020')
        showToast(`Bounced Tone.js "${p.presetName}" chord to pad ${dest}!`)
      }
    }, 1350)
  }, [bootAudio, captureTargetPadId, assignBufferToPad, showToast])

  // Save Custom Patch to Browser SynthLib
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
          localStorage.setItem('kola-tone-user-patches-v1', JSON.stringify(next))
        } catch {
          // ignore storage quota
        }
        return next
      })
      setSynthParams(savedPatch)
      showToast(`Saved "${name}" to SynthLib`)
    },
    [showToast]
  )

  const handleDeleteUserPreset = useCallback(
    (name: string) => {
      setUserPresets((prev) => {
        const next = prev.filter((p) => p.presetName !== name)
        try {
          localStorage.setItem('kola-tone-user-patches-v1', JSON.stringify(next))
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
        localStorage.setItem('kola-tone-fav-patches-v1', JSON.stringify([...next]))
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
      showToast(`Copied shareable SynthLib link for "${synthParamsRef.current.presetName}"!`)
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
            localStorage.setItem('kola-tone-user-patches-v1', JSON.stringify(next))
          } catch {
            // ignore
          }
          return next
        })
        setSynthParams(imported[0])
        showToast(`Imported ${imported.length} SynthLib patch${imported.length === 1 ? '' : 'es'}!`)
      } catch {
        showToast('Could not parse JSON patch file.')
      }
    },
    [showToast]
  )

  // Strudel Multi-Lane Live Coding Run / Stop & 1-Bar Bounce to Pad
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
        (step) => {
          setStrudelStep(step)
        },
        strudelCodeB,
        strudelEnabledA,
        strudelEnabledB
      )
    }
  }, [bootAudio, isStrudelRunning, strudelCode, strudelCodeB, strudelEnabledA, strudelEnabledB, bpm])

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
        setPads((prev) => prev.map((p) => (p.id === dest ? { ...p, playMode: 'loop' } : p)))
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
    assignBufferToPad,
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

    setPatterns((prev) =>
      prev.map((pat, i) =>
        i === activePatternIndex ? { ...pat, synthNotes: events } : pat
      )
    )
    setMode('sequence')
    showToast(`Exported ${events.length} Strudel note${events.length === 1 ? '' : 's'} into Pattern P${activePatternIndex + 1} Synth Roll!`)
  }, [strudelCode, strudelCodeB, strudelEnabledA, strudelEnabledB, activePatternIndex, showToast])

  // 1-Click Bounce 6 Diatonic Chords -> Pads D10..D15 (D11-D16)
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
      notesToPlay.forEach((n) => audioEngine.triggerSynthAttackRelease(n, '4n.', undefined, 0.86))
      await new Promise((r) => window.setTimeout(r, 950))
      const buf = await audioEngine.stopResample('synth')
      if (buf) {
        const norm = normalizeAudioBuffer(audioEngine.getRawContext(), buf)
        assignBufferToPad(dest, norm, `${p.presetName.slice(0, 6)} ${ch.label}`, PAD_COLORS[(10 + i) % 16])
        setPads((prev) =>
          prev.map((pad) => (pad.id === dest ? { ...pad, chokeGroup: 3, playMode: 'oneshot' } : pad))
        )
      }
    }
    setRecordingState({ mode: 'idle', targetPadId: null })
    setActiveBank('D')
    setMode('sample')
    showToast(`Bounced 6-chord bank into Bank D (D11–D16, Choke 3)!`)
  }, [bootAudio, assignBufferToPad, showToast])

  // Transport Play / Stop (with Song Chain auto-advance)
  const togglePlay = useCallback(async () => {
    await bootAudio()
    if (isPlayingRef.current) {
      audioEngine.stopSequencer()
      setIsPlaying(false)
      setCurrentStep(0)
      setSongChainIndex(0)
    } else {
      let startPatIdx = activePatternIdxRef.current
      if (songModeRef.current && songChainRef.current.length > 0) {
        startPatIdx = songChainRef.current[0]
        setSongChainIndex(0)
        songChainIdxRef.current = 0
        setActivePatternIndex(startPatIdx)
        activePatternIdxRef.current = startPatIdx
      }
      const pat = patternsRef.current[startPatIdx]
      audioEngine.setTransportConfig(bpm, swing, pat.length, metronome)
      setIsPlaying(true)
      audioEngine.startSequencer((step, time) => {
        setCurrentStep(step)
        const activePat = patternsRef.current[activePatternIdxRef.current]
        if (!activePat) return

        // Trigger pads
        const allPads = padsRef.current
        Object.entries(activePat.padSteps).forEach(([padId, steps]) => {
          const cell = steps[step]
          if (cell?.active) {
            const pad = allPads.find((p) => p.id === padId)
            if (pad?.hasSample) {
              audioEngine.triggerPad(pad, {
                velocity: cell.velocity,
                pitchOffset: cell.pitchOffset,
                time,
              })
              flashPad(padId)
            }
          }
        })

        // Trigger Tone.js Synth events
        activePat.synthNotes.forEach((ev) => {
          if (ev.step === step) {
            const dur16 = Math.max(1, ev.durationSteps)
            const secPer16 = 60 / (bpm || 92) / 4
            audioEngine.triggerSynthAttackRelease(ev.note, dur16 * secPer16 * 0.92, time, ev.velocity)
          }
        })

        // Advance Song Chain at end of pattern
        if (songModeRef.current && songChainRef.current.length > 0 && step === activePat.length - 1) {
          const nextChainIdx = (songChainIdxRef.current + 1) % songChainRef.current.length
          const nextPatIdx = songChainRef.current[nextChainIdx]
          songChainIdxRef.current = nextChainIdx
          activePatternIdxRef.current = nextPatIdx
          setSongChainIndex(nextChainIdx)
          setActivePatternIndex(nextPatIdx)
        }
      })
    }
  }, [bootAudio, bpm, swing, metronome, flashPad])

  // 1-Click Master Beat WAV Export (1 / 2 / 4 bars of Sampler + Synth + Perform FX)
  const handleExportMasterWav = useCallback(
    async (bars: 1 | 2 | 4) => {
      if (isExportingWav) return
      await bootAudio()
      setIsExportingWav(true)
      const wasPlaying = isPlayingRef.current
      const durationMs = Math.round(bars * (60 / Math.max(40, bpm)) * 4 * 1000)

      showToast(`Recording ${bars}-bar master mix (${(durationMs / 1000).toFixed(1)}s)...`)
      await audioEngine.startResample('master')
      if (!wasPlaying) {
        await togglePlay()
      }

      window.setTimeout(async () => {
        if (!wasPlaying && isPlayingRef.current) {
          audioEngine.stopSequencer()
          setIsPlaying(false)
          setCurrentStep(0)
        }
        const buf = await audioEngine.stopResample('master')
        setIsExportingWav(false)
        if (buf) {
          const norm = normalizeAudioBuffer(audioEngine.getRawContext(), buf)
          const blob = audioBufferToWavBlob(norm)
          const url = URL.createObjectURL(blob)
          const a = document.createElement('a')
          a.href = url
          a.download = `kola-tone-beat-${bpm}bpm-${bars}bars.wav`
          a.click()
          URL.revokeObjectURL(url)
          showToast(`Exported kola-tone-beat-${bpm}bpm-${bars}bars.wav!`)
        } else {
          showToast('Export produced empty audio — make sure pattern has active steps.')
        }
      }, durationMs + 120)
    },
    [isExportingWav, bootAudio, bpm, togglePlay, showToast]
  )

  const handleResetProject = useCallback(async () => {
    if (!window.confirm('Reset project session, patterns, and custom recorded pads back to factory defaults?')) {
      return
    }
    clearSessionState()
    await clearAllCustomPadAudio()
    window.location.reload()
  }, [])

  const handleExportKolaProject = useCallback(async () => {
    const padOverrides: Record<string, SavedPadOverride> = {}
    padsRef.current.forEach((p) => {
      if (!p.hasSample) return
      padOverrides[p.id] = {
        id: p.id,
        name: p.name,
        color: p.color,
        trimStart: p.trimStart,
        trimEnd: p.trimEnd,
        pitch: p.pitch,
        volume: p.volume,
        pan: p.pan,
        tone: p.tone,
        attack: p.attack,
        release: p.release,
        reverse: p.reverse,
        playMode: p.playMode,
        chokeGroup: p.chokeGroup,
        bpmSync: p.bpmSync,
        originalBpm: p.originalBpm,
      }
    })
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
      padOverrides,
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

  // Load Demo Beat (sets BPM, swing, synth preset, pattern, and starts playback!)
  const handleLoadDemoBeat = useCallback(
    async (demoIndex: number) => {
      await bootAudio()
      const demo = DEMO_BEATS[demoIndex]
      if (!demo) return
      setBpm(demo.bpm)
      setSwing(demo.swing)
      const matchedPreset =
        SYNTH_PRESETS.find((p) => p.presetName === demo.synthPresetName) ?? SYNTH_PRESETS[0]
      setSynthParams({ ...matchedPreset })
      setPatterns((prev) =>
        prev.map((p, i) => (i === demoIndex ? structuredClone(demo.pattern) : p))
      )
      setActivePatternIndex(demoIndex)
      showToast(`Loaded "${demo.name}" (${demo.bpm} BPM + ${matchedPreset.presetName})`)
    },
    [bootAudio, showToast]
  )

  const handleLoadKit = useCallback(
    async (kit: 'ep40' | 'aeoner' | 'snapspack' | 'dub' | 'synth') => {
      await bootAudio()
      const bankMap: Record<'ep40' | 'aeoner' | 'snapspack' | 'dub' | 'synth', BankId> = {
        ep40: 'A',
        aeoner: 'B',
        snapspack: 'C',
        dub: 'D',
        synth: 'D',
      }
      const targetBank = bankMap[kit]
      const samples =
        kit === 'synth' ? await generateStarterKitA() : await loadSamplePack(kit)
      samples.forEach((s) => audioEngine.setPadBuffer(`${targetBank}${s.padIndex}`, s.buffer))
      setPads((prev) =>
        prev.map((pad) => {
          if (pad.bank !== targetBank) return pad
          const match = samples.find((s) => s.padIndex === pad.index)
          return match ? hydratePadWithSample(pad, match) : createEmptyPad(pad.bank, pad.index)
        })
      )
      setActiveBank(targetBank)
      setSelectedPadId(`${targetBank}0`)
      const label = kit === 'synth' ? 'Synthesized Boom Bap Kit' : PACK_LABELS[kit]
      showToast(`Loaded ${label} into Bank ${targetBank}`)
    },
    [bootAudio, showToast]
  )

  // Tap Tempo
  const handleTapTempo = () => {
    const now = performance.now()
    const recent = tapTimesRef.current.filter((t) => now - t < 2400)
    recent.push(now)
    tapTimesRef.current = recent.slice(-5)
    if (recent.length >= 2) {
      let sum = 0
      for (let i = 1; i < recent.length; i++) sum += recent[i] - recent[i - 1]
      const avgMs = sum / (recent.length - 1)
      const calcBpm = Math.round(Math.max(40, Math.min(220, 60000 / avgMs)))
      setBpm(calcBpm)
    }
  }

  // Sequencer step edits (with per-step velocity & note gate duration)
  const handleTogglePadStep = (padId: string, step: number, velocity = 0.88) => {
    setPatterns((prev) =>
      prev.map((pat, i) => {
        if (i !== activePatternIndex) return pat
        const existing = pat.padSteps[padId]
          ? [...pat.padSteps[padId]]
          : Array.from({ length: pat.length }, () => ({
              active: false,
              velocity: 0.85,
              pitchOffset: 0,
            }))
        while (existing.length < pat.length) {
          existing.push({ active: false, velocity: 0.85, pitchOffset: 0 })
        }
        const wasActive = existing[step].active
        existing[step] = {
          ...existing[step],
          active: !wasActive,
          velocity: !wasActive ? velocity : existing[step].velocity,
        }
        return { ...pat, padSteps: { ...pat.padSteps, [padId]: existing } }
      })
    )
  }

  const handleToggleSynthNote = (
    step: number,
    note: string,
    durationSteps = 2,
    velocity = 0.88
  ) => {
    setPatterns((prev) =>
      prev.map((pat, i) => {
        if (i !== activePatternIndex) return pat
        const exists = pat.synthNotes.some((ev) => ev.step === step && ev.note === note)
        if (exists) {
          return {
            ...pat,
            synthNotes: pat.synthNotes.filter((ev) => !(ev.step === step && ev.note === note)),
          }
        }
        return {
          ...pat,
          synthNotes: [
            ...pat.synthNotes,
            {
              id: `${step}-${note}-${Date.now()}`,
              step,
              note,
              durationSteps,
              velocity,
            },
          ],
        }
      })
    )
  }

  const handleSetPatternLength = (length: 16 | 32) => {
    setPatterns((prev) =>
      prev.map((pat, i) => {
        if (i !== activePatternIndex) return pat
        const nextPadSteps: PatternData['padSteps'] = {}
        Object.entries(pat.padSteps).forEach(([k, arr]) => {
          const copy = arr.slice(0, length)
          while (copy.length < length) {
            copy.push({ active: false, velocity: 0.85, pitchOffset: 0 })
          }
          nextPadSteps[k] = copy
        })
        return {
          ...pat,
          length,
          padSteps: nextPadSteps,
          synthNotes: pat.synthNotes.filter((n) => n.step < length),
        }
      })
    )
  }

  const handleDoublePattern = () => {
    setPatterns((prev) =>
      prev.map((pat, i) => {
        if (i !== activePatternIndex) return pat
        if (pat.length === 32) return pat
        const nextPadSteps: PatternData['padSteps'] = {}
        Object.entries(pat.padSteps).forEach(([k, arr]) => {
          const half = arr.slice(0, 16)
          while (half.length < 16) half.push({ active: false, velocity: 0.85, pitchOffset: 0 })
          nextPadSteps[k] = [...half, ...half.map((c) => ({ ...c }))]
        })
        const doubledSynth = [
          ...pat.synthNotes,
          ...pat.synthNotes.map((ev) => ({
            ...ev,
            id: `${ev.id}-2x`,
            step: ev.step + 16,
          })),
        ]
        return { ...pat, length: 32, padSteps: nextPadSteps, synthNotes: doubledSynth }
      })
    )
    showToast('Doubled pattern to 32 steps')
  }

  // Keyboard shortcuts (Pads in Sample/Seq/Perform, Piano in Synth, Space for Play/Stop)
  useEffect(() => {
    const pressedKeys = new Set<string>()

    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null
      if (target && (target.tagName === 'INPUT' || target.tagName === 'SELECT' || target.tagName === 'TEXTAREA')) {
        return
      }
      if (e.repeat) return

      if (e.code === 'Space') {
        e.preventDefault()
        togglePlay()
        return
      }

      const keyLower = e.key.toLowerCase()
      const keyUpper = e.key.toUpperCase()

      if (mode === 'synth') {
        if (keyLower === 'z') {
          setSynthParams((p) => ({ ...p, octave: Math.max(1, p.octave - 1) }))
          return
        }
        if (keyLower === 'x') {
          setSynthParams((p) => ({ ...p, octave: Math.min(5, p.octave + 1) }))
          return
        }
        const idx = SYNTH_KEY_MAP.indexOf(keyLower)
        if (idx !== -1 && !pressedKeys.has(keyLower)) {
          pressedKeys.add(keyLower)
          const oct = synthParamsRef.current.octave + Math.floor(idx / 12)
          const note = `${NOTES_ORDER[idx % 12]}${oct}`
          handleSynthNoteOn(note)
        }
        return
      }

      // Sampler 4x4 pad keys
      const padIdx = PAD_KEYS.indexOf(keyUpper)
      if (padIdx !== -1 && !pressedKeys.has(keyUpper)) {
        pressedKeys.add(keyUpper)
        const pad = padsRef.current.find((p) => p.bank === activeBank && p.index === padIdx)
        if (pad) {
          setSelectedPadId(pad.id)
          handlePadDown(pad)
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
          handleSynthNoteOff(note)
        }
        return
      }

      const padIdx = PAD_KEYS.indexOf(keyUpper)
      if (padIdx !== -1) {
        pressedKeys.delete(keyUpper)
        const pad = padsRef.current.find((p) => p.bank === activeBank && p.index === padIdx)
        if (pad) handlePadUp(pad)
      }
    }

    window.addEventListener('keydown', onKeyDown)
    window.addEventListener('keyup', onKeyUp)
    return () => {
      window.removeEventListener('keydown', onKeyDown)
      window.removeEventListener('keyup', onKeyUp)
    }
  }, [mode, activeBank, togglePlay, handlePadDown, handlePadUp, handleSynthNoteOn, handleSynthNoteOff])

  // Optional Web MIDI controller support (Notes + Hardware MIDI Learn CC)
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

            // Control Change (CC) -> MIDI Learn & Live Parameter Control
            if (cmd === 0xb0) {
              const cc = data1
              const norm = data2 / 127
              setLastCcEvent({ cc, value: data2 })

              if (learningTargetRef.current) {
                const target = learningTargetRef.current
                setMidiMappings((prev) => {
                  const next = { ...prev, [target]: cc }
                  try {
                    localStorage.setItem('kola-tone-midi-cc-v1', JSON.stringify(next))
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
                    setSynthParams((p) => ({ ...p, filterCutoff: hz }))
                  } else if (target === 'resonance') {
                    setSynthParams((p) => ({ ...p, filterResonance: Number((0.5 + norm * 17.5).toFixed(1)) }))
                  } else if (target === 'drive') {
                    setSynthParams((p) => ({ ...p, drive: Number(norm.toFixed(2)) }))
                  } else if (target === 'morph') {
                    setMorphAmount(Number(norm.toFixed(2)))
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
                handleSynthNoteOn(`${n}${oct}`)
              } else {
                const padIdx = (data1 - 36) % 16
                if (padIdx >= 0) {
                  const pad = padsRef.current.find((p) => p.bank === activeBank && p.index === padIdx)
                  if (pad) handlePadDown(pad)
                }
              }
            } else if (cmd === 0x80 || (cmd === 0x90 && data2 === 0)) {
              if (mode === 'synth') {
                const n = NOTES_ORDER[data1 % 12]
                const oct = Math.floor(data1 / 12) - 1
                handleSynthNoteOff(`${n}${oct}`)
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
  }, [mode, activeBank, handlePadDown, handleSynthNoteOn, handleSynthNoteOff, showToast])

  const activeFxCount = Object.values(fxState).filter((f) => f.amount > 0.02).length

  return (
    <div className="hardware-chassis min-h-screen w-full text-[#F5F0E8]">
      <div className="mx-auto flex max-w-[1440px] flex-col gap-3.5 px-3 py-3 sm:px-5 sm:py-4">
        {/* TOP HARDWARE CONSOLE HEADER & TRANSPORT */}
        <header className="hardware-panel flex flex-wrap items-center justify-between gap-3 rounded-2xl px-3.5 py-2.5">
          {/* Brand Logo */}
          <div className="flex items-center gap-3">
            <div className="relative flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-[#FF4D2E] to-[#C82A11] shadow-[0_0_20px_rgba(255,77,46,0.35)]">
              <div className="grid grid-cols-2 gap-1">
                <span className="h-2 w-2 rounded-[2px] bg-[#F5F0E8]" />
                <span className="h-2 w-2 rounded-[2px] bg-[#F5F0E8]/60" />
                <span className="h-2 w-2 rounded-[2px] bg-[#F5F0E8]/60" />
                <span className="h-2 w-2 rounded-[2px] bg-[#FFB020]" />
              </div>
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-base font-extrabold tracking-tight text-[#F5F0E8]">
                  KOLA <span className="text-[#FF4D2E]">//</span> TONE
                </h1>
                <span
                  className={`h-2 w-2 rounded-full ${
                    audioStarted
                      ? 'bg-[#2CEAA3] shadow-[0_0_8px_#2CEAA3]'
                      : 'bg-[#FFB020]'
                  }`}
                  title={audioStarted ? 'Tone.js Audio Engine Active' : 'Tap any pad or Play to wake audio'}
                />
              </div>
              <p className="font-mono-tech text-[10px] tracking-widest text-[#9C9489] uppercase">
                SAMPLER + TONE.JS SYNTH
              </p>
            </div>
          </div>

          {/* Koala-inspired 5 Primary Workstation Tabs */}
          <nav className="flex flex-wrap items-center gap-1 rounded-xl bg-[#11100F] p-1 ring-1 ring-white/5">
            {(
              [
                { id: 'sample', label: 'SAMPLE', icon: Grid2x2, color: '#FF4D2E' },
                { id: 'synth', label: 'SYNTH', icon: AudioWaveform, color: '#FFB020' },
                { id: 'sequence', label: 'SEQUENCE', icon: ListMusic, color: '#2CEAA3' },
                { id: 'mix', label: 'MIX', icon: Sliders, color: '#A855F7' },
                { id: 'perform', label: 'PERFORM', icon: SlidersHorizontal, color: '#3B82F6' },
              ] as const
            ).map((tab) => {
              const Icon = tab.icon
              const active = mode === tab.id
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setMode(tab.id)}
                  className={`relative flex items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-extrabold tracking-wider transition ${
                    active
                      ? 'text-[#11100F] shadow-md'
                      : 'text-[#9C9489] hover:bg-white/5 hover:text-[#F5F0E8]'
                  }`}
                  style={active ? { backgroundColor: tab.color } : undefined}
                >
                  <Icon className="h-3.5 w-3.5" />
                  <span>{tab.label}</span>
                  {tab.id === 'perform' && activeFxCount > 0 && (
                    <span className="font-mono-tech ml-0.5 rounded-full bg-black/30 px-1.5 text-[9px] text-white">
                      {activeFxCount}
                    </span>
                  )}
                </button>
              )
            })}
          </nav>

          {/* Global Transport, BPM, Metronome, Mini Scope & Master Vol */}
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={togglePlay}
              disabled={!kitLoaded}
              className={`flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-extrabold tracking-wider shadow transition active:scale-95 ${
                isPlaying
                  ? 'bg-[#FF4D2E] text-white shadow-[0_0_16px_rgba(255,77,46,0.5)]'
                  : 'bg-[#2CEAA3] text-[#11100F] hover:bg-[#49f3b4]'
              }`}
              title="Play / Stop Sequencer (Spacebar)"
            >
              {isPlaying ? (
                <>
                  <Square className="h-3.5 w-3.5 fill-current" /> STOP
                </>
              ) : (
                <>
                  <Play className="h-3.5 w-3.5 fill-current" /> PLAY BEAT
                </>
              )}
            </button>

            {/* BPM Readout & Tap */}
            <div className="oled-screen flex items-center gap-1.5 rounded-xl px-2.5 py-1">
              <div className="flex flex-col leading-none">
                <span className="font-mono-tech text-[8px] text-[#69625A]">BPM</span>
                <input
                  type="number"
                  min={40}
                  max={220}
                  value={bpm}
                  onChange={(e) => setBpm(Math.max(40, Math.min(220, Number(e.target.value) || 92)))}
                  className="font-mono-tech w-11 bg-transparent text-sm font-bold text-[#FFB020] outline-none"
                />
              </div>
              <button
                type="button"
                onClick={handleTapTempo}
                className="font-mono-tech flex items-center gap-0.5 rounded bg-[#23201E] px-1.5 py-1 text-[9px] font-bold text-[#F5F0E8] hover:bg-[#342F2C]"
                title="Tap repeatedly to set tempo"
              >
                <Hand className="h-2.5 w-2.5 text-[#FFB020]" /> TAP
              </button>
            </div>

            <button
              type="button"
              onClick={() => setMetronome((m) => !m)}
              className={`rounded-xl p-2 transition ${
                metronome
                  ? 'bg-[#FFB020] text-[#11100F]'
                  : 'bg-[#252220] text-[#9C9489] hover:text-white'
              }`}
              title="Toggle Metronome Click"
            >
              <Bell className="h-4 w-4" />
            </button>

            <button
              type="button"
              onClick={() => setMidiModalOpen(true)}
              className={`font-mono-tech flex items-center gap-1 rounded-xl px-2.5 py-2 text-[10px] font-extrabold transition ${
                midiDevices.length > 0 || Object.keys(midiMappings).length > 0
                  ? 'bg-[#2CEAA3]/15 text-[#2CEAA3] ring-1 ring-[#2CEAA3]/30'
                  : 'bg-[#252220] text-[#9C9489] hover:text-white'
              }`}
              title="Open Hardware MIDI Learn"
            >
              <Usb className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">MIDI</span>
            </button>

            <button
              type="button"
              onClick={handleExportKolaProject}
              className="rounded-xl bg-[#252220] p-2 text-[#9C9489] transition hover:text-[#2CEAA3]"
              title="Export complete .kola.json project bundle"
            >
              <FolderDown className="h-3.5 w-3.5" />
            </button>

            <button
              type="button"
              onClick={() => projectImportRef.current?.click()}
              className="rounded-xl bg-[#252220] p-2 text-[#9C9489] transition hover:text-[#FFB020]"
              title="Import .kola.json project bundle"
            >
              <FolderUp className="h-3.5 w-3.5" />
            </button>
            <input
              ref={projectImportRef}
              type="file"
              accept=".json,.kola.json,application/json"
              onChange={(e) => {
                const file = e.target.files?.[0]
                if (file) void handleImportKolaProject(file)
                e.target.value = ''
              }}
              className="hidden"
            />

            <button
              type="button"
              onClick={handleResetProject}
              className="rounded-xl bg-[#252220] p-2 text-[#9C9489] transition hover:bg-red-500/20 hover:text-red-300"
              title="Reset saved session to factory defaults"
            >
              <RotateCcw className="h-3.5 w-3.5" />
            </button>

            {/* Mini OLED live scope */}
            <div className="hidden w-28 sm:block">
              <OledVisualizer height={36} accent="#2CEAA3" compact />
            </div>

            {/* Master Volume */}
            <div className="hidden items-center gap-1.5 rounded-xl bg-[#141312] px-2.5 py-1.5 xl:flex">
              <Volume2 className="h-3.5 w-3.5 text-[#9C9489]" />
              <input
                type="range"
                min={-24}
                max={4}
                step={0.5}
                value={masterVol}
                onChange={(e) => setMasterVol(parseFloat(e.target.value))}
                className="tactile-range w-16"
                title={`Master Volume: ${masterVol} dB`}
              />
            </div>
          </div>
        </header>

        {/* ACTIVE WORKSTATION VIEW */}
        <main className="flex-1">
          {mode === 'sample' && (
            <SamplerView
              activeBank={activeBank}
              onChangeBank={setActiveBank}
              pads={pads}
              selectedPadId={selectedPadId}
              onSelectPad={setSelectedPadId}
              playheads={playheads}
              triggeredPadIds={triggeredPadIds}
              recordingState={recordingState}
              onPadDown={handlePadDown}
              onPadUp={handlePadUp}
              onSendPadToSynth={handleSendPadToSynth}
              onUpdatePad={handleUpdatePad}
              onAutoChop={handleAutoChop}
              onCropTrim={handleCropTrim}
              onNormalize={handleNormalize}
              onExportWav={handleExportWav}
              onClearPad={handleClearPad}
              onToggleMicRecord={handleToggleMicRecord}
              onToggleResample={handleToggleResample}
              onImportAudioFile={handleImportAudioFile}
              onStopAll={() => {
                audioEngine.stopAllPads()
                audioEngine.releaseAllSynthNotes()
              }}
              onLoadKit={handleLoadKit}
            />
          )}

          {mode === 'synth' && (
            <SynthView
              params={synthParams}
              onChangeParams={(patch) => setSynthParams((prev) => ({ ...prev, ...patch }))}
              onSelectPreset={(preset) => setSynthParams({ ...preset })}
              userPresets={userPresets}
              onSaveUserPreset={handleSaveUserPreset}
              onDeleteUserPreset={handleDeleteUserPreset}
              favorites={favorites}
              onToggleFavorite={handleToggleFavorite}
              auditioningName={auditioningName}
              onAuditionPatch={handleAuditionPatch}
              onStopAudition={handleStopAudition}
              onShareCurrentPatch={handleShareCurrentPatch}
              onExportBank={handleExportBank}
              onImportBankFile={handleImportBankFile}
              activeNotes={activeNotes}
              onNoteOn={handleSynthNoteOn}
              onNoteOff={handleSynthNoteOff}
              onReleaseAllNotes={() => {
                audioEngine.releaseAllSynthNotes()
                setActiveNotes(new Set())
              }}
              onPitchBend={(semi) => audioEngine.setPitchBend(semi)}
              onModWheel={(amt) => audioEngine.setModWheel(amt)}
              pads={pads}
              captureTargetPadId={captureTargetPadId}
              onChangeCaptureTargetPad={setCaptureTargetPadId}
              isRecordingSynthToPad={recordingState.mode === 'synth'}
              onToggleSynthRecordToPad={handleToggleSynthRecordToPad}
              onQuickBounceChordToPad={handleQuickBounceChordToPad}
              onBounceChordBankToPads={handleBounceChordBankToPads}
              strudelCode={strudelCode}
              onChangeStrudelCode={handleChangeStrudelCode}
              strudelCodeB={strudelCodeB}
              onChangeStrudelCodeB={handleChangeStrudelCodeB}
              strudelEnabledA={strudelEnabledA}
              onToggleStrudelLaneA={handleToggleStrudelLaneA}
              strudelEnabledB={strudelEnabledB}
              onToggleStrudelLaneB={handleToggleStrudelLaneB}
              isStrudelRunning={isStrudelRunning}
              strudelStep={strudelStep}
              onToggleStrudelRun={handleToggleStrudelRun}
              onBounceStrudelToPad={handleBounceStrudelToPad}
              onExportStrudelToSeq={handleExportStrudelToSeq}
              morphAmount={morphAmount}
              onChangeMorphAmount={setMorphAmount}
            />
          )}

          {mode === 'sequence' && (
            <SequencerView
              patterns={patterns}
              activePatternIndex={activePatternIndex}
              onSelectPattern={setActivePatternIndex}
              currentStep={currentStep}
              isPlaying={isPlaying}
              isOverdubRec={isOverdubRec}
              onToggleOverdubRec={() => setIsOverdubRec((v) => !v)}
              swing={swing}
              onChangeSwing={setSwing}
              activeBank={activeBank}
              onChangeBank={setActiveBank}
              pads={pads}
              onTogglePadStep={handleTogglePadStep}
              onClearPadTrack={(padId) => {
                setPatterns((prev) =>
                  prev.map((pat, i) => {
                    if (i !== activePatternIndex) return pat
                    const next = { ...pat.padSteps }
                    delete next[padId]
                    return { ...pat, padSteps: next }
                  })
                )
              }}
              onToggleSynthNote={handleToggleSynthNote}
              onClearSynthTrack={() => {
                setPatterns((prev) =>
                  prev.map((pat, i) =>
                    i === activePatternIndex ? { ...pat, synthNotes: [] } : pat
                  )
                )
              }}
              onSetPatternLength={handleSetPatternLength}
              onDoublePattern={handleDoublePattern}
              onClearPattern={() => {
                setPatterns((prev) =>
                  prev.map((pat, i) =>
                    i === activePatternIndex
                      ? { ...pat, padSteps: {}, synthNotes: [] }
                      : pat
                  )
                )
                showToast(`Cleared Pattern P${activePatternIndex + 1}`)
              }}
              onLoadDemoBeat={handleLoadDemoBeat}
              onAuditionPad={(pad) => handlePadDown(pad)}
              onAuditionSynthNote={async (note) => {
                await bootAudio()
                audioEngine.triggerSynthAttackRelease(note, '8n')
              }}
              songModeEnabled={songModeEnabled}
              onToggleSongMode={() => setSongModeEnabled((v) => !v)}
              songChain={songChain}
              songChainIndex={songChainIndex}
              onAddToSongChain={(patIdx) => setSongChain((prev) => [...prev, patIdx].slice(0, 16))}
              onRemoveFromSongChain={(pos) =>
                setSongChain((prev) => prev.filter((_, idx) => idx !== pos))
              }
              onClearSongChain={() => setSongChain([])}
              isExportingWav={isExportingWav}
              onExportMasterWav={handleExportMasterWav}
            />
          )}

          {mode === 'mix' && (
            <MixerView
              mixer={mixer}
              onUpdateChannel={(id: MixerChannelId, patch: Partial<MixerChannelState>) =>
                setMixer((prev) => ({
                  ...prev,
                  [id]: { ...prev[id], ...patch },
                }))
              }
              onResetMixer={() => {
                setMixer(structuredClone(INITIAL_MIXER))
                showToast('Reset Mixer EQ, pan, sends, and levels')
              }}
              masterVol={masterVol}
              onChangeMasterVol={setMasterVol}
              activeBank={activeBank}
              onChangeBank={setActiveBank}
              pads={pads}
              onUpdatePad={handleUpdatePad}
              onAuditionPad={(pad) => handlePadDown(pad)}
            />
          )}

          {mode === 'perform' && (
            <PerformView
              fxState={fxState}
              onUpdateFx={(id: PerformFxId, amount: number) =>
                setFxState((prev) => ({
                  ...prev,
                  [id]: { ...prev[id], amount },
                }))
              }
              onToggleHold={(id: PerformFxId) =>
                setFxState((prev) => ({
                  ...prev,
                  [id]: {
                    ...prev[id],
                    hold: !prev[id].hold,
                    amount: prev[id].hold ? 0 : prev[id].amount,
                  },
                }))
              }
              onToggleHoldAll={() => {
                const allHeld = Object.values(fxState).every((f) => f.hold)
                setFxState((prev) => {
                  const next = { ...prev }
                  ;(Object.keys(next) as PerformFxId[]).forEach((k) => {
                    next[k] = {
                      hold: !allHeld,
                      amount: allHeld ? 0 : next[k].amount,
                    }
                  })
                  return next
                })
              }}
              onResetAllFx={() => setFxState(INITIAL_FX)}
              pads={pads}
              resampleTargetPadId={resampleTargetPadId}
              onChangeResampleTargetPad={setResampleTargetPadId}
              isResampling={recordingState.mode === 'resample'}
              onToggleResample={() => handleToggleResample(resampleTargetPadId)}
            />
          )}
        </main>

        {/* Subtle Hardware Status Footer */}
        <footer className="flex flex-wrap items-center justify-between gap-2 px-1 pb-2 text-[11px] text-[#69625A]">
          <div className="flex items-center gap-2">
            <Sparkles className="h-3.5 w-3.5 text-[#FFB020]" />
            <span>
              Powered by <span className="text-[#9C9489]">Tone.js</span> &amp; Web Audio API • Inspired by{' '}
              <span className="text-[#9C9489]">Koala Sampler</span>
            </span>
          </div>
          <div className="font-mono-tech flex items-center gap-3 text-[10px]">
            <span>PATTERN P{activePatternIndex + 1}</span>
            <span>STEP {String(currentStep + 1).padStart(2, '0')}/{patterns[activePatternIndex].length}</span>
            <span>PRESET: {synthParams.presetName.toUpperCase()}</span>
          </div>
        </footer>
      </div>

      {/* Hardware MIDI Learn Modal */}
      <MidiLearnModal
        isOpen={midiModalOpen}
        onClose={() => setMidiModalOpen(false)}
        midiDevices={midiDevices}
        midiMappings={midiMappings}
        learningTarget={learningTarget}
        lastCcEvent={lastCcEvent}
        onStartLearn={setLearningTarget}
        onClearMapping={(target) => {
          setMidiMappings((prev) => {
            const next = { ...prev }
            delete next[target]
            try {
              localStorage.setItem('kola-tone-midi-cc-v1', JSON.stringify(next))
            } catch {
              // ignore
            }
            return next
          })
        }}
        onClearAllMappings={() => {
          setMidiMappings({})
          try {
            localStorage.removeItem('kola-tone-midi-cc-v1')
          } catch {
            // ignore
          }
        }}
      />

      {/* Floating Hardware Status Toast */}
      {toast && (
        <div className="fixed right-4 bottom-4 z-50 flex items-center gap-2 rounded-xl border border-[#FFB020]/40 bg-[#1B1918]/95 px-4 py-2.5 text-xs font-bold text-[#F5F0E8] shadow-2xl backdrop-blur">
          <span className="h-2 w-2 rounded-full bg-[#2CEAA3]" />
          <span>{toast}</span>
        </div>
      )}
    </div>
  )
}

export default App
