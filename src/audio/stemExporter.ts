import {
  BANKS,
  type BankId,
  type MixerChannelId,
  type MixerState,
  type PadData,
  type PatternData,
  type SynthParams,
} from '../types/audio'

/**
 * Minimal structural interface matching Web Audio AudioBuffer so the offline renderer
 * runs deterministically in browsers as well as Node / Vitest without Web Audio mocks.
 */
export interface SampleChannelBuffer {
  sampleRate: number
  length: number
  numberOfChannels: number
  getChannelData(channel: number): Float32Array
}

export type ExportScope = 'pattern' | 'song'

export interface OfflineRenderOptions {
  patterns: PatternData[]
  activePatternIndex: number
  songChain: number[]
  scope: ExportScope
  bpm: number
  swing: number
  pads: PadData[]
  mixer: MixerState
  getPadBuffer: (padId: string) => SampleChannelBuffer | undefined
  synthParams?: SynthParams
  masterVolumeDb?: number
  sampleRate?: number
  tailSeconds?: number
}

export interface RenderedStem {
  id: BankId | 'synth' | 'master'
  filename: string
  left: Float32Array
  right: Float32Array
  wavBytes: Uint8Array
  peak: number
}

export interface OfflineMixdownResult {
  sampleRate: number
  totalFrames: number
  durationSec: number
  patternSequence: number[]
  master: RenderedStem
  stems: RenderedStem[]
}

export interface ZipEntry {
  name: string
  data: Uint8Array
}

function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val))
}

function dbToGain(db: number): number {
  return Math.pow(10, db / 20)
}

/**
 * Equal-power stereo panning matching the Web Audio StereoPannerNode specification.
 * For stereo inputs: pan=0 is transparent; pan=-1 collapses to hard Left (R=0);
 * pan=+1 collapses to hard Right (L=0).
 */
function applyStereoPan(
  inL: number,
  inR: number,
  pan: number,
  isMono: boolean
): [number, number] {
  const p = clamp(pan, -1, 1)
  if (isMono) {
    const x = (p + 1) * 0.5
    const angle = x * Math.PI * 0.5
    return [inL * Math.cos(angle), inL * Math.sin(angle)]
  }
  if (p <= 0) {
    const x = p + 1
    const angle = x * Math.PI * 0.5
    const gainL = Math.cos(angle)
    const gainR = Math.sin(angle)
    return [inL + inR * gainL, inR * gainR]
  }
  const x = p
  const angle = x * Math.PI * 0.5
  const gainL = Math.cos(angle)
  const gainR = Math.sin(angle)
  return [inL * gainL, inR + inL * gainR]
}

const NOTE_SEMITONES: Record<string, number> = {
  C: 0,
  'C#': 1,
  Db: 1,
  D: 2,
  'D#': 3,
  Eb: 3,
  E: 4,
  F: 5,
  'F#': 6,
  Gb: 6,
  G: 7,
  'G#': 8,
  Ab: 8,
  A: 9,
  'A#': 10,
  Bb: 10,
  B: 11,
}

