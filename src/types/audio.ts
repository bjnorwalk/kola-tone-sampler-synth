export type BankId = 'A' | 'B' | 'C' | 'D'

export type AppMode = 'sample' | 'synth' | 'sequence' | 'mix' | 'perform'

export type MixerChannelId = 'A' | 'B' | 'C' | 'D' | 'synth'

export interface MixerChannelState {
  volume: number // -30..+6 dB
  pan: number // -1..1
  mute: boolean
  solo: boolean
  eqLow: number // -12..+12 dB
  eqMid: number // -12..+12 dB
  eqHigh: number // -12..+12 dB
  reverbSend: number // 0..1
  delaySend: number // 0..1
}

export type MixerState = Record<MixerChannelId, MixerChannelState>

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
  bpmSync?: boolean
  originalBpm?: number
  peaks: number[]
}

export type SynthEngineType = 'poly' | 'fm' | 'duo' | 'mono' | 'sampler'

export type SynthOscType =
  | 'sawtooth'
  | 'square'
  | 'triangle'
  | 'sine'
  | 'fatsawtooth'
  | 'fatsquare'

export type SynthPatchCategory = 'BASS' | 'KEYS' | 'PAD' | 'LEAD' | 'PLUCK' | 'ACID' | 'FX'

export type SynthModelTag =
  | 'Juno-106'
  | 'TB-303'
  | 'SH-101'
  | 'DX7'
  | 'Prophet-5'
  | 'CS-80'
  | 'Moog'
  | 'OP-1 Field'
  | 'Dub Box'
  | 'Custom'

export type JunoChorusMode = 'off' | 'I' | 'II' | 'I+II'

export type LfoTarget = 'filter' | 'pitch' | 'amp'

export type LfoWaveform = 'sine' | 'triangle' | 'square' | 'sawtooth'

export type LfoSyncDivision = '2n' | '4n' | '8n' | '8n.' | '16n'

export type ScaleName = 'chromatic' | 'minor' | 'major' | 'dorian' | 'pentatonic' | 'blues'

export type NoteName = 'C' | 'C#' | 'D' | 'D#' | 'E' | 'F' | 'F#' | 'G' | 'G#' | 'A' | 'A#' | 'B'

export interface SynthParams {
  presetName: string
  category?: SynthPatchCategory
  synthModel?: SynthModelTag
  tags?: string[]
  description?: string
  engine: SynthEngineType
  oscType: SynthOscType
  detune: number
  osc2Level?: number // 0..1 independent second oscillator level
  osc2Semi?: number // -24..+24 semitones interval (e.g. 0, +7 fifth, +12 octave)
  osc2Type?: SynthOscType
  subLevel: number // 0..1 (-1 octave sub oscillator, Juno-106 / SH-101 style)
  noiseLevel: number // 0..1 (analog noise layer)
  samplePadId?: string // Pad ID used when engine === 'sampler' (e.g. 'B0' Aeoner Lo-Fi Piano)
  sampleRootNote?: string // Native pitch of the sample (e.g. 'C3', 'F3')
  sampleStart?: number // 0..0.75 normalized sample start offset
  sampleLoop?: boolean // Loop sustain while held
  sampleReverse?: boolean // Reverse sample playback
  fmHarmonicity: number
  fmModIndex: number
  hpfLevel: 0 | 1 | 2 | 3 // Juno-106 4-position HPF
  filterType: 'lowpass' | 'bandpass' | 'highpass'
  filterCutoff: number
  filterResonance: number
  filterEnvAmount: number
  filterDecay: number
  attack: number
  decay: number
  sustain: number
  release: number
  glide: number
  lfoRate: number
  lfoDepth: number
  lfoTarget: LfoTarget
  lfoWaveform: LfoWaveform
  lfoSync?: boolean
  lfoDivision?: LfoSyncDivision
  junoChorus: JunoChorusMode
  chorusMix: number
  delayMix: number
  delayTime: '8n' | '8n.' | '16n' | '4n'
  reverbMix: number
  phaserMix?: number // 0..1 Stereo Phaser stompbox
  lofiMix?: number // 0..1 Tape Lo-Fi / Bitcrush warmth stompbox
  eqLow?: number // -12..+12 dB synth tilt/low EQ
  eqHigh?: number // -12..+12 dB synth tilt/high EQ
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
