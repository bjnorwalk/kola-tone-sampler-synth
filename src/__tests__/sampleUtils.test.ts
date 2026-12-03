import { describe, expect, it } from 'vitest'
import {
  audioBufferToWavBlob,
  detectTransients,
  extractPeaks,
  normalizeAudioBuffer,
  reverseAudioBuffer,
  sliceAudioBuffer,
} from '../audio/sampleUtils'

function createFakeAudioBuffer(
  channels: Float32Array[],
  sampleRate = 44100
): AudioBuffer {
  const length = channels[0]?.length ?? 0
  return {
    sampleRate,
    length,
    duration: length / sampleRate,
    numberOfChannels: channels.length,
    getChannelData: (ch: number) => channels[ch],
    copyFromChannel: () => {},
    copyToChannel: () => {},
  } as unknown as AudioBuffer
}

function createFakeAudioContext(): BaseAudioContext {
  return {
    createBuffer: (numChannels: number, length: number, sampleRate: number) => {
      const chs = Array.from({ length: numChannels }, () => new Float32Array(length))
      return createFakeAudioBuffer(chs, sampleRate)
    },
  } as unknown as BaseAudioContext
}

async function readBlobBytes(blob: Blob): Promise<Uint8Array> {
  if (typeof blob.arrayBuffer === 'function') {
    return new Uint8Array(await blob.arrayBuffer())
  }
  return await new Promise<Uint8Array>((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(new Uint8Array(reader.result as ArrayBuffer))
    reader.onerror = () => reject(reader.error)
    reader.readAsArrayBuffer(blob)
  })
}

function readAscii(view: DataView, offset: number, len: number): string {
  let out = ''
  for (let i = 0; i < len; i++) {
    out += String.fromCharCode(view.getUint8(offset + i))
  }
  return out
}

