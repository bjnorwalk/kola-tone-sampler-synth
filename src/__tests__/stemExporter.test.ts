import { describe, expect, it } from 'vitest'
import {
  buildStemsZipArchive,
  buildZipArchive,
  computeStepStartTimeSec,
  crc32,
  encodeStereoPcmWav,
  noteToFrequency,
  renderOfflineMixdown,
  type SampleChannelBuffer,
} from '../audio/stemExporter'
import { createEmptyPad } from '../audio/starterKits'
import { createEmptyPattern } from '../audio/demoBeats'
import { SYNTH_PRESETS } from '../audio/synthPresets'
import { INITIAL_MIXER } from '../state/defaults'
import type { MixerState, PadData, PatternData } from '../types/audio'

function makeSampleBuffer(
  leftVal: number,
  rightVal: number,
  frames = 220,
  sampleRate = 11025
): SampleChannelBuffer {
  const left = new Float32Array(frames).fill(leftVal)
  const right = new Float32Array(frames).fill(rightVal)
  return {
    sampleRate,
    length: frames,
    numberOfChannels: 2,
    getChannelData: (ch: number) => (ch === 0 ? left : right),
  }
}

function makeTestPad(
  bank: 'A' | 'B' | 'C' | 'D',
  index: number,
  overrides?: Partial<PadData>
): PadData {
  return {
    ...createEmptyPad(bank, index),
    hasSample: true,
    duration: 0.02,
    name: `${bank}${index}_HIT`,
    ...overrides,
  }
}

function makeStepArray(activeSteps: number[], length: 16 | 32 = 16) {
  return Array.from({ length }, (_, step) => ({
    active: activeSteps.includes(step),
    velocity: 1.0,
    pitchOffset: 0,
  }))
}

function readAscii(view: DataView, offset: number, len: number): string {
  let out = ''
  for (let i = 0; i < len; i++) out += String.fromCharCode(view.getUint8(offset + i))
  return out
}

interface ParsedZipEntry {
  name: string
  data: Uint8Array
  crc32: number
  method: number
}

function parseZipArchive(zip: Uint8Array): ParsedZipEntry[] {
  const view = new DataView(zip.buffer, zip.byteOffset, zip.byteLength)
  const eocdOffset = zip.byteLength - 22
  expect(view.getUint32(eocdOffset, true)).toBe(0x06054b50)

  const diskEntries = view.getUint16(eocdOffset + 8, true)
  const totalEntries = view.getUint16(eocdOffset + 10, true)
  const centralSize = view.getUint32(eocdOffset + 12, true)
  const centralOffset = view.getUint32(eocdOffset + 16, true)

  expect(diskEntries).toBe(totalEntries)
  expect(centralOffset + centralSize).toBe(eocdOffset)

  const decoder = new TextDecoder()
  const entries: ParsedZipEntry[] = []
  let cdPos = centralOffset

  for (let i = 0; i < totalEntries; i++) {
    expect(view.getUint32(cdPos, true)).toBe(0x02014b50)
    const method = view.getUint16(cdPos + 10, true)
    const cdCrc = view.getUint32(cdPos + 16, true)
    const compSize = view.getUint32(cdPos + 20, true)
    const uncompSize = view.getUint32(cdPos + 24, true)
    const nameLen = view.getUint16(cdPos + 28, true)
    const extraLen = view.getUint16(cdPos + 30, true)
    const commentLen = view.getUint16(cdPos + 32, true)
    const localHeaderOffset = view.getUint32(cdPos + 42, true)
    const cdName = decoder.decode(zip.subarray(cdPos + 46, cdPos + 46 + nameLen))

    expect(compSize).toBe(uncompSize)

    // Validate matching Local File Header
    expect(view.getUint32(localHeaderOffset, true)).toBe(0x04034b50)
    const lhMethod = view.getUint16(localHeaderOffset + 8, true)
    const lhCrc = view.getUint32(localHeaderOffset + 14, true)
    const lhCompSize = view.getUint32(localHeaderOffset + 18, true)
    const lhUncompSize = view.getUint32(localHeaderOffset + 22, true)
    const lhNameLen = view.getUint16(localHeaderOffset + 26, true)
    const lhExtraLen = view.getUint16(localHeaderOffset + 28, true)
    const lhName = decoder.decode(
      zip.subarray(localHeaderOffset + 30, localHeaderOffset + 30 + lhNameLen)
    )

    expect(lhName).toBe(cdName)
    expect(lhMethod).toBe(method)
    expect(lhCrc).toBe(cdCrc)
    expect(lhCompSize).toBe(compSize)
    expect(lhUncompSize).toBe(uncompSize)

    const payloadStart = localHeaderOffset + 30 + lhNameLen + lhExtraLen
    const payload = zip.subarray(payloadStart, payloadStart + uncompSize)
    expect(crc32(payload)).toBe(cdCrc)

    entries.push({ name: cdName, data: payload, crc32: cdCrc, method })
    cdPos += 46 + nameLen + extraLen + commentLen
  }

  expect(cdPos).toBe(eocdOffset)
  return entries
}

