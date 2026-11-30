import { extractPeaks } from './sampleUtils'
import { PAD_COLORS, type BankId, type PadData } from '../types/audio'

export interface GeneratedSample {
  padIndex: number
  name: string
  color: string
  chokeGroup?: number
  playMode?: 'oneshot' | 'gate' | 'loop'
  bpmSync?: boolean
  originalBpm?: number
  buffer: AudioBuffer
}

const SR = 44100

async function renderOffline(
  durationSec: number,
  build: (ctx: OfflineAudioContext) => void
): Promise<AudioBuffer> {
  const ctx = new OfflineAudioContext(2, Math.ceil(durationSec * SR), SR)
  build(ctx)
  return await ctx.startRendering()
}

function makeNoiseBuffer(ctx: BaseAudioContext, durationSec: number): AudioBuffer {
  const buf = ctx.createBuffer(2, Math.ceil(durationSec * ctx.sampleRate), ctx.sampleRate)
  for (let ch = 0; ch < 2; ch++) {
    const data = buf.getChannelData(ch)
    for (let i = 0; i < data.length; i++) {
      data[i] = Math.random() * 2 - 1
    }
  }
  return buf
}

function makeSoftClipCurve(amount = 20): Float32Array<ArrayBuffer> {
  const n = 2048
  const curve = new Float32Array(new ArrayBuffer(n * 4))
  for (let i = 0; i < n; i++) {
    const x = (i * 2) / n - 1
    curve[i] = ((3 + amount) * x * 20 * (Math.PI / 180)) / (Math.PI + amount * Math.abs(x))
  }
  return curve
}

function scheduleKick(
  ctx: OfflineAudioContext,
  start: number,
  opts: { fStart: number; fEnd: number; decay: number; drive: number; gain?: number }
) {
  const osc = ctx.createOscillator()
  const click = ctx.createOscillator()
  const clickGain = ctx.createGain()
  const amp = ctx.createGain()
  const shaper = ctx.createWaveShaper()
  shaper.curve = makeSoftClipCurve(opts.drive)

  osc.type = 'sine'
  osc.frequency.setValueAtTime(opts.fStart, start)
  osc.frequency.exponentialRampToValueAtTime(opts.fEnd, start + 0.065)
  osc.frequency.exponentialRampToValueAtTime(opts.fEnd * 0.78, start + opts.decay)

  amp.gain.setValueAtTime(0.001, start)
  amp.gain.linearRampToValueAtTime(opts.gain ?? 0.96, start + 0.004)
  amp.gain.exponentialRampToValueAtTime(0.001, start + opts.decay)

  click.type = 'triangle'
  click.frequency.setValueAtTime(1400, start)
  click.frequency.exponentialRampToValueAtTime(180, start + 0.015)
  clickGain.gain.setValueAtTime(0.35, start)
  clickGain.gain.exponentialRampToValueAtTime(0.001, start + 0.018)

  osc.connect(shaper)
  shaper.connect(amp)
  click.connect(clickGain)
  clickGain.connect(amp)
  amp.connect(ctx.destination)

  osc.start(start)
  osc.stop(start + opts.decay + 0.02)
  click.start(start)
  click.stop(start + 0.025)
}

