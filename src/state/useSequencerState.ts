import { useCallback, useEffect, useRef, useState, type MutableRefObject } from 'react'
import type { MixerState, PadData, PatternData, SynthParams } from '../types/audio'
import { audioEngine } from '../audio/engine'
import { DEMO_BEATS } from '../audio/demoBeats'
import { SYNTH_PRESETS } from '../audio/synthPresets'
import {
  buildStemsZipArchive,
  downloadBytes,
  renderOfflineMixdown,
  type ExportScope,
} from '../audio/stemExporter'
import type { SavedSessionState } from '../storage/projectStore'
import { buildInitialPatterns } from './defaults'
import type { CommitSnapshotFn } from './useWorkstationHistory'

interface UseSequencerStateArgs {
  initialSaved: SavedSessionState | null
  padsRef: MutableRefObject<PadData[]>
  synthParamsRef: MutableRefObject<SynthParams>
  mixerRef: MutableRefObject<MixerState>
  masterVolRef: MutableRefObject<number>
  bootAudio: () => Promise<void>
  flashPad: (padId: string) => void
  onSelectSynthPreset: (preset: SynthParams, recordHistory?: boolean) => void
  showToast: (msg: string) => void
  commitSnapshotRef: MutableRefObject<CommitSnapshotFn | null>
}