describe('stemExporter', () => {
  it('converts scientific note names to frequencies accurately', () => {
    expect(noteToFrequency('A4')).toBeCloseTo(440, 4)
    expect(noteToFrequency('C4')).toBeCloseTo(261.6256, 3)
    expect(noteToFrequency('C#4')).toBeCloseTo(noteToFrequency('Db4')!, 5)
    expect(noteToFrequency('bb2')).toBeCloseTo(116.5409, 3)
    expect(noteToFrequency('invalid')).toBeNull()
  })

  it('computes 16th-note step timings with swing applied only to odd steps', () => {
    // At 120 BPM, 16th note = 0.125s
    expect(computeStepStartTimeSec(0, 0, 120, 0.5)).toBeCloseTo(0, 6)
    expect(computeStepStartTimeSec(0, 2, 120, 0.5)).toBeCloseTo(0.25, 6)
    // Odd step 1: 0.125 + 0.5 * 0.125 * 0.5 = 0.15625
    expect(computeStepStartTimeSec(0, 1, 120, 0.5)).toBeCloseTo(0.15625, 6)
  })

  it('encodes valid stereo 16-bit PCM WAV headers and samples', () => {
    const wav = encodeStereoPcmWav(
      new Float32Array([0, 0.5, -1.0]),
      new Float32Array([1.0, -0.5, 0]),
      22050
    )
    expect(wav.byteLength).toBe(44 + 3 * 4)
    const view = new DataView(wav.buffer)
    expect(readAscii(view, 0, 4)).toBe('RIFF')
    expect(view.getUint32(4, true)).toBe(36 + 12)
    expect(readAscii(view, 8, 4)).toBe('WAVE')
    expect(readAscii(view, 12, 4)).toBe('fmt ')
    expect(view.getUint16(20, true)).toBe(1)
    expect(view.getUint16(22, true)).toBe(2)
    expect(view.getUint32(24, true)).toBe(22050)
    expect(view.getUint16(34, true)).toBe(16)
    expect(readAscii(view, 36, 4)).toBe('data')
    expect(view.getUint32(40, true)).toBe(12)
    expect(view.getInt16(44, true)).toBe(0)
    expect(view.getInt16(46, true)).toBe(32767)
    expect(view.getInt16(52, true)).toBe(-32768)
  })

  it('renders isolated Bank + Synth stems whose linear sum matches Master', () => {
    const padA = makeTestPad('A', 0, { attack: 0, release: 0 })
    const padB = makeTestPad('B', 0, { attack: 0, release: 0 })
    const pat: PatternData = {
      ...createEmptyPattern(0),
      padSteps: {
        A0: makeStepArray([0]),
        B0: makeStepArray([0, 4]),
      },
      synthNotes: [
        { id: 'n1', step: 2, note: 'C3', durationSteps: 2, velocity: 0.8 },
      ],
    }

    const buffers: Record<string, SampleChannelBuffer> = {
      A0: makeSampleBuffer(0.2, 0.2, 200, 11025),
      B0: makeSampleBuffer(0.15, 0.15, 200, 11025),
    }

    const res = renderOfflineMixdown({
      patterns: [pat],
      activePatternIndex: 0,
      songChain: [],
      scope: 'pattern',
      bpm: 120,
      swing: 0,
      pads: [padA, padB],
      mixer: structuredClone(INITIAL_MIXER),
      getPadBuffer: (id) => buffers[id],
      synthParams: SYNTH_PRESETS[0],
      sampleRate: 11025,
      tailSeconds: 0.1,
    })

    expect(res.stems.map((s) => s.filename)).toEqual([
      'Bank_A.wav',
      'Bank_B.wav',
      'Synth.wav',
    ])
    expect(res.master.peak).toBeGreaterThan(0.1)
    expect(res.master.peak).toBeLessThan(0.99)

    // Below 0.99 limiter threshold, Master must equal the exact sum of all stems
    const bankA = res.stems.find((s) => s.id === 'A')!
    const bankB = res.stems.find((s) => s.id === 'B')!
    const synth = res.stems.find((s) => s.id === 'synth')!
    for (const idx of [0, 50, 150, Math.floor(0.25 * 11025) + 40]) {
      expect(res.master.left[idx]).toBeCloseTo(
        bankA.left[idx] + bankB.left[idx] + synth.left[idx],
        5
      )
      expect(res.master.right[idx]).toBeCloseTo(
        bankA.right[idx] + bankB.right[idx] + synth.right[idx],
        5
      )
    }
  })

  it('respects mixer mute, solo, and stereo pan routing across stems and master', () => {
    const padA = makeTestPad('A', 0, { attack: 0, release: 0 })
    const padB = makeTestPad('B', 0, { attack: 0, release: 0 })
    const pat: PatternData = {
      ...createEmptyPattern(0),
      padSteps: {
        A0: makeStepArray([0]),
        B0: makeStepArray([0]),
      },
      synthNotes: [],
    }
    const buffers: Record<string, SampleChannelBuffer> = {
      A0: makeSampleBuffer(0.3, 0.3, 200, 11025),
      B0: makeSampleBuffer(0.25, 0.25, 200, 11025),
    }

    // Mute Bank A -> only Bank B appears
    const mutedMixer: MixerState = structuredClone(INITIAL_MIXER)
    mutedMixer.A.mute = true
    const mutedRes = renderOfflineMixdown({
      patterns: [pat],
      activePatternIndex: 0,
      songChain: [],
      scope: 'pattern',
      bpm: 120,
      swing: 0,
      pads: [padA, padB],
      mixer: mutedMixer,
      getPadBuffer: (id) => buffers[id],
      sampleRate: 11025,
      tailSeconds: 0.05,
    })
    expect(mutedRes.stems.map((s) => s.id)).toEqual(['B'])

    // Solo Bank A with hard-left pan -> only Bank A appears, right channel is ~0
    const soloMixer: MixerState = structuredClone(INITIAL_MIXER)
    soloMixer.A.solo = true
    soloMixer.A.pan = -1
    const soloRes = renderOfflineMixdown({
      patterns: [pat],
      activePatternIndex: 0,
      songChain: [],
      scope: 'pattern',
      bpm: 120,
      swing: 0,
      pads: [padA, padB],
      mixer: soloMixer,
      getPadBuffer: (id) => buffers[id],
      sampleRate: 11025,
      tailSeconds: 0.05,
    })
    expect(soloRes.stems.map((s) => s.id)).toEqual(['A'])
    expect(soloRes.master.left[20]).toBeGreaterThan(0.5)
    expect(Math.abs(soloRes.master.right[20])).toBeLessThan(1e-5)
  })

  it('truncates earlier pad voices when a later pad triggers in the same choke group', () => {
    // At 120 BPM, step 0 = 0.0s, step 1 = 0.125s (~1378 frames at 11025 Hz)
    const openHat = makeTestPad('A', 0, { attack: 0, release: 0, chokeGroup: 1 })
    const closedHat = makeTestPad('A', 1, { attack: 0, release: 0, chokeGroup: 1 })
    const pat: PatternData = {
      ...createEmptyPattern(0),
      padSteps: {
        A0: makeStepArray([0]),
        A1: makeStepArray([1]),
      },
    }
    // Open hat lasts 0.4s (4410 frames), closed hat lasts 0.01s (110 frames)
    const buffers: Record<string, SampleChannelBuffer> = {
      A0: makeSampleBuffer(0.4, 0.4, 4410, 11025),
      A1: makeSampleBuffer(0.1, 0.1, 110, 11025),
    }

    const res = renderOfflineMixdown({
      patterns: [pat],
      activePatternIndex: 0,
      songChain: [],
      scope: 'pattern',
      bpm: 120,
      swing: 0,
      pads: [openHat, closedHat],
      mixer: structuredClone(INITIAL_MIXER),
      getPadBuffer: (id) => buffers[id],
      sampleRate: 11025,
      tailSeconds: 0.05,
    })

    // Before step 1 (frame 500): open hat is sounding at 0.4
    expect(res.master.left[500]).toBeCloseTo(0.4, 3)
    // Well after step 1 + 10ms choke fade + 10ms closed hat (frame 2200): both are silent
    expect(Math.abs(res.master.left[2200])).toBeLessThan(1e-5)
  })

  it('renders full Song Chain scope and protects hot peaks from clipping', () => {
    const padA = makeTestPad('A', 0, { attack: 0, release: 0, volume: 6 })
    const pat0: PatternData = {
      ...createEmptyPattern(0),
      padSteps: { A0: makeStepArray([0]) },
    }
    const pat1: PatternData = {
      ...createEmptyPattern(1),
      padSteps: { A0: makeStepArray([0]) },
    }
    const hotBuffer = makeSampleBuffer(0.9, 0.9, 200, 11025)

    const res = renderOfflineMixdown({
      patterns: [pat0, pat1],
      activePatternIndex: 0,
      songChain: [0, 1, 0],
      scope: 'song',
      bpm: 120,
      swing: 0,
      pads: [padA],
      mixer: structuredClone(INITIAL_MIXER),
      getPadBuffer: () => hotBuffer,
      sampleRate: 11025,
      tailSeconds: 0.1,
    })

    expect(res.patternSequence).toEqual([0, 1, 0])
    // 3 bars at 120 BPM = 3 * 2.0s + 0.1s tail = 6.1s
    expect(res.durationSec).toBeCloseTo(6.1, 3)
    expect(res.master.peak).toBeCloseTo(0.98, 4)
  })

  it('computes standard IEEE CRC-32 and creates structurally valid PKZIP stem archives', () => {
    // Official IEEE 802.3 CRC-32 check value for ASCII "123456789"
    const checkBytes = new TextEncoder().encode('123456789')
    expect(crc32(checkBytes)).toBe(0xcbf43926)

    // Direct buildZipArchive verification
    const rawZip = buildZipArchive(
      [
        { name: 'hello.txt', data: new TextEncoder().encode('KOLA // TONE') },
        { name: 'empty.bin', data: new Uint8Array(0) },
      ],
      new Date('2026-01-15T12:30:00Z')
    )
    const rawEntries = parseZipArchive(rawZip)
    expect(rawEntries.map((e) => e.name)).toEqual(['hello.txt', 'empty.bin'])
    expect(new TextDecoder().decode(rawEntries[0].data)).toBe('KOLA // TONE')
    expect(rawEntries[0].method).toBe(0) // STORE

    // End-to-end multitrack stems ZIP archive verification
    const padA = makeTestPad('A', 0, { attack: 0, release: 0 })
    const padC = makeTestPad('C', 2, { attack: 0, release: 0 })
    const pat: PatternData = {
      ...createEmptyPattern(0),
      padSteps: {
        A0: makeStepArray([0, 8]),
        C2: makeStepArray([4, 12]),
      },
      synthNotes: [{ id: 's1', step: 0, note: 'A2', durationSteps: 2, velocity: 0.9 }],
    }
    const mixdown = renderOfflineMixdown({
      patterns: [pat],
      activePatternIndex: 0,
      songChain: [],
      scope: 'pattern',
      bpm: 120,
      swing: 0,
      pads: [padA, padC],
      mixer: structuredClone(INITIAL_MIXER),
      getPadBuffer: () => makeSampleBuffer(0.25, 0.25, 160, 11025),
      synthParams: SYNTH_PRESETS[0],
      sampleRate: 11025,
      tailSeconds: 0.05,
    })

    const stemsZip = buildStemsZipArchive(mixdown)
    const parsedStems = parseZipArchive(stemsZip)
    expect(parsedStems.map((e) => e.name)).toEqual([
      'Master.wav',
      'Bank_A.wav',
      'Bank_C.wav',
      'Synth.wav',
    ])

    // Every extracted file inside the ZIP must be a valid RIFF WAVE file
    for (const entry of parsedStems) {
      const wavView = new DataView(
        entry.data.buffer,
        entry.data.byteOffset,
        entry.data.byteLength
      )
      expect(readAscii(wavView, 0, 4)).toBe('RIFF')
      expect(readAscii(wavView, 8, 4)).toBe('WAVE')
      expect(entry.data.byteLength).toBeGreaterThan(44)
    }
  })
})