function scheduleSnare(
  ctx: OfflineAudioContext,
  start: number,
  opts: { toneFreq: number; noiseDecay: number; hpFreq: number; gain?: number }
) {
  const noise = ctx.createBufferSource()
  noise.buffer = makeNoiseBuffer(ctx, opts.noiseDecay + 0.05)

  const hp = ctx.createBiquadFilter()
  hp.type = 'highpass'
  hp.frequency.setValueAtTime(opts.hpFreq, start)

  const bp = ctx.createBiquadFilter()
  bp.type = 'bandpass'
  bp.frequency.setValueAtTime(2200, start)
  bp.Q.setValueAtTime(0.9, start)

  const nGain = ctx.createGain()
  nGain.gain.setValueAtTime(0.001, start)
  nGain.gain.linearRampToValueAtTime((opts.gain ?? 0.85) * 0.85, start + 0.003)
  nGain.gain.exponentialRampToValueAtTime(0.001, start + opts.noiseDecay)

  noise.connect(hp)
  hp.connect(bp)
  bp.connect(nGain)
  nGain.connect(ctx.destination)
  noise.start(start)
  noise.stop(start + opts.noiseDecay + 0.02)

  // Body drum tone
  const body = ctx.createOscillator()
  const bGain = ctx.createGain()
  body.type = 'triangle'
  body.frequency.setValueAtTime(opts.toneFreq * 1.4, start)
  body.frequency.exponentialRampToValueAtTime(opts.toneFreq, start + 0.04)
  bGain.gain.setValueAtTime(0.62 * (opts.gain ?? 0.85), start)
  bGain.gain.exponentialRampToValueAtTime(0.001, start + 0.13)
  body.connect(bGain)
  bGain.connect(ctx.destination)
  body.start(start)
  body.stop(start + 0.15)
}

function scheduleHat(
  ctx: OfflineAudioContext,
  start: number,
  decay: number,
  gainVal = 0.55
) {
  const noise = ctx.createBufferSource()
  noise.buffer = makeNoiseBuffer(ctx, decay + 0.04)
  const hp = ctx.createBiquadFilter()
  hp.type = 'highpass'
  hp.frequency.setValueAtTime(7200, start)
  const peak = ctx.createBiquadFilter()
  peak.type = 'peaking'
  peak.frequency.setValueAtTime(10200, start)
  peak.gain.setValueAtTime(5, start)

  const amp = ctx.createGain()
  amp.gain.setValueAtTime(0.001, start)
  amp.gain.linearRampToValueAtTime(gainVal, start + 0.002)
  amp.gain.exponentialRampToValueAtTime(0.001, start + decay)

  noise.connect(hp)
  hp.connect(peak)
  peak.connect(amp)
  amp.connect(ctx.destination)
  noise.start(start)
  noise.stop(start + decay + 0.02)
}

function midiToFreq(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12)
}

async function renderRhodesChord(midiNotes: number[], duration = 1.45): Promise<AudioBuffer> {
  return renderOffline(duration, (ctx) => {
    const master = ctx.createGain()
    const lp = ctx.createBiquadFilter()
    lp.type = 'lowpass'
    lp.frequency.setValueAtTime(3200, 0)
    lp.frequency.exponentialRampToValueAtTime(1150, duration * 0.85)

    master.gain.setValueAtTime(0.001, 0)
    master.gain.linearRampToValueAtTime(0.85 / Math.sqrt(midiNotes.length), 0.012)
    master.gain.exponentialRampToValueAtTime(0.001, duration - 0.02)
    master.connect(lp)
    lp.connect(ctx.destination)

    midiNotes.forEach((m, idx) => {
      const freq = midiToFreq(m)
      const start = idx * 0.011 // subtle human strum
      const carrier = ctx.createOscillator()
      const mod = ctx.createOscillator()
      const modGain = ctx.createGain()
      const pan = ctx.createStereoPanner()
      pan.pan.value = (idx / Math.max(1, midiNotes.length - 1) - 0.5) * 0.5

      carrier.type = 'sine'
      carrier.frequency.setValueAtTime(freq, start)
      carrier.detune.setValueAtTime((idx % 2 === 0 ? 1 : -1) * 4, start)

      mod.type = 'sine'
      mod.frequency.setValueAtTime(freq * 3, start)
      modGain.gain.setValueAtTime(freq * 1.4, start)
      modGain.gain.exponentialRampToValueAtTime(freq * 0.08, start + 0.35)

      mod.connect(modGain)
      modGain.connect(carrier.frequency)
      carrier.connect(pan)
      pan.connect(master)

      carrier.start(start)
      mod.start(start)
      carrier.stop(duration)
      mod.stop(duration)
    })
  })
}