describe('sampleUtils', () => {
  it('extracts normalized waveform peaks and handles empty buffers', () => {
    const empty = createFakeAudioBuffer([new Float32Array(0)])
    expect(extractPeaks(empty, 8)).toEqual(new Array(8).fill(0))

    const samples = new Float32Array(16)
    samples.fill(0.25, 0, 4)
    samples.fill(-0.5, 4, 8)
    samples.fill(0.125, 8, 12)
    samples.fill(0.0, 12, 16)

    const peaks = extractPeaks(createFakeAudioBuffer([samples]), 4)
    expect(peaks).toHaveLength(4)
    expect(peaks[0]).toBeCloseTo(0.5, 5)
    expect(peaks[1]).toBeCloseTo(1.0, 5)
    expect(peaks[2]).toBeCloseTo(0.25, 5)
    expect(peaks[3]).toBeCloseTo(0.0, 5)
  })

  it('reverses all channels without mutating the source buffer', () => {
    const ctx = createFakeAudioContext()
    const left = new Float32Array([0.1, 0.2, 0.3, 0.4])
    const right = new Float32Array([-1.0, -0.5, 0.5, 1.0])
    const src = createFakeAudioBuffer([left, right], 44100)

    const rev = reverseAudioBuffer(ctx, src)
    expect(Array.from(rev.getChannelData(0)).map((v) => Number(v.toFixed(2)))).toEqual([
      0.4, 0.3, 0.2, 0.1,
    ])
    expect(Array.from(rev.getChannelData(1)).map((v) => Number(v.toFixed(2)))).toEqual([
      1.0, 0.5, -0.5, -1.0,
    ])
    expect(src.getChannelData(0)[0]).toBeCloseTo(0.1, 5)
  })

  it('normalizes peak amplitude to targetPeak and leaves silence unchanged', () => {
    const ctx = createFakeAudioContext()
    const quiet = createFakeAudioBuffer([
      new Float32Array([0.1, -0.2, 0.05]),
      new Float32Array([0.05, 0.1, -0.1]),
    ])

    const norm = normalizeAudioBuffer(ctx, quiet, 0.94)
    expect(norm.getChannelData(0)[1]).toBeCloseTo(-0.94, 4)
    expect(norm.getChannelData(0)[0]).toBeCloseTo(0.47, 4)
    expect(norm.getChannelData(1)[0]).toBeCloseTo(0.235, 4)

    const silent = createFakeAudioBuffer([new Float32Array(64)])
    expect(normalizeAudioBuffer(ctx, silent)).toBe(silent)
  })

  it('slices audio regions with 2ms edge micro-fades and enforces min length', () => {
    const ctx = createFakeAudioContext()
    const sr = 44100
    const len = 4410 // 100ms
    const data = new Float32Array(len).fill(0.8)
    const buf = createFakeAudioBuffer([data], sr)

    const sliced = sliceAudioBuffer(ctx, buf, 0.25, 0.75)
    expect(sliced.length).toBe(Math.floor(0.75 * len) - Math.floor(0.25 * len))
    const out = sliced.getChannelData(0)
    // Edge micro-fades prevent clicks
    expect(out[0]).toBe(0)
    expect(out[out.length - 1]).toBe(0)
    // Interior remains untouched
    expect(out[Math.floor(out.length / 2)]).toBeCloseTo(0.8, 5)

    // Tiny slice clamps to at least 256 samples
    const tiny = sliceAudioBuffer(ctx, buf, 0.5, 0.501)
    expect(tiny.length).toBe(256)
  })

  it('detects rhythmic transient onsets and falls back to equal slices for steady pads', () => {
    const sr = 10000 // hop = 100 samples (10ms)
    const total = sr * 1 // 1.0s = 100 frames
    const perc = new Float32Array(total)

    // Place 4 sharp transient bursts at 0.02s, 0.26s, 0.52s, 0.76s
    const hitSec = [0.02, 0.26, 0.52, 0.76]
    for (const t of hitSec) {
      const start = Math.floor(t * sr)
      for (let i = 0; i < 300 && start + i < total; i++) {
        perc[start + i] = Math.exp(-i / 120) * 0.95
      }
    }

    const detected = detectTransients(createFakeAudioBuffer([perc], sr), 4)
    expect(detected).toHaveLength(4)
    expect(detected[0]).toBe(0)
    // Transients should be sorted ascending and close to 0.26, 0.52, 0.76
    for (let i = 1; i < detected.length; i++) {
      expect(detected[i]).toBeGreaterThan(detected[i - 1])
    }
    expect(Math.abs(detected[1] - 0.26)).toBeLessThan(0.04)
    expect(Math.abs(detected[2] - 0.52)).toBeLessThan(0.04)
    expect(Math.abs(detected[3] - 0.76)).toBeLessThan(0.04)

    // Steady constant amplitude has no flux spikes -> falls back to equal divisions
    const pad = new Float32Array(total).fill(0.4)
    const fallback = detectTransients(createFakeAudioBuffer([pad], sr), 4)
    expect(fallback).toEqual([0, 0.25, 0.5, 0.75])
  })

  it('encodes valid RIFF/WAVE 16-bit PCM WAV headers and sample data', async () => {
    const left = new Float32Array([0, 1.0, -1.0, 0.5])
    const right = new Float32Array([-0.5, 0.25, 1.5, -1.5]) // tests clamping too
    const buf = createFakeAudioBuffer([left, right], 48000)

    const blob = audioBufferToWavBlob(buf)
    expect(blob.type).toBe('audio/wav')

    const bytes = await readBlobBytes(blob)
    const dataSize = 4 * 2 * 2 // 4 frames * 2 ch * 2 bytes = 16
    expect(bytes.byteLength).toBe(44 + dataSize)

    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
    expect(readAscii(view, 0, 4)).toBe('RIFF')
    expect(view.getUint32(4, true)).toBe(36 + dataSize)
    expect(readAscii(view, 8, 4)).toBe('WAVE')
    expect(readAscii(view, 12, 4)).toBe('fmt ')
    expect(view.getUint32(16, true)).toBe(16)
    expect(view.getUint16(20, true)).toBe(1) // PCM
    expect(view.getUint16(22, true)).toBe(2) // stereo
    expect(view.getUint32(24, true)).toBe(48000)
    expect(view.getUint32(28, true)).toBe(48000 * 4) // byteRate
    expect(view.getUint16(32, true)).toBe(4) // blockAlign
    expect(view.getUint16(34, true)).toBe(16) // bitsPerSample
    expect(readAscii(view, 36, 4)).toBe('data')
    expect(view.getUint32(40, true)).toBe(dataSize)

    // Interleaved samples: [L0, R0, L1, R1, L2, R2, L3, R3]
    expect(view.getInt16(44, true)).toBe(0)
    expect(view.getInt16(46, true)).toBe(-16384)
    expect(view.getInt16(48, true)).toBe(32767)
    expect(view.getInt16(52, true)).toBe(-32768)
    expect(view.getInt16(54, true)).toBe(32767) // clamped +1.5
    expect(view.getInt16(58, true)).toBe(-32768) // clamped -1.5
  })
})
