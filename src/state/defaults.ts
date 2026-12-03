import {
  BANKS,
  type MixerChannelState,
  type MixerState,
  type PadData,
  type PatternData,
  type PerformFxState,
} from '../types/audio'
import { DEMO_BEATS, createEmptyPattern } from '../audio/demoBeats'
import { createEmptyPad } from '../audio/starterKits'
import type { SavedPadOverride } from '../storage/projectStore'

export const DEFAULT_MIXER_CHANNEL: MixerChannelState = {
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

export const INITIAL_MIXER: MixerState = {
  A: { ...DEFAULT_MIXER_CHANNEL },
  B: { ...DEFAULT_MIXER_CHANNEL },
  C: { ...DEFAULT_MIXER_CHANNEL },
  D: { ...DEFAULT_MIXER_CHANNEL },
  synth: { ...DEFAULT_MIXER_CHANNEL },
}

export const INITIAL_FX: PerformFxState = {
  stutter: { amount: 0, hold: false },
  crush: { amount: 0, hold: false },
  lpf: { amount: 0, hold: false },
  hpf: { amount: 0, hold: false },
  delay: { amount: 0, hold: false },
  reverb: { amount: 0, hold: false },
  vibrato: { amount: 0, hold: false },
  drive: { amount: 0, hold: false },
}

export const SYNTH_KEY_MAP = [
  'a', 'w', 's', 'e', 'd', 'f', 't', 'g', 'y', 'h', 'u', 'j', 'k',
]

export function buildInitialPads(): PadData[] {
  const all: PadData[] = []
  BANKS.forEach((bank) => {
    for (let i = 0; i < 16; i++) {
      all.push(createEmptyPad(bank, i))
    }
  })
  return all
}

export function buildInitialPatterns(): PatternData[] {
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

export function extractPadOverrides(pads: PadData[]): Record<string, SavedPadOverride> {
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
  return padOverrides
}