export function useSequencerState({
  initialSaved,
  padsRef,
  synthParamsRef,
  mixerRef,
  masterVolRef,
  bootAudio,
  flashPad,
  onSelectSynthPreset,
  showToast,
  commitSnapshotRef,
}: UseSequencerStateArgs) {
  const [patterns, setPatterns] = useState<PatternData[]>(
    () => initialSaved?.patterns ?? buildInitialPatterns()
  )
  const [activePatternIndex, setActivePatternIndex] = useState<number>(
    () => initialSaved?.activePatternIndex ?? 0
  )
  const [songModeEnabled, setSongModeEnabled] = useState<boolean>(
    () => initialSaved?.songModeEnabled ?? false
  )
  const [songChain, setSongChain] = useState<number[]>(
    () => initialSaved?.songChain ?? [0, 0, 1, 2]
  )
  const [songChainIndex, setSongChainIndex] = useState<number>(0)
  const [isExportingWav, setIsExportingWav] = useState<boolean>(false)
  const [exportStatus, setExportStatus] = useState<string | null>(null)
  const [isPlaying, setIsPlaying] = useState<boolean>(false)
  const [currentStep, setCurrentStep] = useState<number>(0)
  const [bpm, setBpm] = useState<number>(() => initialSaved?.bpm ?? 92)
  const [swing, setSwing] = useState<number>(() => initialSaved?.swing ?? 0.28)
  const [metronome, setMetronome] = useState<boolean>(false)
  const [isOverdubRec, setIsOverdubRec] = useState<boolean>(false)

  const tapTimesRef = useRef<number[]>([])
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
  const songModeRef = useRef(songModeEnabled)
  songModeRef.current = songModeEnabled
  const songChainRef = useRef(songChain)
  songChainRef.current = songChain
  const songChainIdxRef = useRef(songChainIndex)
  songChainIdxRef.current = songChainIndex

  const applyPatterns = useCallback((next: PatternData[]) => {
    patternsRef.current = next
    setPatterns(next)
  }, [])

  const updatePatternsWithHistory = useCallback(
    (updater: (prev: PatternData[]) => PatternData[], label: string) => {
      const next = updater(patternsRef.current)
      applyPatterns(next)
      commitSnapshotRef.current?.({ patterns: next }, { label })
    },
    [applyPatterns, commitSnapshotRef]
  )

  // Sync transport parameters whenever bpm/swing/patternLength/metronome changes
  useEffect(() => {
    const len = patterns[activePatternIndex]?.length ?? 16
    audioEngine.setTransportConfig(bpm, swing, len, metronome)
  }, [bpm, swing, patterns, activePatternIndex, metronome])

  const recordOverdubPadStep = useCallback(
    (padId: string, pitchOffset = 0) => {
      if (!isPlayingRef.current || !isOverdubRef.current) return
      const step = currentStepRef.current
      const patIdx = activePatternIdxRef.current
      updatePatternsWithHistory(
        (prev) =>
          prev.map((pat, i) => {
            if (i !== patIdx) return pat
            const existing = pat.padSteps[padId]
              ? [...pat.padSteps[padId]]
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
              padSteps: { ...pat.padSteps, [padId]: existing },
            }
          }),
        `Overdub ${padId}`
      )
    },
    [updatePatternsWithHistory]
  )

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

        activePat.synthNotes.forEach((ev) => {
          if (ev.step === step) {
            const dur16 = Math.max(1, ev.durationSteps)
            const secPer16 = 60 / (bpm || 92) / 4
            audioEngine.triggerSynthAttackRelease(
              ev.note,
              dur16 * secPer16 * 0.92,
              time,
              ev.velocity
            )
          }
        })

        if (
          songModeRef.current &&
          songChainRef.current.length > 0 &&
          step === activePat.length - 1
        ) {
          const nextChainIdx = (songChainIdxRef.current + 1) % songChainRef.current.length
          const nextPatIdx = songChainRef.current[nextChainIdx]
          songChainIdxRef.current = nextChainIdx
          activePatternIdxRef.current = nextPatIdx
          setSongChainIndex(nextChainIdx)
          setActivePatternIndex(nextPatIdx)
        }
      })
    }
  }, [bootAudio, bpm, swing, metronome, padsRef, flashPad])

  const handleTapTempo = useCallback(() => {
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
  }, [])

  const handleLoadDemoBeat = useCallback(
    async (demoIndex: number) => {
      await bootAudio()
      const demo = DEMO_BEATS[demoIndex]
      if (!demo) return
      setBpm(demo.bpm)
      setSwing(demo.swing)
      const matchedPreset =
        SYNTH_PRESETS.find((p) => p.presetName === demo.synthPresetName) ??
        SYNTH_PRESETS[0]
      onSelectSynthPreset({ ...matchedPreset }, false)

      const nextPatterns = patternsRef.current.map((p, i) =>
        i === demoIndex ? structuredClone(demo.pattern) : p
      )
      applyPatterns(nextPatterns)
      setActivePatternIndex(demoIndex)
      commitSnapshotRef.current?.(
        { patterns: nextPatterns, synthParams: { ...matchedPreset } },
        { label: `Load Demo: ${demo.name}` }
      )
      showToast(`Loaded "${demo.name}" (${demo.bpm} BPM + ${matchedPreset.presetName})`)
    },
    [bootAudio, onSelectSynthPreset, applyPatterns, commitSnapshotRef, showToast]
  )

  const handleTogglePadStep = useCallback(
    (padId: string, step: number, velocity = 0.88) => {
      const patIdx = activePatternIdxRef.current
      updatePatternsWithHistory(
        (prev) =>
          prev.map((pat, i) => {
            if (i !== patIdx) return pat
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
          }),
        `Step ${padId}:${step + 1}`
      )
    },
    [updatePatternsWithHistory]
  )

  const handleClearPadTrack = useCallback(
    (padId: string) => {
      const patIdx = activePatternIdxRef.current
      updatePatternsWithHistory(
        (prev) =>
          prev.map((pat, i) => {
            if (i !== patIdx) return pat
            const next = { ...pat.padSteps }
            delete next[padId]
            return { ...pat, padSteps: next }
          }),
        `Clear Track ${padId}`
      )
    },
    [updatePatternsWithHistory]
  )

  const handleToggleSynthNote = useCallback(
    (step: number, note: string, durationSteps = 2, velocity = 0.88) => {
      const patIdx = activePatternIdxRef.current
      updatePatternsWithHistory(
        (prev) =>
          prev.map((pat, i) => {
            if (i !== patIdx) return pat
            const exists = pat.synthNotes.some((ev) => ev.step === step && ev.note === note)
            if (exists) {
              return {
                ...pat,
                synthNotes: pat.synthNotes.filter(
                  (ev) => !(ev.step === step && ev.note === note)
                ),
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
          }),
        `Synth Note ${note}`
      )
    },
    [updatePatternsWithHistory]
  )

  const handleClearSynthTrack = useCallback(() => {
    const patIdx = activePatternIdxRef.current
    updatePatternsWithHistory(
      (prev) =>
        prev.map((pat, i) => (i === patIdx ? { ...pat, synthNotes: [] } : pat)),
      'Clear Synth Roll'
    )
  }, [updatePatternsWithHistory])

  const handleSetPatternLength = useCallback(
    (length: 16 | 32) => {
      const patIdx = activePatternIdxRef.current
      updatePatternsWithHistory(
        (prev) =>
          prev.map((pat, i) => {
            if (i !== patIdx) return pat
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
          }),
        `Pattern Length ${length}`
      )
    },
    [updatePatternsWithHistory]
  )

  const handleDoublePattern = useCallback(() => {
    const patIdx = activePatternIdxRef.current
    updatePatternsWithHistory(
      (prev) =>
        prev.map((pat, i) => {
          if (i !== patIdx) return pat
          if (pat.length === 32) return pat
          const nextPadSteps: PatternData['padSteps'] = {}
          Object.entries(pat.padSteps).forEach(([k, arr]) => {
            const half = arr.slice(0, 16)
            while (half.length < 16) {
              half.push({ active: false, velocity: 0.85, pitchOffset: 0 })
            }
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
        }),
      'Double Pattern 2X'
    )
    showToast('Doubled pattern to 32 steps')
  }, [updatePatternsWithHistory, showToast])

  const handleClearPattern = useCallback(() => {
    const patIdx = activePatternIdxRef.current
    updatePatternsWithHistory(
      (prev) =>
        prev.map((pat, i) =>
          i === patIdx ? { ...pat, padSteps: {}, synthNotes: [] } : pat
        ),
      `Clear Pattern P${patIdx + 1}`
    )
    showToast(`Cleared Pattern P${patIdx + 1}`)
  }, [updatePatternsWithHistory, showToast])

  const replaceActivePatternSynthNotes = useCallback(
    (events: PatternData['synthNotes']): number => {
      const patIdx = activePatternIdxRef.current
      updatePatternsWithHistory(
        (prev) =>
          prev.map((pat, i) => (i === patIdx ? { ...pat, synthNotes: events } : pat)),
        'Strudel → Pattern'
      )
      return patIdx + 1
    },
    [updatePatternsWithHistory]
  )

  // Deterministic Offline Master WAV Export
  const handleExportMasterWav = useCallback(
    async (scope: ExportScope) => {
      if (isExportingWav) return
      const scopeTag =
        scope === 'song' && songChainRef.current.length > 0 ? 'song' : `p${activePatternIdxRef.current + 1}`
      setIsExportingWav(true)
      setExportStatus(`Rendering Master (${scope === 'song' ? 'Song' : 'Pattern'})...`)

      try {
        // Yield a frame so non-blocking status feedback paints immediately
        await new Promise((r) => window.setTimeout(r, 20))
        const result = renderOfflineMixdown({
          patterns: patternsRef.current,
          activePatternIndex: activePatternIdxRef.current,
          songChain: songChainRef.current,
          scope,
          bpm,
          swing,
          pads: padsRef.current,
          mixer: mixerRef.current,
          getPadBuffer: (id) => audioEngine.getPadBuffer(id),
          synthParams: synthParamsRef.current,
          masterVolumeDb: masterVolRef.current,
          sampleRate: 44100,
        })

        if (result.master.peak <= 1e-6) {
          showToast('Export produced silence — activate steps or unmute a bank.')
          return
        }

        const filename = `kola-tone-master-${scopeTag}-${bpm}bpm.wav`
        downloadBytes(result.master.wavBytes, filename, 'audio/wav')
        showToast(
          `Exported ${filename} (${result.durationSec.toFixed(1)}s offline 16-bit stereo WAV)`
        )
      } catch {
        showToast('Offline Master WAV export failed.')
      } finally {
        setIsExportingWav(false)
        setExportStatus(null)
      }
    },
    [isExportingWav, bpm, swing, padsRef, mixerRef, synthParamsRef, masterVolRef, showToast]
  )

  // Deterministic Offline Multitrack Stems (.zip) Export
  const handleExportStemsZip = useCallback(
    async (scope: ExportScope) => {
      if (isExportingWav) return
      const scopeTag =
        scope === 'song' && songChainRef.current.length > 0 ? 'song' : `p${activePatternIdxRef.current + 1}`
      setIsExportingWav(true)
      setExportStatus(`Rendering Stems ZIP (${scope === 'song' ? 'Song' : 'Pattern'})...`)

      try {
        await new Promise((r) => window.setTimeout(r, 20))
        const result = renderOfflineMixdown({
          patterns: patternsRef.current,
          activePatternIndex: activePatternIdxRef.current,
          songChain: songChainRef.current,
          scope,
          bpm,
          swing,
          pads: padsRef.current,
          mixer: mixerRef.current,
          getPadBuffer: (id) => audioEngine.getPadBuffer(id),
          synthParams: synthParamsRef.current,
          masterVolumeDb: masterVolRef.current,
          sampleRate: 44100,
        })

        if (result.stems.length === 0) {
          showToast('No audible bank stems to export — activate steps or unmute a bank.')
          return
        }

        setExportStatus(`Packing ${result.stems.length + 1} WAVs into ZIP...`)
        await new Promise((r) => window.setTimeout(r, 10))
        const zipBytes = buildStemsZipArchive(result)
        const filename = `kola-tone-stems-${scopeTag}-${bpm}bpm.zip`
        downloadBytes(zipBytes, filename, 'application/zip')

        const names = result.stems.map((s) => s.filename.replace('.wav', '')).join(', ')
        showToast(`Exported ${filename} (Master + ${names})`)
      } catch {
        showToast('Multitrack Stems ZIP export failed.')
      } finally {
        setIsExportingWav(false)
        setExportStatus(null)
      }
    },
    [isExportingWav, bpm, swing, padsRef, mixerRef, synthParamsRef, masterVolRef, showToast]
  )

  const handleAuditionSynthNote = useCallback(
    async (note: string) => {
      await bootAudio()
      audioEngine.triggerSynthAttackRelease(note, '8n')
    },
    [bootAudio]
  )

  return {
    patterns,
    patternsRef,
    applyPatterns,
    activePatternIndex,
    setActivePatternIndex,
    songModeEnabled,
    setSongModeEnabled,
    songChain,
    setSongChain,
    songChainIndex,
    isExportingWav,
    exportStatus,
    isPlaying,
    currentStep,
    bpm,
    setBpm,
    swing,
    setSwing,
    metronome,
    setMetronome,
    isOverdubRec,
    setIsOverdubRec,
    recordOverdubPadStep,
    togglePlay,
    handleTapTempo,
    handleLoadDemoBeat,
    handleTogglePadStep,
    handleClearPadTrack,
    handleToggleSynthNote,
    handleClearSynthTrack,
    handleSetPatternLength,
    handleDoublePattern,
    handleClearPattern,
    replaceActivePatternSynthNotes,
    handleExportMasterWav,
    handleExportStemsZip,
    handleAuditionSynthNote,
  }
}
