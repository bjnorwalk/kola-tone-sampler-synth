import { useCallback, useEffect, useRef, useState, type MutableRefObject } from 'react'
import { PAD_COLORS, type BankId, type PadData } from '../types/audio'
import { audioEngine } from '../audio/engine'
import {
  audioBufferToWavBlob,
  detectTransients,
  extractPeaks,
  normalizeAudioBuffer,
  sliceAudioBuffer,
} from '../audio/sampleUtils'
import {
  createEmptyPad,
  generateStarterKitA,
  hydratePadWithSample,
} from '../audio/starterKits'
import { loadSamplePack, PACK_LABELS } from '../audio/userSamplePacks'
import { deleteCustomPadAudio, saveCustomPadAudio } from '../storage/projectStore'
import { buildInitialPads } from './defaults'
import type { CommitSnapshotFn } from './useWorkstationHistory'

export interface RecordingState {
  mode: 'idle' | 'mic' | 'resample' | 'synth'
  targetPadId: string | null
}

interface UseSamplerStateArgs {
  bootAudio: () => Promise<void>
  showToast: (msg: string) => void
  commitSnapshotRef: MutableRefObject<CommitSnapshotFn | null>
  recordOverdubRef: MutableRefObject<((padId: string, pitchOffset: number) => void) | null>
}

export function useSamplerState({
  bootAudio,
  showToast,
  commitSnapshotRef,
  recordOverdubRef,
}: UseSamplerStateArgs) {
  const [kitLoaded, setKitLoaded] = useState(false)
  const [activeBank, setActiveBank] = useState<BankId>('A')
  const [pads, setPads] = useState<PadData[]>(() => buildInitialPads())
  const [selectedPadId, setSelectedPadId] = useState<string>('A0')
  const [playheads, setPlayheads] = useState<Record<string, number>>({})
  const [triggeredPadIds, setTriggeredPadIds] = useState<Record<string, boolean>>({})
  const [recordingState, setRecordingState] = useState<RecordingState>({
    mode: 'idle',
    targetPadId: null,
  })

  const padsRef = useRef(pads)
  padsRef.current = pads

  const applyPads = useCallback((next: PadData[]) => {
    padsRef.current = next
    setPads(next)
  }, [])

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

  const assignBufferToPad = useCallback(
    (padId: string, buffer: AudioBuffer, name: string, color?: string, recordHistory = true) => {
      audioEngine.setPadBuffer(padId, buffer)
      const peaks = extractPeaks(buffer, 96)
      const upperName = name.toUpperCase().slice(0, 18)
      const padColor = color ?? '#FFB020'

      const nextPads = padsRef.current.map((p) =>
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
      applyPads(nextPads)
      setSelectedPadId(padId)

      if (recordHistory) {
        commitSnapshotRef.current?.({ pads: nextPads }, { label: `Load Pad ${padId}` })
      }

      const wavBlob = audioBufferToWavBlob(buffer)
      void saveCustomPadAudio({ padId, name: upperName, color: padColor, wavBlob })
    },
    [applyPads, commitSnapshotRef]
  )

  const handlePadDown = useCallback(
    async (pad: PadData, pitchOffset = 0) => {
      await bootAudio()
      if (!pad.hasSample) return
      audioEngine.triggerPad(pad, { velocity: 1, pitchOffset })
      flashPad(pad.id)
      recordOverdubRef.current?.(pad.id, pitchOffset)
    },
    [bootAudio, flashPad, recordOverdubRef]
  )

  const handlePadUp = useCallback((pad: PadData) => {
    audioEngine.releasePad(pad)
  }, [])

  const handleUpdatePad = useCallback(
    (padId: string, patch: Partial<PadData>) => {
      const nextPads = padsRef.current.map((p) =>
        p.id === padId ? { ...p, ...patch } : p
      )
      applyPads(nextPads)
      commitSnapshotRef.current?.(
        { pads: nextPads },
        { label: `Edit Pad ${padId}`, coalesceKey: `pad:${padId}` }
      )
    },
    [applyPads, commitSnapshotRef]
  )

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

      const nextPads = padsRef.current.map((p) => {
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
          playMode: 'oneshot' as const,
          chokeGroup: 4,
          peaks: extractPeaks(hit.buf, 96),
        }
      })

      applyPads(nextPads)
      commitSnapshotRef.current?.(
        { pads: nextPads },
        { label: `Auto-Chop ${sourcePad.name}` }
      )
      setActiveBank(targetBank)
      setSelectedPadId(`${targetBank}${startSlot}`)
      showToast(
        `Auto-chopped "${sourcePad.name}" into ${count} pads (${targetBank}${startSlot + 1}–${targetBank}${startSlot + count}, Choke 4)`
      )
    },
    [bootAudio, applyPads, commitSnapshotRef, showToast]
  )

  const handleCropTrim = useCallback(
    async (padId: string) => {
      await bootAudio()
      const buf = audioEngine.getPadBuffer(padId)
      const pad = padsRef.current.find((p) => p.id === padId)
      if (!buf || !pad) return
      const sliced = sliceAudioBuffer(
        audioEngine.getRawContext(),
        buf,
        pad.trimStart,
        pad.trimEnd
      )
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
      const nextPads = padsRef.current.map((p) =>
        p.id === padId ? createEmptyPad(p.bank, p.index) : p
      )
      applyPads(nextPads)
      commitSnapshotRef.current?.({ pads: nextPads }, { label: `Clear Pad ${padId}` })
      showToast(`Cleared pad ${padId}`)
    },
    [applyPads, commitSnapshotRef, showToast]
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
      const nextPads = padsRef.current.map((pad) => {
        if (pad.bank !== targetBank) return pad
        const match = samples.find((s) => s.padIndex === pad.index)
        return match ? hydratePadWithSample(pad, match) : createEmptyPad(pad.bank, pad.index)
      })
      applyPads(nextPads)
      commitSnapshotRef.current?.(
        { pads: nextPads },
        { label: `Load Bank ${targetBank} Kit` }
      )
      setActiveBank(targetBank)
      setSelectedPadId(`${targetBank}0`)
      const label = kit === 'synth' ? 'Synthesized Boom Bap Kit' : PACK_LABELS[kit]
      showToast(`Loaded ${label} into Bank ${targetBank}`)
    },
    [bootAudio, applyPads, commitSnapshotRef, showToast]
  )

  const handleStopAllAudio = useCallback(() => {
    audioEngine.stopAllPads()
    audioEngine.releaseAllSynthNotes()
  }, [])

  return {
    kitLoaded,
    setKitLoaded,
    activeBank,
    setActiveBank,
    pads,
    padsRef,
    applyPads,
    selectedPadId,
    setSelectedPadId,
    playheads,
    triggeredPadIds,
    recordingState,
    setRecordingState,
    flashPad,
    assignBufferToPad,
    handlePadDown,
    handlePadUp,
    handleUpdatePad,
    handleAutoChop,
    handleCropTrim,
    handleNormalize,
    handleExportWav,
    handleClearPad,
    handleImportAudioFile,
    handleToggleMicRecord,
    handleToggleResample,
    handleLoadKit,
    handleStopAllAudio,
  }
}
