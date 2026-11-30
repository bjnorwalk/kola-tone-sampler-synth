export function extractPeaks(buffer: AudioBuffer, bars = 96): number[] {
  const channelData = buffer.getChannelData(0)
  const totalSamples = channelData.length
  if (totalSamples === 0) return new Array(bars).fill(0)

  const blockSize = Math.max(1, Math.floor(totalSamples / bars))
  const peaks: number[] = []
  let maxPeak = 0.001

  for (let i = 0; i < bars; i++) {
    const start = i * blockSize
    const end = Math.min(totalSamples, start + blockSize)
    let peak = 0
    for (let j = start; j < end; j++) {
      const val = Math.abs(channelData[j])
      if (val > peak) peak = val
    }
    peaks.push(peak)
    if (peak > maxPeak) maxPeak = peak
  }

  return peaks.map((p) => Math.min(1, p / maxPeak))
}

export function reverseAudioBuffer(
  ctx: BaseAudioContext,
  buffer: AudioBuffer
): AudioBuffer {
  const reversed = ctx.createBuffer(
    buffer.numberOfChannels,
    buffer.length,
    buffer.sampleRate
  )
  for (let ch = 0; ch < buffer.numberOfChannels; ch++) {
    const src = buffer.getChannelData(ch)
    const dst = reversed.getChannelData(ch)
    for (let i = 0, len = src.length; i < len; i++) {
      dst[i] = src[len - 1 - i]
    }
  }
  return reversed
}

export function normalizeAudioBuffer(
  ctx: BaseAudioContext,
  buffer: AudioBuffer,
  targetPeak = 0.94
): AudioBuffer {
  let maxAbs = 0
  for (let ch = 0; ch < buffer.numberOfChannels; ch++) {
    const data = buffer.getChannelData(ch)
    for (let i = 0; i < data.length; i++) {
      const a = Math.abs(data[i])
      if (a > maxAbs) maxAbs = a
    }
  }
  if (maxAbs < 0.0001) return buffer

  const gain = targetPeak / maxAbs
  const normalized = ctx.createBuffer(
    buffer.numberOfChannels,
    buffer.length,
    buffer.sampleRate
  )
  for (let ch = 0; ch < buffer.numberOfChannels; ch++) {
    const src = buffer.getChannelData(ch)
    const dst = normalized.getChannelData(ch)
    for (let i = 0; i < src.length; i++) {
      dst[i] = Math.max(-1, Math.min(1, src[i] * gain))
    }
  }
  return normalized
}

export function sliceAudioBuffer(
  ctx: BaseAudioContext,
  buffer: AudioBuffer,
  startRatio: number,
  endRatio: number
): AudioBuffer {
  const startSample = Math.max(0, Math.floor(startRatio * buffer.length))
  const endSample = Math.min(buffer.length, Math.max(startSample + 256, Math.floor(endRatio * buffer.length)))
  const sliceLen = endSample - startSample

  const sliced = ctx.createBuffer(buffer.numberOfChannels, sliceLen, buffer.sampleRate)
  for (let ch = 0; ch < buffer.numberOfChannels; ch++) {
    const src = buffer.getChannelData(ch)
    const dst = sliced.getChannelData(ch)
    for (let i = 0; i < sliceLen; i++) {
      dst[i] = src[startSample + i]
    }
    // 2ms micro-fade at edges to prevent clicks
    const fadeSamples = Math.min(Math.floor(buffer.sampleRate * 0.002), Math.floor(sliceLen / 4))
    for (let i = 0; i < fadeSamples; i++) {
      const f = i / fadeSamples
      dst[i] *= f
      dst[sliceLen - 1 - i] *= f
    }
  }
  return sliced
}

/**
 * Detects rhythmic transient points in an AudioBuffer and returns normalized [0..1] slice boundaries.
 */
export function detectTransients(buffer: AudioBuffer, targetSlices = 8): number[] {
  const data = buffer.getChannelData(0)
  const sr = buffer.sampleRate
  const hop = Math.floor(sr * 0.01) // 10ms window
  const energies: number[] = []

  for (let i = 0; i < data.length; i += hop) {
    let sum = 0
    const end = Math.min(data.length, i + hop)
    for (let j = i; j < end; j++) {
      sum += data[j] * data[j]
    }
    energies.push(Math.sqrt(sum / Math.max(1, end - i)))
  }

  const flux: { idx: number; val: number }[] = []
  for (let i = 1; i < energies.length; i++) {
    const diff = energies[i] - energies[i - 1]
    if (diff > 0.04) {
      flux.push({ idx: i, val: diff })
    }
  }

  flux.sort((a, b) => b.val - a.val)

  const minGapFrames = Math.max(6, Math.floor(energies.length / (targetSlices * 1.6)))
  const chosen: number[] = [0]

  for (const cand of flux) {
    if (chosen.length >= targetSlices) break
    const tooClose = chosen.some((c) => Math.abs(c - cand.idx) < minGapFrames)
    if (!tooClose && cand.idx < energies.length - 4) {
      chosen.push(cand.idx)
    }
  }

  // Fallback to equal division if sample has few distinct transients (e.g. a pad chord)
  if (chosen.length < Math.min(4, targetSlices)) {
    const equal: number[] = []
    for (let i = 0; i < targetSlices; i++) {
      equal.push(i / targetSlices)
    }
    return equal
  }

  chosen.sort((a, b) => a - b)
  return chosen.map((frame) => Math.min(0.98, (frame * hop) / buffer.length))
}

/**
 * Encodes an AudioBuffer into a standard 16-bit PCM WAV Blob for export/download.
 */
export function audioBufferToWavBlob(buffer: AudioBuffer): Blob {
  const numChannels = Math.min(2, buffer.numberOfChannels)
  const sampleRate = buffer.sampleRate
  const length = buffer.length
  const bytesPerSample = 2
  const blockAlign = numChannels * bytesPerSample
  const dataSize = length * blockAlign
  const arrayBuffer = new ArrayBuffer(44 + dataSize)
  const view = new DataView(arrayBuffer)

  const writeStr = (offset: number, str: string) => {
    for (let i = 0; i < str.length; i++) {
      view.setUint8(offset + i, str.charCodeAt(i))
    }
  }

  writeStr(0, 'RIFF')
  view.setUint32(4, 36 + dataSize, true)
  writeStr(8, 'WAVE')
  writeStr(12, 'fmt ')
  view.setUint32(16, 16, true)
  view.setUint16(20, 1, true)
  view.setUint16(22, numChannels, true)
  view.setUint32(24, sampleRate, true)
  view.setUint32(28, sampleRate * blockAlign, true)
  view.setUint16(32, blockAlign, true)
  view.setUint16(34, 16, true)
  writeStr(36, 'data')
  view.setUint32(40, dataSize, true)

  const channels: Float32Array[] = []
  for (let ch = 0; ch < numChannels; ch++) {
    channels.push(buffer.getChannelData(ch))
  }

  let offset = 44
  for (let i = 0; i < length; i++) {
    for (let ch = 0; ch < numChannels; ch++) {
      const sample = Math.max(-1, Math.min(1, channels[ch][i]))
      view.setInt16(offset, sample < 0 ? sample * 0x8000 : sample * 0x7fff, true)
      offset += 2
    }
  }

  return new Blob([arrayBuffer], { type: 'audio/wav' })
}
