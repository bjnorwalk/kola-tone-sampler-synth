// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from 'vitest'
import {
  clearSessionState,
  importKolaProjectFile,
  loadSessionState,
  saveSessionState,
  type SavedSessionState,
} from '../storage/projectStore'
import { SYNTH_PRESETS } from '../audio/synthPresets'
import { createEmptyPattern } from '../audio/demoBeats'
import { INITIAL_MIXER } from '../state/defaults'

function makeSampleSession(): SavedSessionState {
  const pat = createEmptyPattern(0)
  pat.padSteps.A0 = Array.from({ length: 16 }, (_, idx) => ({
    active: idx % 4 === 0,
    velocity: 0.9,
    pitchOffset: 0,
  }))
  return {
    version: 1,
    savedAt: 1700000000000,
    bpm: 124,
    swing: 0.18,
    activePatternIndex: 2,
    songModeEnabled: true,
    songChain: [0, 1, 2],
    patterns: [pat],
    synthParams: { ...SYNTH_PRESETS[0], filterCutoff: 2450 },
    strudelCode: 'c2 eb2 g2 bb2',
    strudelCodeB: '[c3,eb3,g3] ~',
    strudelEnabledB: true,
    mixer: structuredClone(INITIAL_MIXER),
    padOverrides: {
      A0: {
        id: 'A0',
        name: 'PUNCH KICK',
        color: '#FF4D2E',
        trimStart: 0.05,
        trimEnd: 0.95,
        pitch: -2,
        volume: 1.5,
        pan: -0.2,
        tone: 0.1,
        attack: 0.002,
        release: 0.15,
        reverse: false,
        playMode: 'oneshot',
        chokeGroup: 1,
        bpmSync: false,
        originalBpm: 92,
      },
    },
  }
}

describe('projectStore (jsdom)', () => {
  beforeEach(() => {
    localStorage.clear()
  })

  it('saves, loads, and clears complete workstation session state', () => {
    expect(loadSessionState()).toBeNull()

    const session = makeSampleSession()
    saveSessionState(session)

    const loaded = loadSessionState()
    expect(loaded).not.toBeNull()
    expect(loaded?.bpm).toBe(124)
    expect(loaded?.swing).toBe(0.18)
    expect(loaded?.activePatternIndex).toBe(2)
    expect(loaded?.songChain).toEqual([0, 1, 2])
    expect(loaded?.synthParams.filterCutoff).toBe(2450)
    expect(loaded?.padOverrides.A0.name).toBe('PUNCH KICK')
    expect(loaded?.patterns[0].padSteps.A0[0].active).toBe(true)

    clearSessionState()
    expect(loadSessionState()).toBeNull()
  })

  it('recovers gracefully by returning null on corrupt JSON or invalid schema', () => {
    localStorage.setItem('kola-tone-session-v1', '{broken-json')
    expect(loadSessionState()).toBeNull()

    localStorage.setItem(
      'kola-tone-session-v1',
      JSON.stringify({ version: 99, patterns: [] })
    )
    expect(loadSessionState()).toBeNull()

    localStorage.setItem(
      'kola-tone-session-v1',
      JSON.stringify({ version: 1, patterns: 'not-an-array' })
    )
    expect(loadSessionState()).toBeNull()

    localStorage.setItem('kola-tone-session-v1', 'null')
    expect(loadSessionState()).toBeNull()
  })

  it('imports a valid .kola.json project bundle and rejects malformed bundles', async () => {
    const session = makeSampleSession()
    const validBundle = JSON.stringify({
      format: 'kola-tone-project',
      version: 1,
      exportedAt: new Date().toISOString(),
      session,
      customPads: [],
    })
    const validFile = {
      text: async () => validBundle,
    } as unknown as File

    const imported = await importKolaProjectFile(validFile)
    expect(imported.bpm).toBe(124)
    expect(loadSessionState()?.bpm).toBe(124)

    const invalidFile = {
      text: async () => JSON.stringify({ format: 'wrong-app', session }),
    } as unknown as File
    await expect(importKolaProjectFile(invalidFile)).rejects.toThrow(
      'Invalid .kola.json project file'
    )

    const corruptFile = {
      text: async () => '{bad json',
    } as unknown as File
    await expect(importKolaProjectFile(corruptFile)).rejects.toThrow()
  })
})
