import type { PatternData, SequenceStep } from '../types/audio'

function makeSteps(length: 16 | 32, activeIndices: number[], accentIndices: number[] = []): SequenceStep[] {
  const arr: SequenceStep[] = Array.from({ length }, () => ({
    active: false,
    velocity: 0.85,
    pitchOffset: 0,
  }))
  activeIndices.forEach((idx) => {
    if (idx >= 0 && idx < length) {
      arr[idx].active = true
      arr[idx].velocity = accentIndices.includes(idx) ? 1 : 0.78
    }
  })
  return arr
}

export interface DemoBeatPreset {
  name: string
  bpm: number
  swing: number
  synthPresetIndex: number
  pattern: PatternData
}

export const DEMO_BEATS: DemoBeatPreset[] = [
  {
    name: 'BOOM BAP 92',
    bpm: 92,
    swing: 0.28,
    synthPresetIndex: 3, // Lo-Fi Rhodes
    pattern: {
      id: 0,
      name: 'BOOM BAP 92',
      length: 16,
      padSteps: {
        A0: makeSteps(16, [0, 7, 10], [0, 10]),
        A2: makeSteps(16, [4, 12], [4, 12]),
        A4: makeSteps(16, [0, 2, 4, 6, 8, 10, 12, 14], [0, 4, 8, 12]),
        A5: makeSteps(16, [15]),
        A6: makeSteps(16, [9]),
        A9: makeSteps(16, [0], [0]),
        A10: makeSteps(16, [8], [8]),
        A11: makeSteps(16, [14]),
      },
      synthNotes: [
        { id: 'bb-1', step: 0, note: 'C2', durationSteps: 4, velocity: 0.88 },
        { id: 'bb-2', step: 6, note: 'Eb2', durationSteps: 2, velocity: 0.72 },
        { id: 'bb-3', step: 8, note: 'F2', durationSteps: 4, velocity: 0.85 },
        { id: 'bb-4', step: 14, note: 'G2', durationSteps: 2, velocity: 0.78 },
      ],
    },
  },
  {
    name: 'LO-FI MIDNIGHT',
    bpm: 82,
    swing: 0.36,
    synthPresetIndex: 0, // Warm Juno Pad
    pattern: {
      id: 1,
      name: 'LO-FI MIDNIGHT',
      length: 16,
      padSteps: {
        A1: makeSteps(16, [0, 10], [0]),
        A2: makeSteps(16, [4, 12], [4, 12]),
        A7: makeSteps(16, [2, 6, 10, 14]),
        A4: makeSteps(16, [0, 4, 8, 12]),
        A9: makeSteps(16, [0]),
        A12: makeSteps(16, [10]),
        A14: makeSteps(16, [14]),
      },
      synthNotes: [
        { id: 'lf-1', step: 0, note: 'C3', durationSteps: 6, velocity: 0.72 },
        { id: 'lf-2', step: 0, note: 'G3', durationSteps: 6, velocity: 0.65 },
        { id: 'lf-3', step: 8, note: 'Bb2', durationSteps: 6, velocity: 0.7 },
        { id: 'lf-4', step: 8, note: 'F3', durationSteps: 6, velocity: 0.62 },
      ],
    },
  },
  {
    name: 'UK GARAGE 130',
    bpm: 130,
    swing: 0.44,
    synthPresetIndex: 1, // 808 Sub Glide
    pattern: {
      id: 2,
      name: 'UK GARAGE 130',
      length: 16,
      padSteps: {
        A0: makeSteps(16, [0, 10], [0]),
        A3: makeSteps(16, [4, 12], [4, 12]),
        A4: makeSteps(16, [2, 3, 6, 10, 11, 14]),
        A5: makeSteps(16, [7, 15]),
        A6: makeSteps(16, [5, 13]),
        A13: makeSteps(16, [0, 6]),
      },
      synthNotes: [
        { id: 'uk-1', step: 0, note: 'C2', durationSteps: 3, velocity: 0.95 },
        { id: 'uk-2', step: 3, note: 'Eb2', durationSteps: 3, velocity: 0.84 },
        { id: 'uk-3', step: 7, note: 'G2', durationSteps: 2, velocity: 0.88 },
        { id: 'uk-4', step: 10, note: 'F2', durationSteps: 3, velocity: 0.9 },
        { id: 'uk-5', step: 14, note: 'Bb1', durationSteps: 2, velocity: 0.82 },
      ],
    },
  },
  {
    name: 'ACID ELECTRO',
    bpm: 124,
    swing: 0.08,
    synthPresetIndex: 2, // Acid 303 Squelch
    pattern: {
      id: 3,
      name: 'ACID ELECTRO',
      length: 16,
      padSteps: {
        A0: makeSteps(16, [0, 4, 8, 12], [0, 4, 8, 12]),
        A2: makeSteps(16, [4, 12]),
        A3: makeSteps(16, [12]),
        A4: makeSteps(16, [0, 2, 4, 6, 8, 10, 12, 14]),
        A5: makeSteps(16, [2, 6, 10, 14]),
        A8: makeSteps(16, [0, 10]),
      },
      synthNotes: [
        { id: 'ac-1', step: 0, note: 'C2', durationSteps: 2, velocity: 1.0 },
        { id: 'ac-2', step: 2, note: 'C3', durationSteps: 1, velocity: 0.78 },
        { id: 'ac-3', step: 3, note: 'Eb2', durationSteps: 2, velocity: 0.9 },
        { id: 'ac-4', step: 6, note: 'G2', durationSteps: 2, velocity: 0.85 },
        { id: 'ac-5', step: 8, note: 'C2', durationSteps: 2, velocity: 1.0 },
        { id: 'ac-6', step: 10, note: 'Bb2', durationSteps: 1, velocity: 0.82 },
        { id: 'ac-7', step: 11, note: 'G2', durationSteps: 2, velocity: 0.92 },
        { id: 'ac-8', step: 14, note: 'F2', durationSteps: 2, velocity: 0.88 },
      ],
    },
  },
]

export function createEmptyPattern(id: number): PatternData {
  return {
    id,
    name: `PATTERN ${id + 1}`,
    length: 16,
    padSteps: {},
    synthNotes: [],
  }
}