export function noteToFrequency(note: string): number | null {
  const match = note.trim().match(/^([A-Ga-g])([#b]?)(-?\d)$/)
  if (!match) return null
  const key = `${match[1].toUpperCase()}${match[2]}`
  const semi = NOTE_SEMITONES[key]
  if (semi === undefined) return null
  const octave = parseInt(match[3], 10)
  const midi = (octave + 1) * 12 + semi
  return 440 * Math.pow(2, (midi - 69) / 12)
}

function sampleOsc(phase: number, oscType: SynthParams['oscType']): number {
  const p = phase - Math.floor(phase)
  switch (oscType) {
    case 'sine':
      return Math.sin(p * Math.PI * 2)
    case 'triangle':
      return 1 - 4 * Math.abs(Math.round(p - 0.25) - (p - 0.25))
    case 'square':
    case 'fatsquare':
      return p < 0.5 ? 0.75 : -0.75
    case 'sawtooth':
    case 'fatsawtooth':
    default:
      return 2 * p - 1
  }
}

/**
 * Computes the start time (seconds) of a 16th-note step inside a pattern,
 * applying swing offset to odd 16th steps.
 */
export function computeStepStartTimeSec(
  patternStartSec: number,
  step: number,
  bpm: number,
  swing: number
): number {
  const stepDurSec = 60 / clamp(bpm, 40, 220) / 4
  const swingDelay = step % 2 === 1 ? clamp(swing, 0, 0.75) * stepDurSec * 0.5 : 0
  return patternStartSec + step * stepDurSec + swingDelay
}

function computePeak(left: Float32Array, right: Float32Array): number {
  let peak = 0
  for (let i = 0; i < left.length; i++) {
    const aL = Math.abs(left[i])
    const aR = Math.abs(right[i])
    if (aL > peak) peak = aL
    if (aR > peak) peak = aR
  }
  return peak
}

function applyChannelStrip(
  left: Float32Array,
  right: Float32Array,
  volumeDb: number,
  pan: number
): void {
  const gain = dbToGain(clamp(volumeDb, -48, 12))
  const clampedPan = clamp(pan, -1, 1)
  const needsPan = Math.abs(clampedPan) > 0.0001

  for (let i = 0; i < left.length; i++) {
    const l = left[i] * gain
    const r = right[i] * gain
    if (needsPan) {
      const [pL, pR] = applyStereoPan(l, r, clampedPan, false)
      left[i] = pL
      right[i] = pR
    } else {
      left[i] = l
      right[i] = r
    }
  }
}

/**
 * Encodes stereo Float32 PCM buffers into a standard 16-bit little-endian WAV Uint8Array.
 */
export function encodeStereoPcmWav(
  left: Float32Array,
  right: Float32Array,
  sampleRate: number
): Uint8Array {
  const length = Math.min(left.length, right.length)
  const numChannels = 2
  const bytesPerSample = 2
  const blockAlign = numChannels * bytesPerSample
  const dataSize = length * blockAlign
  const buffer = new ArrayBuffer(44 + dataSize)
  const view = new DataView(buffer)

  const writeAscii = (offset: number, str: string) => {
    for (let i = 0; i < str.length; i++) {
      view.setUint8(offset + i, str.charCodeAt(i))
    }
  }

  writeAscii(0, 'RIFF')
  view.setUint32(4, 36 + dataSize, true)
  writeAscii(8, 'WAVE')
  writeAscii(12, 'fmt ')
  view.setUint32(16, 16, true) // PCM header size
  view.setUint16(20, 1, true) // PCM format
  view.setUint16(22, numChannels, true)
  view.setUint32(24, sampleRate, true)
  view.setUint32(28, sampleRate * blockAlign, true)
  view.setUint16(32, blockAlign, true)
  view.setUint16(34, 16, true) // bits per sample
  writeAscii(36, 'data')
  view.setUint32(40, dataSize, true)

  let offset = 44
  for (let i = 0; i < length; i++) {
    const sL = clamp(left[i], -1, 1)
    const sR = clamp(right[i], -1, 1)
    view.setInt16(offset, sL < 0 ? Math.round(sL * 0x8000) : Math.round(sL * 0x7fff), true)
    view.setInt16(offset + 2, sR < 0 ? Math.round(sR * 0x8000) : Math.round(sR * 0x7fff), true)
    offset += 4
  }

  return new Uint8Array(buffer)
}

interface ScheduledPadTrigger {
  startTimeSec: number
  pad: PadData
  buffer: SampleChannelBuffer
  velocity: number
  pitchOffset: number
  chokeStopTimeSec?: number
}

interface ScheduledSynthTrigger {
  startTimeSec: number
  durationSec: number
  frequency: number
  velocity: number
}

/**
 * Deterministically renders either the Active Pattern or Full Song Chain into stereo
 * 16-bit PCM WAV buffers for the Master bus and every non-empty Bank stem (Bank_A..D)
 * plus optional Synth stem.
 */
export function renderOfflineMixdown(options: OfflineRenderOptions): OfflineMixdownResult {
  const sampleRate = Math.max(8000, Math.round(options.sampleRate ?? 44100))
  const bpm = clamp(options.bpm || 92, 40, 220)
  const swing = clamp(options.swing || 0, 0, 0.75)
  const stepDurSec = 60 / bpm / 4
  const tailSeconds = Math.max(0, options.tailSeconds ?? 0.35)

  const safeActiveIdx = clamp(
    options.activePatternIndex,
    0,
    Math.max(0, options.patterns.length - 1)
  )

  const validChain = options.songChain.filter(
    (idx) => idx >= 0 && idx < options.patterns.length
  )
  const patternSequence =
    options.scope === 'song' && validChain.length > 0 ? validChain : [safeActiveIdx]

  const anySolo = (['A', 'B', 'C', 'D', 'synth'] as MixerChannelId[]).some((id) =>
    Boolean(options.mixer[id]?.solo)
  )
  const isChannelAudible = (id: MixerChannelId): boolean => {
    const ch = options.mixer[id]
    if (!ch) return true
    return anySolo ? Boolean(ch.solo) : !ch.mute
  }

  const padById = new Map<string, PadData>()
  options.pads.forEach((p) => padById.set(p.id, p))

  const padTriggers: ScheduledPadTrigger[] = []
  const synthTriggers: ScheduledSynthTrigger[] = []

  let cursorSec = 0
  for (const patIdx of patternSequence) {
    const pat = options.patterns[patIdx]
    if (!pat) continue

    for (let step = 0; step < pat.length; step++) {
      const stepTimeSec = computeStepStartTimeSec(cursorSec, step, bpm, swing)
      for (const [padId, steps] of Object.entries(pat.padSteps)) {
        const cell = steps[step]
        if (!cell?.active) continue
        const pad = padById.get(padId)
        if (!pad || !pad.hasSample) continue
        if (!isChannelAudible(pad.bank)) continue
        const buffer = options.getPadBuffer(pad.id)
        if (!buffer || buffer.length === 0) continue

        padTriggers.push({
          startTimeSec: stepTimeSec,
          pad,
          buffer,
          velocity: clamp(cell.velocity ?? 0.85, 0, 1.5),
          pitchOffset: cell.pitchOffset ?? 0,
        })
      }
    }

    if (options.synthParams && isChannelAudible('synth') && pat.synthNotes.length > 0) {
      for (const ev of pat.synthNotes) {
        if (ev.step < 0 || ev.step >= pat.length) continue
        const freq = noteToFrequency(ev.note)
        if (!freq) continue
        const startTimeSec = computeStepStartTimeSec(cursorSec, ev.step, bpm, swing)
        const durationSec = Math.max(0.04, Math.max(1, ev.durationSteps) * stepDurSec * 0.92)
        synthTriggers.push({
          startTimeSec,
          durationSec,
          frequency: freq,
          velocity: clamp(ev.velocity ?? 0.85, 0, 1.5),
        })
      }
    }

    cursorSec += pat.length * stepDurSec
  }

  const durationSec = cursorSec + tailSeconds
  const totalFrames = Math.max(1, Math.ceil(durationSec * sampleRate))

  // Resolve choke groups chronologically
  padTriggers.sort((a, b) => a.startTimeSec - b.startTimeSec)
  for (let i = 0; i < padTriggers.length; i++) {
    const ev = padTriggers[i]
    if (ev.pad.chokeGroup <= 0) continue
    for (let j = i + 1; j < padTriggers.length; j++) {
      const later = padTriggers[j]
      if (
        later.pad.chokeGroup === ev.pad.chokeGroup &&
        later.startTimeSec > ev.startTimeSec
      ) {
        ev.chokeStopTimeSec = later.startTimeSec
        break
      }
    }
  }

  // Allocate per-bank stereo buffers
  const bankBuffers: Record<BankId, { left: Float32Array; right: Float32Array }> = {
    A: { left: new Float32Array(totalFrames), right: new Float32Array(totalFrames) },
    B: { left: new Float32Array(totalFrames), right: new Float32Array(totalFrames) },
    C: { left: new Float32Array(totalFrames), right: new Float32Array(totalFrames) },
    D: { left: new Float32Array(totalFrames), right: new Float32Array(totalFrames) },
  }

  // Render every scheduled pad trigger into its Bank stereo buffer
  const chokeFadeFrames = Math.max(1, Math.round(0.01 * sampleRate))

  for (const ev of padTriggers) {
    const { pad, buffer } = ev
    const srcLen = buffer.length
    const isMono = buffer.numberOfChannels <= 1
    const srcL = buffer.getChannelData(0)
    const srcR = isMono ? srcL : buffer.getChannelData(1)

    const trimStartRatio = clamp(pad.trimStart ?? 0, 0, 0.99)
    const trimEndRatio = clamp(pad.trimEnd ?? 1, trimStartRatio + 0.005, 1)
    const srcStart = Math.floor(trimStartRatio * srcLen)
    const srcEnd = Math.max(srcStart + 1, Math.floor(trimEndRatio * srcLen))
    const regionSrcLen = srcEnd - srcStart

    const semitones = (pad.pitch ?? 0) + ev.pitchOffset
    const bpmScale =
      pad.bpmSync && pad.originalBpm && pad.originalBpm > 0
        ? clamp(bpm / pad.originalBpm, 0.5, 2.0)
        : 1
    const playbackRate = Math.pow(2, semitones / 12) * bpmScale
    const srcStep = (buffer.sampleRate / sampleRate) * playbackRate

    const startFrame = Math.max(0, Math.round(ev.startTimeSec * sampleRate))
    if (startFrame >= totalFrames) continue

    const naturalOutFrames = Math.max(1, Math.floor(regionSrcLen / srcStep))
    const chokeFrame =
      ev.chokeStopTimeSec !== undefined
        ? Math.max(startFrame, Math.round(ev.chokeStopTimeSec * sampleRate))
        : null
    const maxEndFrame = Math.min(
      totalFrames,
      chokeFrame !== null
        ? Math.min(startFrame + naturalOutFrames, chokeFrame + chokeFadeFrames)
        : startFrame + naturalOutFrames
    )
    const renderFrames = maxEndFrame - startFrame
    if (renderFrames <= 0) continue

    const padGain = dbToGain(clamp(pad.volume ?? 0, -48, 12)) * ev.velocity
    const attackFrames =
      pad.attack > 0.0005 ? Math.round(pad.attack * sampleRate) : 0
    const releaseFrames =
      pad.release > 0.0005
        ? Math.min(Math.round(pad.release * sampleRate), Math.floor(naturalOutFrames * 0.45))
        : 0
    const releaseStartOffset = naturalOutFrames - releaseFrames

    const dstL = bankBuffers[pad.bank].left
    const dstR = bankBuffers[pad.bank].right
    const pan = clamp(pad.pan ?? 0, -1, 1)

    for (let i = 0; i < renderFrames; i++) {
      const logicalPos = srcStart + i * srcStep
      const mappedPos = pad.reverse ? srcLen - 1 - logicalPos : logicalPos

      const idx0 = clamp(Math.floor(mappedPos), 0, srcLen - 1)
      const idx1 = clamp(idx0 + 1, 0, srcLen - 1)
      const frac = mappedPos - Math.floor(mappedPos)

      const sampleL = srcL[idx0] + (srcL[idx1] - srcL[idx0]) * frac
      const sampleR = isMono
        ? sampleL
        : srcR[idx0] + (srcR[idx1] - srcR[idx0]) * frac

      let env = 1
      if (attackFrames > 0 && i < attackFrames) {
        env *= i / attackFrames
      }
      if (releaseFrames > 0 && i >= releaseStartOffset) {
        env *= Math.max(0, (naturalOutFrames - i) / releaseFrames)
      }
      if (chokeFrame !== null && startFrame + i >= chokeFrame) {
        const cf = 1 - (startFrame + i - chokeFrame) / chokeFadeFrames
        env *= Math.max(0, cf)
      }

      const [panL, panR] = applyStereoPan(sampleL, sampleR, pan, isMono)
      const outIdx = startFrame + i
      dstL[outIdx] += panL * padGain * env
      dstR[outIdx] += panR * padGain * env
    }
  }

  // Optional deterministic offline Synth stem rendering
  const synthL = new Float32Array(totalFrames)
  const synthR = new Float32Array(totalFrames)
  if (options.synthParams && synthTriggers.length > 0) {
    const sp = options.synthParams
    const synthGain = dbToGain(clamp(sp.volume ?? -6, -36, 6)) * 0.32
    const atkSec = clamp(sp.attack ?? 0.02, 0.002, 2.5)
    const decSec = clamp(sp.decay ?? 0.35, 0.01, 3.0)
    const sus = clamp(sp.sustain ?? 0.6, 0, 1)
    const relSec = clamp(sp.release ?? 0.4, 0.02, 3.0)
    const cutoff = clamp(sp.filterCutoff ?? 2200, 60, 16000)
    const rc = 1 / (2 * Math.PI * cutoff)
    const dt = 1 / sampleRate
    const alpha = clamp(dt / (rc + dt), 0.005, 1)

    for (const ev of synthTriggers) {
      const startFrame = Math.max(0, Math.round(ev.startTimeSec * sampleRate))
      const noteFrames = Math.max(1, Math.round(ev.durationSec * sampleRate))
      const relFrames = Math.max(1, Math.round(relSec * sampleRate))
      const voiceEnd = Math.min(totalFrames, startFrame + noteFrames + relFrames)
      const atkFrames = Math.max(1, Math.round(atkSec * sampleRate))
      const decFrames = Math.max(1, Math.round(decSec * sampleRate))

      let phase = 0
      let subPhase = 0
      let osc2Phase = 0
      let lpState = 0
      const phaseInc = ev.frequency / sampleRate
      const subInc = (ev.frequency * 0.5) / sampleRate
      const osc2Inc =
        (ev.frequency * Math.pow(2, (sp.osc2Semi ?? 7) / 12)) / sampleRate
      const subMix = clamp(sp.subLevel ?? 0, 0, 1) * 0.5
      const osc2Mix = clamp(sp.osc2Level ?? 0, 0, 1) * 0.5

      for (let frame = startFrame; frame < voiceEnd; frame++) {
        const local = frame - startFrame
        let env = sus
        if (local < atkFrames) {
          env = local / atkFrames
        } else if (local < atkFrames + decFrames) {
          const t = (local - atkFrames) / decFrames
          env = 1 - (1 - sus) * t
        }
        if (local >= noteFrames) {
          const relT = (local - noteFrames) / relFrames
          env *= Math.max(0, 1 - relT)
        }

        let raw = sampleOsc(phase, sp.oscType)
        if (subMix > 0.01) raw += sampleOsc(subPhase, 'square') * subMix
        if (osc2Mix > 0.01) raw += sampleOsc(osc2Phase, sp.osc2Type ?? 'sawtooth') * osc2Mix

        lpState += alpha * (raw - lpState)
        const val = lpState * env * ev.velocity * synthGain
        synthL[frame] += val
        synthR[frame] += val

        phase += phaseInc
        subPhase += subInc
        osc2Phase += osc2Inc
      }
    }

    const synthMix = options.mixer.synth
    if (synthMix) {
      applyChannelStrip(synthL, synthR, synthMix.volume, synthMix.pan)
    }
  }

  // Apply per-bank mixer volume/pan, build non-empty stems, and sum into Master
  const masterL = new Float32Array(totalFrames)
  const masterR = new Float32Array(totalFrames)
  const stems: RenderedStem[] = []

  for (const bank of BANKS) {
    if (!isChannelAudible(bank)) continue
    const { left, right } = bankBuffers[bank]
    const rawPeak = computePeak(left, right)
    if (rawPeak <= 1e-6) continue

    const ch = options.mixer[bank]
    if (ch) {
      applyChannelStrip(left, right, ch.volume, ch.pan)
    }

    const postPeak = computePeak(left, right)
    if (postPeak <= 1e-6) continue

    for (let i = 0; i < totalFrames; i++) {
      masterL[i] += left[i]
      masterR[i] += right[i]
    }

    stems.push({
      id: bank,
      filename: `Bank_${bank}.wav`,
      left,
      right,
      wavBytes: encodeStereoPcmWav(left, right, sampleRate),
      peak: postPeak,
    })
  }

  const synthPeak = computePeak(synthL, synthR)
  if (synthPeak > 1e-6) {
    for (let i = 0; i < totalFrames; i++) {
      masterL[i] += synthL[i]
      masterR[i] += synthR[i]
    }
    stems.push({
      id: 'synth',
      filename: 'Synth.wav',
      left: synthL,
      right: synthR,
      wavBytes: encodeStereoPcmWav(synthL, synthR, sampleRate),
      peak: synthPeak,
    })
  }

  // Apply Master gain and peak protection (leaves sub-0.99 signals strictly linear)
  const masterGain = dbToGain(clamp(options.masterVolumeDb ?? 0, -36, 12))
  if (Math.abs(masterGain - 1) > 1e-5) {
    for (let i = 0; i < totalFrames; i++) {
      masterL[i] *= masterGain
      masterR[i] *= masterGain
    }
  }

  let masterPeak = computePeak(masterL, masterR)
  if (masterPeak > 0.99) {
    const scale = 0.98 / masterPeak
    for (let i = 0; i < totalFrames; i++) {
      masterL[i] *= scale
      masterR[i] *= scale
    }
    masterPeak = 0.98
  }

  const master: RenderedStem = {
    id: 'master',
    filename: 'Master.wav',
    left: masterL,
    right: masterR,
    wavBytes: encodeStereoPcmWav(masterL, masterR, sampleRate),
    peak: masterPeak,
  }

  return {
    sampleRate,
    totalFrames,
    durationSec,
    patternSequence,
    master,
    stems,
  }
}

// ==================== ZERO-DEPENDENCY STANDARD UNCOMPRESSED ZIP WRITER ====================

const CRC32_TABLE = (() => {
  const table = new Uint32Array(256)
  for (let i = 0; i < 256; i++) {
    let c = i
    for (let k = 0; k < 8; k++) {
      c = (c & 1) !== 0 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
    }
    table[i] = c >>> 0
  }
  return table
})()

export function crc32(data: Uint8Array): number {
  let crc = 0xffffffff
  for (let i = 0; i < data.length; i++) {
    crc = CRC32_TABLE[(crc ^ data[i]) & 0xff] ^ (crc >>> 8)
  }
  return (crc ^ 0xffffffff) >>> 0
}

function encodeDosDateTime(date: Date): { dosTime: number; dosDate: number } {
  const year = Math.max(1980, date.getFullYear())
  const dosTime =
    ((date.getHours() & 0x1f) << 11) |
    ((date.getMinutes() & 0x3f) << 5) |
    ((Math.floor(date.getSeconds() / 2)) & 0x1f)
  const dosDate =
    (((year - 1980) & 0x7f) << 9) |
    (((date.getMonth() + 1) & 0x0f) << 5) |
    (date.getDate() & 0x1f)
  return { dosTime, dosDate }
}

/**
 * Builds a standard uncompressed (STORE, method 0) PKZIP archive with valid Local File
 * Headers, IEEE CRC-32 checksums, Central Directory Headers, and End of Central Directory.
 */
export function buildZipArchive(entries: ZipEntry[], timestamp = new Date()): Uint8Array {
  const encoder = new TextEncoder()
  const { dosTime, dosDate } = encodeDosDateTime(timestamp)

  const prepared = entries.map((entry) => {
    const nameBytes = encoder.encode(entry.name)
    const checksum = crc32(entry.data)
    return {
      nameBytes,
      data: entry.data,
      checksum,
      localHeaderOffset: 0,
    }
  })

  let localTotalSize = 0
  let centralTotalSize = 0
  for (const item of prepared) {
    item.localHeaderOffset = localTotalSize
    localTotalSize += 30 + item.nameBytes.length + item.data.length
    centralTotalSize += 46 + item.nameBytes.length
  }

  const totalSize = localTotalSize + centralTotalSize + 22
  const out = new Uint8Array(totalSize)
  const view = new DataView(out.buffer)

  // Write Local File Headers + raw file payloads
  let offset = 0
  for (const item of prepared) {
    view.setUint32(offset, 0x04034b50, true) // Local file header signature
    view.setUint16(offset + 4, 20, true) // Version needed to extract (2.0)
    view.setUint16(offset + 6, 0x0800, true) // General purpose bit flag (UTF-8)
    view.setUint16(offset + 8, 0, true) // Compression method: 0 (STORE)
    view.setUint16(offset + 10, dosTime, true)
    view.setUint16(offset + 12, dosDate, true)
    view.setUint32(offset + 14, item.checksum, true)
    view.setUint32(offset + 18, item.data.length, true) // Compressed size
    view.setUint32(offset + 22, item.data.length, true) // Uncompressed size
    view.setUint16(offset + 26, item.nameBytes.length, true)
    view.setUint16(offset + 28, 0, true) // Extra field length
    out.set(item.nameBytes, offset + 30)
    offset += 30 + item.nameBytes.length

    out.set(item.data, offset)
    offset += item.data.length
  }

  // Write Central Directory File Headers
  const centralDirOffset = offset
  for (const item of prepared) {
    view.setUint32(offset, 0x02014b50, true) // Central directory header signature
    view.setUint16(offset + 4, 20, true) // Version made by
    view.setUint16(offset + 6, 20, true) // Version needed to extract
    view.setUint16(offset + 8, 0x0800, true) // General purpose bit flag (UTF-8)
    view.setUint16(offset + 10, 0, true) // Compression method: 0 (STORE)
    view.setUint16(offset + 12, dosTime, true)
    view.setUint16(offset + 14, dosDate, true)
    view.setUint32(offset + 16, item.checksum, true)
    view.setUint32(offset + 20, item.data.length, true)
    view.setUint32(offset + 24, item.data.length, true)
    view.setUint16(offset + 28, item.nameBytes.length, true)
    view.setUint16(offset + 30, 0, true) // Extra field length
    view.setUint16(offset + 32, 0, true) // File comment length
    view.setUint16(offset + 34, 0, true) // Disk number start
    view.setUint16(offset + 36, 0, true) // Internal file attributes
    view.setUint32(offset + 38, 0, true) // External file attributes
    view.setUint32(offset + 42, item.localHeaderOffset, true)
    out.set(item.nameBytes, offset + 46)
    offset += 46 + item.nameBytes.length
  }

  // Write End of Central Directory Record (EOCD)
  view.setUint32(offset, 0x06054b50, true)
  view.setUint16(offset + 4, 0, true) // Disk number
  view.setUint16(offset + 6, 0, true) // Start disk
  view.setUint16(offset + 8, prepared.length, true) // Entries on this disk
  view.setUint16(offset + 10, prepared.length, true) // Total entries
  view.setUint32(offset + 12, centralTotalSize, true) // Central directory size
  view.setUint32(offset + 16, centralDirOffset, true) // Central directory offset
  view.setUint16(offset + 20, 0, true) // ZIP comment length

  return out
}

export function buildStemsZipArchive(result: OfflineMixdownResult): Uint8Array {
  const entries: ZipEntry[] = [
    { name: result.master.filename, data: result.master.wavBytes },
    ...result.stems.map((stem) => ({
      name: stem.filename,
      data: stem.wavBytes,
    })),
  ]
  return buildZipArchive(entries)
}

export function downloadBytes(bytes: Uint8Array, filename: string, mimeType: string): void {
  const copy = new Uint8Array(bytes.byteLength)
  copy.set(bytes)
  const blob = new Blob([copy.buffer], { type: mimeType })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  a.click()
  URL.revokeObjectURL(url)
}
