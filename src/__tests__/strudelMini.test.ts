import { describe, expect, it } from 'vitest'
import { compileStrudelPattern, STRUDEL_PRESETS } from '../audio/strudelMini'

describe('strudelMini', () => {
  it('returns 16 empty slots for empty or whitespace input', () => {
    const empty = compileStrudelPattern('   ')
    expect(empty).toHaveLength(16)
    expect(empty.every((s) => s.notes.length === 0 && s.tokenIndex === -1)).toBe(true)
  })

  it('normalizes notes with sharps/flats and ignores rests', () => {
    const slots = compileStrudelPattern('c2 ~ eb3 - f#4 ~ bb1 ~')
    expect(slots).toHaveLength(16)
    expect(slots[0].notes).toEqual(['C2'])
    expect(slots[2].notes).toEqual([])
    expect(slots[4].notes).toEqual(['Eb3'])
    expect(slots[6].notes).toEqual([])
    expect(slots[8].notes).toEqual(['F#4'])
    expect(slots[12].notes).toEqual(['Bb1'])
  })

  it('parses comma-separated chords onto a single step', () => {
    const slots = compileStrudelPattern('[c3,eb3,g3,bb3] ~ ~ ~')
    expect(slots[0].notes).toEqual(['C3', 'Eb3', 'G3', 'Bb3'])
    expect(slots[0].durationSteps).toBe(4)
    expect(slots[4].notes).toEqual([])
  })

  it('subdivides bracketed groups evenly across their token span', () => {
    // 4 top-level tokens -> 4 steps each; [c2 eb2] fills steps 0 and 2
    const slots = compileStrudelPattern('[c2 eb2] ~ [f2 g2] ~')
    expect(slots[0].notes).toEqual(['C2'])
    expect(slots[2].notes).toEqual(['Eb2'])
    expect(slots[0].velocity).toBeGreaterThan(slots[2].velocity)
    expect(slots[8].notes).toEqual(['F2'])
    expect(slots[10].notes).toEqual(['G2'])
  })

  it('expands multipliers evenly within the token span', () => {
    // 4 tokens -> 4 steps each; c2*4 hits steps 0, 1, 2, 3
    const slots = compileStrudelPattern('c2*4 ~ ~ ~')
    expect(slots[0].notes).toEqual(['C2'])
    expect(slots[1].notes).toEqual(['C2'])
    expect(slots[2].notes).toEqual(['C2'])
    expect(slots[3].notes).toEqual(['C2'])
    expect(slots[0].velocity).toBeGreaterThan(slots[1].velocity)
    expect(slots[4].notes).toEqual([])
  })

  it('alternates angle-bracket tokens per bar cycle', () => {
    const c0 = compileStrudelPattern('<c2 eb2 f2> ~ ~ ~', 0)
    const c1 = compileStrudelPattern('<c2 eb2 f2> ~ ~ ~', 1)
    const c2 = compileStrudelPattern('<c2 eb2 f2> ~ ~ ~', 2)
    const c3 = compileStrudelPattern('<c2 eb2 f2> ~ ~ ~', 3)
    expect(c0[0].notes).toEqual(['C2'])
    expect(c1[0].notes).toEqual(['Eb2'])
    expect(c2[0].notes).toEqual(['F2'])
    expect(c3[0].notes).toEqual(['C2'])
  })

  it('compiles full-bar Euclidean rhythms for single notes and chords', () => {
    const euc = compileStrudelPattern('c3(5,16)', 0, 16)
    const activeSteps = euc
      .map((s, idx) => (s.notes.length > 0 ? idx : -1))
      .filter((idx) => idx >= 0)
    expect(activeSteps).toEqual([0, 3, 6, 9, 12])
    expect(euc[0].notes).toEqual(['C3'])

    const chordEuc = compileStrudelPattern('[c3,eb3,g3](3,8)', 0, 16)
    const chordHits = chordEuc.filter((s) => s.notes.length === 3)
    expect(chordHits).toHaveLength(6) // 3 pulses per 8 steps repeated twice across 16 steps
  })

  it('compiles Euclidean tokens embedded within multi-token patterns', () => {
    const slots = compileStrudelPattern('c2(2,4) ~ g2 ~', 0, 16)
    expect(slots[0].notes).toEqual(['C2'])
    expect(slots[2].notes).toEqual(['C2'])
    expect(slots[8].notes).toEqual(['G2'])
  })

  it('compiles every built-in STRUDEL_PRESETS entry cleanly', () => {
    for (const preset of STRUDEL_PRESETS) {
      const slots = compileStrudelPattern(preset.code, 0, 16)
      expect(slots).toHaveLength(16)
      const hitCount = slots.filter((s) => s.notes.length > 0).length
      expect(hitCount).toBeGreaterThan(0)
    }
  })
})
