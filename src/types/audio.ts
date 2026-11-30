export type BankId = 'A' | 'B' | 'C' | 'D'

export type AppMode = 'sample' | 'synth' | 'sequence' | 'perform'

export type PadPlayMode = 'oneshot' | 'gate' | 'loop'

export interface PadData {
  id: string
  bank: BankId
  index: number
  name: string
  color: string
  hasSample: boolean
  duration: number
  trimStart: number
  trimEnd: number
  pitch: number
  volume: number
  pan: number
  tone: number
  attack: number
  release: number
  reverse: boolean
  playMode: PadPlayMode
  chokeGroup: number
  peaks: number[]
}

export type SynthEngineType = 'poly' | 'fm' | 'duo' | 'mono'

export type SynthOscType =
  | 'sawtooth'
  | 'square'
  | 'triangle'
  | 'sine'
  | 'fatsawtooth'
  | 'fatsquare'

export type ScaleName = 'chromatic' | 'minor' | 'major' | 'dorian' | 'pentatonic' | 'blues'

export type NoteName = 'C' | 'C#' | 'D' | 'D#' | 'E' | 'F' | 'F#' | 'G' | 'G#' | 'A' | 'A#' | 'B'

export interface SynthParams {
  presetName: string
  engine: SynthEngineType
  oscType: SynthOscType
  detune: number
  fmHarmonicity: number
  fmModIndex: number
  filterType: 'lowpass' | 'bandpass' | 'highpass'
  filterCutoff: number
  filterResonance: number
  filterEnvAmount: number
  attack: number
  decay: number
  sustain: number
  release: number
  glide: number
  lfoRate: number
  lfoDepth: number
  chorusMix: number
  delayMix: number
  delayTime: '8n' | '8n.' | '16n' | '4n'
  reverbMix: number
  drive: number
  volume: number
  octave: number
  arpEnabled: boolean
  arpMode: 'up' | 'down' | 'updown' | 'random'
  arpRate: '8n' | '16n' | '32n'
  scaleLock: ScaleName
  rootNote: NoteName
}

export interface SequenceStep {
  active: boolean
  velocity: number
  pitchOffset: number
}

export interface SynthNoteEvent {
  id: string
  step: number
  note: string
  durationSteps: number
  velocity: number
}

export interface PatternData {
  id: number
  name: string
  length: 16 | 32
  padSteps: Record<string, SequenceStep[]>
  synthNotes: SynthNoteEvent[]
}

export type PerformFxId =
  | 'stutter'
  | 'crush'
  | 'lpf'
  | 'hpf'
  | 'delay'
  | 'reverb'
  | 'vibrato'
  | 'drive'

export interface PerformFxUnitState {
  amount: number
  hold: boolean
}

export type PerformFxState = Record<PerformFxId, PerformFxUnitState>

export const BANKS: BankId[] = ['A', 'B', 'C', 'D']

export const PAD_KEYS: string[] = [
  '1', '2', '3', '4',
  'Q', 'W', 'E', 'R',
  'A', 'S', 'D', 'F',
  'Z', 'X', 'C', 'V',
]

export const PAD_COLORS: string[] = [
  '#FF4D2E', '#FF4D2E', '#FF7A2E', '#FF7A2E',
  '#FFB020', '#FFB020', '#F5D033', '#F5D033',
  '#2CEAA3', '#2CEAA3', '#20C4CB', '#20C4CB',
  '#3B82F6', '#3B82F6', '#A855F7', '#EC4899',
]

export const NOTES_ORDER: NoteName[] = [
  'C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B',
]

export const SCALE_INTERVALS: Record<ScaleName, number[]> = {
  chromatic: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11],
  minor: [0, 2, 3, 5, 7, 8, 10],
  major: [0, 2, 4, 5, 7, 9, 11],
  dorian: [0, 2, 3, 5, 7, 9, 10],
  pentatonic: [0, 3, 5, 7, 10],
  blues: [0, 3, 5, 6, 7, 10],
}
