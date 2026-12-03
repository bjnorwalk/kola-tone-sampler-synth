import { useCallback, useRef, useState } from 'react'
import type { PadData, PatternData, SynthParams } from '../types/audio'
import { audioEngine } from '../audio/engine'
import {
  canRedo,
  canUndo,
  createHistory,
  pushHistory,
  redoHistory,
  replaceHistoryPresent,
  undoHistory,
  type HistoryState,
} from './history'

export interface WorkstationSnapshot {
  patterns: PatternData[]
  pads: PadData[]
  synthParams: SynthParams
  padBuffers: Record<string, AudioBuffer | null>
  label: string
}

export interface CommitSnapshotOptions {
  label: string
  coalesceKey?: string
}

export type CommitSnapshotFn = (
  partial: Partial<Pick<WorkstationSnapshot, 'patterns' | 'pads' | 'synthParams'>>,
  options: CommitSnapshotOptions
) => void

interface UseWorkstationHistoryArgs {
  getCurrentState: () => {
    patterns: PatternData[]
    pads: PadData[]
    synthParams: SynthParams
  }
  applySnapshot: (snapshot: WorkstationSnapshot) => void
  showToast: (msg: string) => void
  limit?: number
}

const COALESCE_WINDOW_MS = 450

function capturePadBuffers(pads: PadData[]): Record<string, AudioBuffer | null> {
  const map: Record<string, AudioBuffer | null> = {}
  for (const pad of pads) {
    map[pad.id] = audioEngine.getPadBuffer(pad.id) ?? null
  }
  return map
}

function buildSnapshot(
  patterns: PatternData[],
  pads: PadData[],
  synthParams: SynthParams,
  label: string
): WorkstationSnapshot {
  return {
    patterns: structuredClone(patterns),
    pads: structuredClone(pads),
    synthParams: structuredClone(synthParams),
    padBuffers: capturePadBuffers(pads),
    label,
  }
}

export function useWorkstationHistory({
  getCurrentState,
  applySnapshot,
  showToast,
  limit = 40,
}: UseWorkstationHistoryArgs) {
  const [history, setHistory] = useState<HistoryState<WorkstationSnapshot>>(() => {
    const cur = getCurrentState()
    return createHistory(
      buildSnapshot(cur.patterns, cur.pads, cur.synthParams, 'Initial'),
      limit
    )
  })

  const historyRef = useRef(history)
  historyRef.current = history

  const lastCoalesceRef = useRef<{ key: string; at: number } | null>(null)
  const getCurrentRef = useRef(getCurrentState)
  getCurrentRef.current = getCurrentState
  const applyRef = useRef(applySnapshot)
  applyRef.current = applySnapshot

  const syncBaseline = useCallback(
    (partial?: Partial<Pick<WorkstationSnapshot, 'patterns' | 'pads' | 'synthParams'>>) => {
      const cur = getCurrentRef.current()
      const snap = buildSnapshot(
        partial?.patterns ?? cur.patterns,
        partial?.pads ?? cur.pads,
        partial?.synthParams ?? cur.synthParams,
        'Initial'
      )
      const next = replaceHistoryPresent(historyRef.current, snap)
      historyRef.current = next
      setHistory(next)
    },
    []
  )

  const commitSnapshot: CommitSnapshotFn = useCallback((partial, options) => {
    const cur = getCurrentRef.current()
    const snap = buildSnapshot(
      partial.patterns ?? cur.patterns,
      partial.pads ?? cur.pads,
      partial.synthParams ?? cur.synthParams,
      options.label
    )

    const now = Date.now()
    const prevCoalesce = lastCoalesceRef.current
    const shouldCoalesce =
      Boolean(options.coalesceKey) &&
      prevCoalesce !== null &&
      prevCoalesce.key === options.coalesceKey &&
      now - prevCoalesce.at < COALESCE_WINDOW_MS &&
      historyRef.current.past.length > 0

    if (options.coalesceKey) {
      lastCoalesceRef.current = { key: options.coalesceKey, at: now }
    } else {
      lastCoalesceRef.current = null
    }

    const next = shouldCoalesce
      ? replaceHistoryPresent(historyRef.current, snap)
      : pushHistory(historyRef.current, snap)

    historyRef.current = next
    setHistory(next)
  }, [])

  const restoreAudioBuffers = (padBuffers: Record<string, AudioBuffer | null>) => {
    Object.entries(padBuffers).forEach(([padId, buf]) => {
      if (audioEngine.getPadBuffer(padId) !== (buf ?? undefined)) {
        audioEngine.setPadBuffer(padId, buf)
      }
    })
  }

  const undo = useCallback(() => {
    if (!canUndo(historyRef.current)) return
    lastCoalesceRef.current = null
    const undoneAction = historyRef.current.present.label
    const next = undoHistory(historyRef.current)
    historyRef.current = next
    setHistory(next)
    restoreAudioBuffers(next.present.padBuffers)
    applyRef.current(next.present)
    showToast(`Undo: ${undoneAction}`)
  }, [showToast])

  const redo = useCallback(() => {
    if (!canRedo(historyRef.current)) return
    lastCoalesceRef.current = null
    const next = redoHistory(historyRef.current)
    historyRef.current = next
    setHistory(next)
    restoreAudioBuffers(next.present.padBuffers)
    applyRef.current(next.present)
    showToast(`Redo: ${next.present.label}`)
  }, [showToast])

  return {
    canUndo: canUndo(history),
    canRedo: canRedo(history),
    undoLabel: history.present.label,
    redoLabel: history.future[0]?.label ?? null,
    undoCount: history.past.length,
    redoCount: history.future.length,
    commitSnapshot,
    syncBaseline,
    undo,
    redo,
  }
}