export async function generateStarterKitA(): Promise<GeneratedSample[]> {
  const samples = await Promise.all([
    // 0: 808 Punch Kick
    renderOffline(0.48, (ctx) =>
      scheduleKick(ctx, 0, { fStart: 165, fEnd: 46, decay: 0.42, drive: 18 })
    ).then((buffer) => ({
      padIndex: 0,
      name: '808 KICK',
      color: PAD_COLORS[0],
      buffer,
    })),

    // 1: Dusty MPC Kick
    renderOffline(0.36, (ctx) =>
      scheduleKick(ctx, 0, { fStart: 140, fEnd: 56, decay: 0.28, drive: 32 })
    ).then((buffer) => ({
      padIndex: 1,
      name: 'MPC THUMP',
      color: PAD_COLORS[1],
      buffer,
    })),

    // 2: Boom Bap Snare
    renderOffline(0.32, (ctx) =>
      scheduleSnare(ctx, 0, { toneFreq: 192, noiseDecay: 0.24, hpFreq: 1100 })
    ).then((buffer) => ({
      padIndex: 2,
      name: 'CRISP SNARE',
      color: PAD_COLORS[2],
      buffer,
    })),

    // 3: Clap Stack
    renderOffline(0.34, (ctx) => {
      const taps = [0, 0.011, 0.022, 0.031]
      taps.forEach((t, idx) => {
        const n = ctx.createBufferSource()
        n.buffer = makeNoiseBuffer(ctx, 0.28)
        const bp = ctx.createBiquadFilter()
        bp.type = 'bandpass'
        bp.frequency.setValueAtTime(1450 + idx * 140, t)
        bp.Q.setValueAtTime(1.5, t)
        const g = ctx.createGain()
        const dec = idx === taps.length - 1 ? 0.24 : 0.032
        g.gain.setValueAtTime(0.001, t)
        g.gain.linearRampToValueAtTime(0.6, t + 0.003)
        g.gain.exponentialRampToValueAtTime(0.001, t + dec)
        n.connect(bp)
        bp.connect(g)
        g.connect(ctx.destination)
        n.start(t)
        n.stop(t + dec + 0.02)
      })
    }).then((buffer) => ({
      padIndex: 3,
      name: 'CLAP STACK',
      color: PAD_COLORS[3],
      buffer,
    })),

    // 4: Closed Hat (choke group 1)
    renderOffline(0.11, (ctx) => scheduleHat(ctx, 0, 0.075, 0.65)).then((buffer) => ({
      padIndex: 4,
      name: 'CLOSED HAT',
      color: PAD_COLORS[4],
      chokeGroup: 1,
      buffer,
    })),

    // 5: Open Hat (choke group 1)
    renderOffline(0.45, (ctx) => scheduleHat(ctx, 0, 0.39, 0.58)).then((buffer) => ({
      padIndex: 5,
      name: 'OPEN HAT',
      color: PAD_COLORS[5],
      chokeGroup: 1,
      buffer,
    })),

    // 6: Rim Click
    renderOffline(0.14, (ctx) => {
      const osc = ctx.createOscillator()
      const osc2 = ctx.createOscillator()
      const bp = ctx.createBiquadFilter()
      const g = ctx.createGain()
      osc.type = 'triangle'
      osc.frequency.setValueAtTime(1650, 0)
      osc.frequency.exponentialRampToValueAtTime(420, 0.035)
      osc2.type = 'square'
      osc2.frequency.setValueAtTime(840, 0)
      bp.type = 'bandpass'
      bp.frequency.setValueAtTime(1500, 0)
      bp.Q.setValueAtTime(2.5, 0)
      g.gain.setValueAtTime(0.85, 0)
      g.gain.exponentialRampToValueAtTime(0.001, 0.065)
      osc.connect(bp)
      osc2.connect(bp)
      bp.connect(g)
      g.connect(ctx.destination)
      osc.start(0)
      osc2.start(0)
      osc.stop(0.09)
      osc2.stop(0.09)
    }).then((buffer) => ({
      padIndex: 6,
      name: 'RIM CLICK',
      color: PAD_COLORS[6],
      buffer,
    })),

    // 7: Lo-Fi Shaker
    renderOffline(0.16, (ctx) => {
      const n = ctx.createBufferSource()
      n.buffer = makeNoiseBuffer(ctx, 0.14)
      const bp = ctx.createBiquadFilter()
      bp.type = 'bandpass'
      bp.frequency.setValueAtTime(5600, 0)
      bp.Q.setValueAtTime(1.8, 0)
      const g = ctx.createGain()
      g.gain.setValueAtTime(0.001, 0)
      g.gain.linearRampToValueAtTime(0.45, 0.024)
      g.gain.exponentialRampToValueAtTime(0.001, 0.12)
      n.connect(bp)
      bp.connect(g)
      g.connect(ctx.destination)
      n.start(0)
      n.stop(0.14)
    }).then((buffer) => ({
      padIndex: 7,
      name: 'SHAKER',
      color: PAD_COLORS[7],
      buffer,
    })),

    // 8: Sub 808 Drop (choke group 2)
    renderOffline(0.95, (ctx) => {
      const osc = ctx.createOscillator()
      const shaper = ctx.createWaveShaper()
      shaper.curve = makeSoftClipCurve(24)
      const lp = ctx.createBiquadFilter()
      lp.type = 'lowpass'
      lp.frequency.setValueAtTime(280, 0)
      const g = ctx.createGain()
      osc.type = 'sine'
      osc.frequency.setValueAtTime(98, 0)
      osc.frequency.exponentialRampToValueAtTime(49, 0.07)
      osc.frequency.exponentialRampToValueAtTime(43.65, 0.85)
      g.gain.setValueAtTime(0.001, 0)
      g.gain.linearRampToValueAtTime(0.92, 0.008)
      g.gain.exponentialRampToValueAtTime(0.001, 0.92)
      osc.connect(shaper)
      shaper.connect(lp)
      lp.connect(g)
      g.connect(ctx.destination)
      osc.start(0)
      osc.stop(0.94)
    }).then((buffer) => ({
      padIndex: 8,
      name: 'SUB 808',
      color: PAD_COLORS[8],
      chokeGroup: 2,
      buffer,
    })),

    // 9: Rhodes Cm9
    renderRhodesChord([48, 55, 58, 62, 63], 1.35).then((buffer) => ({
      padIndex: 9,
      name: 'RHODES Cm9',
      color: PAD_COLORS[9],
      chokeGroup: 3,
      buffer,
    })),

    // 10: Rhodes Fm9
    renderRhodesChord([53, 60, 63, 67, 68], 1.35).then((buffer) => ({
      padIndex: 10,
      name: 'RHODES Fm9',
      color: PAD_COLORS[10],
      chokeGroup: 3,
      buffer,
    })),

    // 11: Rhodes AbMaj7
    renderRhodesChord([56, 60, 63, 67, 70], 1.35).then((buffer) => ({
      padIndex: 11,
      name: 'RHODES Ab7',
      color: PAD_COLORS[11],
      chokeGroup: 3,
      buffer,
    })),

    // 12: Rhodes G7alt
    renderRhodesChord([55, 59, 63, 65, 68], 1.35).then((buffer) => ({
      padIndex: 12,
      name: 'RHODES G7',
      color: PAD_COLORS[12],
      chokeGroup: 3,
      buffer,
    })),

    // 13: Brass Horn Stab
    renderOffline(0.65, (ctx) => {
      const notes = [60, 63, 67, 70]
      const lp = ctx.createBiquadFilter()
      lp.type = 'lowpass'
      lp.frequency.setValueAtTime(340, 0)
      lp.frequency.exponentialRampToValueAtTime(3600, 0.04)
      lp.frequency.exponentialRampToValueAtTime(620, 0.55)
      lp.Q.setValueAtTime(3.2, 0)
      const g = ctx.createGain()
      g.gain.setValueAtTime(0.001, 0)
      g.gain.linearRampToValueAtTime(0.34, 0.022)
      g.gain.exponentialRampToValueAtTime(0.001, 0.62)
      lp.connect(g)
      g.connect(ctx.destination)
      notes.forEach((m, i) => {
        const osc = ctx.createOscillator()
        osc.type = 'sawtooth'
        osc.frequency.setValueAtTime(midiToFreq(m), 0)
        osc.detune.setValueAtTime((i - 1.5) * 9, 0)
        osc.connect(lp)
        osc.start(0)
        osc.stop(0.63)
      })
    }).then((buffer) => ({
      padIndex: 13,
      name: 'HORN STAB',
      color: PAD_COLORS[13],
      chokeGroup: 3,
      buffer,
    })),

    // 14: Tape Vox Chime
    renderOffline(0.9, (ctx) => {
      const f1 = ctx.createBiquadFilter()
      f1.type = 'bandpass'
      f1.frequency.setValueAtTime(920, 0)
      f1.Q.setValueAtTime(5.5, 0)
      const g = ctx.createGain()
      g.gain.setValueAtTime(0.001, 0)
      g.gain.linearRampToValueAtTime(0.7, 0.07)
      g.gain.exponentialRampToValueAtTime(0.001, 0.86)
      f1.connect(g)
      g.connect(ctx.destination)
      ;[72, 75, 79].forEach((m, idx) => {
        const osc = ctx.createOscillator()
        osc.type = idx === 0 ? 'sawtooth' : 'triangle'
        osc.frequency.setValueAtTime(midiToFreq(m), 0)
        osc.detune.setValueAtTime(idx * 6, 0)
        osc.connect(f1)
        osc.start(0)
        osc.stop(0.88)
      })
    }).then((buffer) => ({
      padIndex: 14,
      name: 'VOX CHIME',
      color: PAD_COLORS[14],
      buffer,
    })),

    // 15: 1-Bar 92 BPM Break Loop (great for Auto-Chop!)
    renderOffline((60 / 92) * 4, (ctx) => {
      const step = 60 / 92 / 4
      const kicks = [0, 7, 10]
      const snares = [4, 12]
      const hats = [0, 2, 4, 6, 8, 10, 12, 14]
      kicks.forEach((s) =>
        scheduleKick(ctx, s * step, { fStart: 150, fEnd: 52, decay: 0.25, drive: 26, gain: 0.88 })
      )
      snares.forEach((s) =>
        scheduleSnare(ctx, s * step, { toneFreq: 205, noiseDecay: 0.2, hpFreq: 1300, gain: 0.78 })
      )
      hats.forEach((s, i) =>
        scheduleHat(ctx, s * step, i % 4 === 3 ? 0.16 : 0.06, i % 2 === 0 ? 0.42 : 0.26)
      )
    }).then((buffer) => ({
      padIndex: 15,
      name: 'BREAK 92',
      color: PAD_COLORS[15],
      playMode: 'loop' as const,
      buffer,
    })),
  ])

  return samples
}

