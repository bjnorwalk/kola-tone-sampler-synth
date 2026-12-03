// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('../audio/engine', () => ({
  audioEngine: {
    releaseAllSynthNotes: vi.fn(),
    applySynthParams: vi.fn(),
    triggerSynthAttackRelease: vi.fn(),
  },
}))

import {
  decodePatchFromUrl,
  encodePatchToShareUrl,
  exportPatchesJson,
  morphSynthParams,
  parseImportedPatchesJson,
} from '../audio/patchTools'
import { SYNTH_PRESETS } from '../audio/synthPresets'
import type { SynthParams } from '../types/audio'

describe('patchTools', () => {
  beforeEach(() => {
    window.history.replaceState({}, '', 'http://localhost:3000/')
  })

  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('round-trips a SynthParams patch through URL query encoding and decoding', () => {
    const custom: SynthParams = {
      ...SYNTH_PRESETS[0],
      presetName: 'Juno ⇄ Midnight 🎹',
      filterCutoff: 1420,
      filterResonance: 7.4,
      drive: 0.38,
      reverbMix: 0.55,
      junoChorus: 'I+II',
    }

    const shareUrl = encodePatchToShareUrl(custom)
    const parsedUrl = new URL(shareUrl)
    const rawToken = parsedUrl.searchParams.get('patch')
    expect(rawToken).toBeTruthy()
    // Base64URL must not contain +, /, or =
    expect(rawToken).not.toMatch(/[+/=]/)

    window.history.replaceState({}, '', `${parsedUrl.pathname}${parsedUrl.search}`)
    const decoded = decodePatchFromUrl()
    expect(decoded).not.toBeNull()
    expect(decoded?.presetName).toBe(custom.presetName)
    expect(decoded?.filterCutoff).toBe(1420)
    expect(decoded?.filterResonance).toBe(7.4)
    expect(decoded?.junoChorus).toBe('I+II')
    expect(decoded?.reverbMix).toBe(0.55)
  })

  it('returns null when URL has no patch param or corrupted encoding', () => {
    expect(decodePatchFromUrl()).toBeNull()

    window.history.replaceState({}, '', '/?patch=%%%invalid-base64%%%')
    expect(decodePatchFromUrl()).toBeNull()

    const badJson = btoa('{not-json')
    window.history.replaceState({}, '', `/?patch=${badJson}`)
    expect(decodePatchFromUrl()).toBeNull()
  })

  it('parses JSON patch banks, raw arrays, and single-patch objects with defaults', () => {
    const patchA: SynthParams = {
      ...SYNTH_PRESETS[0],
      presetName: 'Acid Lead A',
      filterCutoff: 950,
    }
    const patchB: SynthParams = {
      ...SYNTH_PRESETS[1],
      presetName: 'Warm Pad B',
      reverbMix: 0.72,
    }

    // Exported SynthLib bank wrapper format
    const bankJson = JSON.stringify({
      app: 'KOLA // TONE SynthLib',
      version: 1,
      patches: [patchA, patchB],
    })
    const fromBank = parseImportedPatchesJson(bankJson)
    expect(fromBank).toHaveLength(2)
    expect(fromBank[0].presetName).toBe('Acid Lead A')
    expect(fromBank[1].reverbMix).toBe(0.72)

    // Raw array format with partial fields
    const fromArray = parseImportedPatchesJson(
      JSON.stringify([{ filterCutoff: 640 }, { presetName: '  Trimmed  ', drive: 0.4 }])
    )
    expect(fromArray).toHaveLength(2)
    expect(fromArray[0].presetName).toBe('Imported Patch 1')
    expect(fromArray[0].synthModel).toBe('Custom')
    expect(fromArray[0].filterCutoff).toBe(640)
    expect(fromArray[0].oscType).toBe(SYNTH_PRESETS[0].oscType)
    expect(fromArray[1].presetName).toBe('Trimmed')

    // Single patch object
    const fromSingle = parseImportedPatchesJson(
      JSON.stringify({ presetName: 'Solo Sub', subLevel: 0.9 })
    )
    expect(fromSingle).toHaveLength(1)
    expect(fromSingle[0].presetName).toBe('Solo Sub')
    expect(fromSingle[0].subLevel).toBe(0.9)

    // Unrecognized object yields empty array
    expect(parseImportedPatchesJson(JSON.stringify({ hello: 'world' }))).toEqual([])
  })

  it('exports patches as a downloadable JSON blob', () => {
    const createObjUrl = vi.fn(() => 'blob:mock-patches')
    const revokeObjUrl = vi.fn()
    vi.stubGlobal('URL', {
      ...URL,
      createObjectURL: createObjUrl,
      revokeObjectURL: revokeObjUrl,
    })

    const clickSpy = vi
      .spyOn(HTMLAnchorElement.prototype, 'click')
      .mockImplementation(() => {})

    exportPatchesJson([SYNTH_PRESETS[0]], 'test-bank.json')

    expect(createObjUrl).toHaveBeenCalledTimes(1)
    expect(clickSpy).toHaveBeenCalledTimes(1)
    expect(revokeObjUrl).toHaveBeenCalledWith('blob:mock-patches')
  })

  it('morphs continuous parameters smoothly with logarithmic cutoff interpolation', () => {
    const a: SynthParams = {
      ...SYNTH_PRESETS[0],
      presetName: 'Dark Sub',
      filterCutoff: 200,
      drive: 0,
      reverbMix: 0.1,
    }
    const b: SynthParams = {
      ...SYNTH_PRESETS[0],
      presetName: 'Bright Air',
      filterCutoff: 3200,
      drive: 0.8,
      reverbMix: 0.7,
    }

    const start = morphSynthParams(a, b, 0)
    expect(start.presetName).toBe('Dark Sub')
    expect(start.filterCutoff).toBe(200)

    const end = morphSynthParams(a, b, 1)
    expect(end.presetName).toBe('Bright Air')
    expect(end.filterCutoff).toBe(3200)

    const mid = morphSynthParams(a, b, 0.5)
    // Geometric mean of 200 and 3200 is sqrt(640000) = 800
    expect(mid.filterCutoff).toBe(800)
    expect(mid.drive).toBeCloseTo(0.4, 2)
    expect(mid.reverbMix).toBeCloseTo(0.4, 2)
    expect(mid.presetName).toContain('⇄')
  })
})
