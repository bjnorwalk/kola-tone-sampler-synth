import { describe, expect, it } from 'vitest'
import {
  canRedo,
  canUndo,
  clearHistory,
  createHistory,
  pushHistory,
  redoHistory,
  replaceHistoryPresent,
  undoHistory,
} from '../state/history'

describe('bounded undo/redo history', () => {
  it('initializes with empty past and future and enforces minimum limit of 1', () => {
    const h = createHistory('v0', 0)
    expect(h.present).toBe('v0')
    expect(h.past).toEqual([])
    expect(h.future).toEqual([])
    expect(h.limit).toBe(1)
    expect(canUndo(h)).toBe(false)
    expect(canRedo(h)).toBe(false)
  })

  it('pushes, undoes, redoes, and clears future when branching after an undo', () => {
    let h = createHistory(1, 10)
    h = pushHistory(h, 2)
    h = pushHistory(h, 3)

    expect(h.present).toBe(3)
    expect(h.past).toEqual([1, 2])
    expect(canUndo(h)).toBe(true)
    expect(canRedo(h)).toBe(false)

    h = undoHistory(h)
    expect(h.present).toBe(2)
    expect(h.past).toEqual([1])
    expect(h.future).toEqual([3])
    expect(canRedo(h)).toBe(true)

    h = redoHistory(h)
    expect(h.present).toBe(3)
    expect(h.past).toEqual([1, 2])
    expect(h.future).toEqual([])

    // Undo and push a new branch -> future must clear
    h = undoHistory(h)
    h = pushHistory(h, 99)
    expect(h.present).toBe(99)
    expect(h.past).toEqual([1, 2])
    expect(h.future).toEqual([])
    expect(canRedo(h)).toBe(false)
  })

  it('bounds past history to the configured stack limit', () => {
    let h = createHistory(0, 5)
    for (let i = 1; i <= 12; i++) {
      h = pushHistory(h, i)
    }

    expect(h.present).toBe(12)
    expect(h.past).toHaveLength(5)
    expect(h.past).toEqual([7, 8, 9, 10, 11])
  })

  it('skips duplicate pushes via Object.is or custom isEqual', () => {
    const base = createHistory({ bpm: 92 }, 10)
    expect(pushHistory(base, base.present)).toBe(base)

    const deduped = pushHistory(base, { bpm: 92 }, {
      isEqual: (a, b) => a.bpm === b.bpm,
    })
    expect(deduped).toBe(base)
  })

  it('replaces present in-place for coalesced updates without altering past/future', () => {
    let h = createHistory('init', 10)
    h = pushHistory(h, 'drag-1')
    h = replaceHistoryPresent(h, 'drag-2')

    expect(h.present).toBe('drag-2')
    expect(h.past).toEqual(['init'])
    expect(h.future).toEqual([])

    // No-op when identical reference
    expect(replaceHistoryPresent(h, 'drag-2')).toBe(h)
  })

  it('handles no-op undo/redo at boundaries and clearHistory resets stacks', () => {
    const h0 = createHistory('start', 8)
    expect(undoHistory(h0)).toBe(h0)
    expect(redoHistory(h0)).toBe(h0)

    let h = pushHistory(pushHistory(h0, 'a'), 'b')
    h = undoHistory(h)
    const cleared = clearHistory(h, 'fresh')
    expect(cleared.present).toBe('fresh')
    expect(cleared.past).toEqual([])
    expect(cleared.future).toEqual([])
    expect(cleared.limit).toBe(8)
  })
})