export async function generateStarterKitB(): Promise<GeneratedSample[]> {
  const samples = await Promise.all([
    // Electronic / Acid Bank B (first 8 pads)
    renderOffline(0.42, (ctx) =>
      scheduleKick(ctx, 0, { fStart: 220, fEnd: 42, decay: 0.36, drive: 40 })
    ).then((buffer) => ({
      padIndex: 0,
      name: '909 KICK',
      color: '#3B82F6',
      buffer,
    })),

    renderOffline(0.28, (ctx) =>
      scheduleSnare(ctx, 0, { toneFreq: 235, noiseDecay: 0.22, hpFreq: 1800 })
    ).then((buffer) => ({
      padIndex: 1,
      name: '909 SNARE',
      color: '#3B82F6',
      buffer,
    })),

    renderOffline(0.09, (ctx) => scheduleHat(ctx, 0, 0.055, 0.65)).then((buffer) => ({
      padIndex: 2,
      name: 'TICK HAT',
      color: '#20C4CB',
      chokeGroup: 1,
      buffer,
    })),

    renderOffline(0.35, (ctx) => scheduleHat(ctx, 0, 0.3, 0.52)).then((buffer) => ({
      padIndex: 3,
      name: 'SIZZLE OH',
      color: '#20C4CB',
      chokeGroup: 1,
      buffer,
    })),

    // Laser Zap
    renderOffline(0.35, (ctx) => {
      const osc = ctx.createOscillator()
      const g = ctx.createGain()
      osc.type = 'sawtooth'
      osc.frequency.setValueAtTime(1900, 0)
      osc.frequency.exponentialRampToValueAtTime(95, 0.28)
      g.gain.setValueAtTime(0.65, 0)
      g.gain.exponentialRampToValueAtTime(0.001, 0.32)
      osc.connect(g)
      g.connect(ctx.destination)
      osc.start(0)
      osc.stop(0.34)
    }).then((buffer) => ({
      padIndex: 4,
      name: 'LASER ZAP',
      color: '#A855F7',
      buffer,
    })),

    // Dub Chord Stab
    renderRhodesChord([55, 58, 62, 65], 0.95).then((buffer) => ({
      padIndex: 5,
      name: 'DUB STAB',
      color: '#2CEAA3',
      chokeGroup: 3,
      buffer,
    })),

    // Metallic Cowbell
    renderOffline(0.32, (ctx) => {
      const bp = ctx.createBiquadFilter()
      bp.type = 'bandpass'
      bp.frequency.setValueAtTime(845, 0)
      bp.Q.setValueAtTime(3.2, 0)
      const g = ctx.createGain()
      g.gain.setValueAtTime(0.72, 0)
      g.gain.exponentialRampToValueAtTime(0.001, 0.29)
      bp.connect(g)
      g.connect(ctx.destination)
      ;[560, 845].forEach((f) => {
        const osc = ctx.createOscillator()
        osc.type = 'square'
        osc.frequency.setValueAtTime(f, 0)
        osc.connect(bp)
        osc.start(0)
        osc.stop(0.3)
      })
    }).then((buffer) => ({
      padIndex: 6,
      name: '808 BELL',
      color: '#FFB020',
      buffer,
    })),

    // Acid Bass Hit
    renderOffline(0.45, (ctx) => {
      const osc = ctx.createOscillator()
      const lp = ctx.createBiquadFilter()
      const g = ctx.createGain()
      osc.type = 'sawtooth'
      osc.frequency.setValueAtTime(65.4, 0)
      lp.type = 'lowpass'
      lp.Q.setValueAtTime(12, 0)
      lp.frequency.setValueAtTime(2400, 0)
      lp.frequency.exponentialRampToValueAtTime(220, 0.32)
      g.gain.setValueAtTime(0.8, 0)
      g.gain.exponentialRampToValueAtTime(0.001, 0.42)
      osc.connect(lp)
      lp.connect(g)
      g.connect(ctx.destination)
      osc.start(0)
      osc.stop(0.44)
    }).then((buffer) => ({
      padIndex: 7,
      name: '303 SQUELCH',
      color: '#FF4D2E',
      chokeGroup: 2,
      buffer,
    })),
  ])

  return samples
}

export function createEmptyPad(bank: BankId, index: number): PadData {
  return {
    id: `${bank}${index}`,
    bank,
    index,
    name: `PAD ${bank}${index + 1}`,
    color: PAD_COLORS[index % PAD_COLORS.length],
    hasSample: false,
    duration: 0,
    trimStart: 0,
    trimEnd: 1,
    pitch: 0,
    volume: 0,
    pan: 0,
    tone: 0,
    attack: 0.002,
    release: 0.08,
    reverse: false,
    playMode: 'oneshot',
    chokeGroup: 0,
    peaks: [],
  }
}

export function hydratePadWithSample(pad: PadData, sample: GeneratedSample): PadData {
  return {
    ...pad,
    name: sample.name,
    color: sample.color,
    hasSample: true,
    duration: sample.buffer.duration,
    trimStart: 0,
    trimEnd: 1,
    pitch: 0,
    volume: 0,
    pan: 0,
    tone: 0,
    reverse: false,
    playMode: sample.playMode ?? 'oneshot',
    chokeGroup: sample.chokeGroup ?? 0,
    bpmSync: sample.bpmSync ?? false,
    originalBpm: sample.originalBpm ?? 92,
    peaks: extractPeaks(sample.buffer, 96),
  }
}
