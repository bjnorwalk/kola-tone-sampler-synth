import * as Tone from 'tone'
import type {
  MixerChannelId,
  MixerState,
  PadData,
  PerformFxState,
  SynthParams,
} from '../types/audio'
import { reverseAudioBuffer } from './sampleUtils'
import { compileStrudelPattern } from './strudelMini'

interface ActiveVoice {
  padId: string
  chokeGroup: number
  source: AudioBufferSourceNode
  gainNode: GainNode
  startTime: number
  duration: number
  trimStart: number
  trimEnd: number
  loop: boolean
  stop: (fadeSec?: number) => void
}

interface ActiveSampleSynthVoice {
  note: string
  source: AudioBufferSourceNode
  gainNode: GainNode
  release: (when?: number) => void
}

interface MixerBusNodes {
  input: Tone.Gain
  eq: Tone.EQ3
  panner: Tone.Panner
  fader: Tone.Gain
  reverbSend: Tone.Gain
  delaySend: Tone.Gain
}

export interface PadPlayheadInfo {
  padId: string
  progress: number
}

type StepCallback = (step: number, time: number) => void

const HPF_FREQS: Record<0 | 1 | 2 | 3, number> = {
  0: 20,
  1: 120,
  2: 320,
  3: 680,
}

function clampNum(val: unknown, min: number, max: number, fallback: number): number {
  const n = typeof val === 'number' && Number.isFinite(val) ? val : fallback
  return Math.max(min, Math.min(max, n))
}

function safeRamp(
  param: { rampTo: (v: number, t: number) => unknown } | undefined,
  val: number,
  time = 0.04
): void {
  if (!param || !Number.isFinite(val)) return
  try {
    param.rampTo(val, time)
  } catch {
    // Guard against Web Audio / Tone.js transient param range checks
  }
}

function safeCall(fn: () => void): void {
  try {
    fn()
  } catch {
    // Prevent Tone.js audio graph edge cases from crashing the React UI
  }
}

class KolaAudioEngine {
  private initialized = false
  private buffers = new Map<string, AudioBuffer>()
  private reversedCache = new Map<string, AudioBuffer>()
  private activeVoices: ActiveVoice[] = []
  private activeSampleSynthVoices: ActiveSampleSynthVoice[] = []

  // Buses, Per-Bank Mixer Strips, Aux Sends & Master Perform FX
  private samplerBus!: Tone.Gain
  private synthBus!: Tone.Gain
  private mixerBuses!: Record<MixerChannelId, MixerBusNodes>
  private auxReverb!: Tone.Reverb
  private auxDelay!: Tone.PingPongDelay
  private masterInput!: Tone.Gain
  private fxLpf!: Tone.Filter
  private fxHpf!: Tone.Filter
  private fxDrive!: Tone.Distortion
  private fxCrush!: Tone.BitCrusher
  private fxVibrato!: Tone.Vibrato
  private fxStutterGain!: Tone.Gain
  private fxDelay!: Tone.FeedbackDelay
  private fxReverb!: Tone.Reverb
  private masterLimiter!: Tone.Limiter
  private masterGain!: Tone.Gain

  // Analysers & Recorders
  private waveformAnalyser!: Tone.Analyser
  private fftAnalyser!: Tone.Analyser
  private meter!: Tone.Meter
  private masterRecorder!: Tone.Recorder
  private synthRecorder!: Tone.Recorder

  // Upgraded Multi-Layer Tone.js Synth Architecture (Juno-106 + Viktor NV-1 + Roland50)
  private polySynth!: Tone.PolySynth<Tone.Synth>
  private fmSynth!: Tone.PolySynth<Tone.FMSynth>
  private duoSynth!: Tone.PolySynth<Tone.AMSynth>
  private monoSynth!: Tone.MonoSynth
  private osc2Synth!: Tone.PolySynth<Tone.Synth>
  private osc2Gain!: Tone.Gain
  private subSynth!: Tone.PolySynth<Tone.Synth>
  private subGain!: Tone.Gain
  private noiseSource!: Tone.Noise
  private noiseEnv!: Tone.AmplitudeEnvelope
  private noiseGain!: Tone.Gain

  private synthHpf!: Tone.Filter
  private synthFilter!: Tone.Filter
  private synthPitchShift!: Tone.PitchShift
  private synthVibrato!: Tone.Vibrato
  private synthTremolo!: Tone.Tremolo
  private synthDrive!: Tone.Distortion
  private synthLofi!: Tone.BitCrusher
  private synthPhaser!: Tone.Phaser
  private synthEq!: Tone.EQ3
  private synthChorus!: Tone.Chorus
  private synthDelay!: Tone.PingPongDelay
  private synthReverb!: Tone.Reverb
  private synthLfo!: Tone.LFO
  private currentSynthParams!: SynthParams

  // Expressive Performance Wheels
  private pitchBendSemitones = 0
  private modWheelAmount = 0

  // Metronome
  private metroHigh!: Tone.Synth
  private metroLow!: Tone.Synth
  private metronomeEnabled = false

  // Sequencer / Transport
  private transportEventId: number | null = null
  private stutterEventId: number | null = null
  private currentStep = 0
  private patternLength: 16 | 32 = 16
  private stepCallback: StepCallback | null = null
  private stutterAmount = 0

  // Strudel Mini-Notation Multi-Lane Live Loop (Lane A + Lane B)
  private strudelTimer: number | null = null
  private strudelStep = 0
  private strudelCycle = 0
  private strudelCodeA = ''
  private strudelCodeB = ''
  private strudelEnabledA = true
  private strudelEnabledB = false
  private strudelOnStep: ((step: number, tokenIndex: number) => void) | null = null

  // Arpeggiator
  private arpHeldNotes: string[] = []
  private arpIndex = 0
  private arpDirection = 1
  private arpTimer: number | null = null

  // Mic Recording
  private micStream: MediaStream | null = null
  private micRecorder: MediaRecorder | null = null
  private micChunks: Blob[] = []

  async ensureStarted(initialSynthParams?: SynthParams): Promise<void> {
    await Tone.start()
    if (this.initialized) return

    // Master & Aux FX buses
    this.samplerBus = new Tone.Gain(0.95)
    this.synthBus = new Tone.Gain(0.9)
    this.masterInput = new Tone.Gain(1)
    this.auxReverb = new Tone.Reverb({ decay: 2.6, preDelay: 0.02, wet: 1 })
    this.auxDelay = new Tone.PingPongDelay({ delayTime: '8n.', feedback: 0.42, wet: 1 })
    this.auxReverb.connect(this.masterInput)
    this.auxDelay.connect(this.masterInput)

    // Create 5 Studio Mixer Channel Strips (Banks A, B, C, D + Synth)
    const makeBus = (): MixerBusNodes => {
      const input = new Tone.Gain(1)
      const eq = new Tone.EQ3(0, 0, 0)
      const panner = new Tone.Panner(0)
      const fader = new Tone.Gain(1)
      const reverbSend = new Tone.Gain(0)
      const delaySend = new Tone.Gain(0)
      input.chain(eq, panner, fader)
      fader.connect(this.masterInput)
      fader.connect(reverbSend)
      fader.connect(delaySend)
      reverbSend.connect(this.auxReverb)
      delaySend.connect(this.auxDelay)
      return { input, eq, panner, fader, reverbSend, delaySend }
    }

    this.mixerBuses = {
      A: makeBus(),
      B: makeBus(),
      C: makeBus(),
      D: makeBus(),
      synth: makeBus(),
    }

    this.fxLpf = new Tone.Filter({ type: 'lowpass', frequency: 20000, Q: 1.5, rolloff: -24 })
    this.fxHpf = new Tone.Filter({ type: 'highpass', frequency: 20, Q: 1.5, rolloff: -24 })
    this.fxDrive = new Tone.Distortion({ distortion: 0.65, wet: 0 })
    this.fxCrush = new Tone.BitCrusher(4)
    this.fxCrush.wet.value = 0
    this.fxVibrato = new Tone.Vibrato({ frequency: 5.5, depth: 0.65, wet: 0 })
    this.fxStutterGain = new Tone.Gain(1)
    this.fxDelay = new Tone.FeedbackDelay({ delayTime: '8n.', feedback: 0.55, wet: 0 })
    this.fxReverb = new Tone.Reverb({ decay: 2.8, preDelay: 0.02, wet: 0 })
    this.masterLimiter = new Tone.Limiter(-1)
    this.masterGain = new Tone.Gain(0.95)

    this.waveformAnalyser = new Tone.Analyser('waveform', 256)
    this.fftAnalyser = new Tone.Analyser('fft', 64)
    this.meter = new Tone.Meter({ smoothing: 0.78 })
    this.masterRecorder = new Tone.Recorder()
    this.synthRecorder = new Tone.Recorder()

    this.samplerBus.connect(this.masterInput)
    this.synthBus.connect(this.mixerBuses.synth.input)
    this.synthBus.connect(this.synthRecorder)

    this.masterInput.chain(
      this.fxLpf,
      this.fxHpf,
      this.fxDrive,
      this.fxCrush,
      this.fxVibrato,
      this.fxStutterGain,
      this.fxDelay,
      this.fxReverb,
      this.masterLimiter,
      this.masterGain,
      Tone.getDestination()
    )

    this.masterGain.connect(this.waveformAnalyser)
    this.masterGain.connect(this.fftAnalyser)
    this.masterGain.connect(this.meter)
    this.masterLimiter.connect(this.masterRecorder)

    // Upgraded Synth Signal Chain:
    // Oscillators + Sub + Noise -> Juno HPF -> 24dB Ladder VCF -> PitchBend -> Vibrato -> Tremolo -> Drive -> Juno Chorus -> PingPong Delay -> Reverb -> SynthBus
    this.synthHpf = new Tone.Filter({ type: 'highpass', frequency: 20, rolloff: -12 })
    this.synthFilter = new Tone.Filter({ type: 'lowpass', frequency: 2200, Q: 2, rolloff: -24 })
    this.synthPitchShift = new Tone.PitchShift({ pitch: 0, windowSize: 0.06 })
    this.synthVibrato = new Tone.Vibrato({ frequency: 5, depth: 0.3, wet: 0 })
    this.synthTremolo = new Tone.Tremolo({ frequency: 5, depth: 0.5, wet: 0 }).start()
    this.synthDrive = new Tone.Distortion({ distortion: 0.45, wet: 0.1 })
    this.synthLofi = new Tone.BitCrusher(6)
    this.synthLofi.wet.value = 0
    this.synthPhaser = new Tone.Phaser({ frequency: 0.7, octaves: 3, baseFrequency: 380, wet: 0 })
    this.synthEq = new Tone.EQ3(0, 0, 0)
    this.synthChorus = new Tone.Chorus({ frequency: 0.65, delayTime: 4.2, depth: 0.72, spread: 180, wet: 0.4 }).start()
    this.synthDelay = new Tone.PingPongDelay({ delayTime: '8n.', feedback: 0.36, wet: 0.2 })
    this.synthReverb = new Tone.Reverb({ decay: 2.8, preDelay: 0.015, wet: 0.28 })

    this.synthHpf.chain(
      this.synthFilter,
      this.synthPitchShift,
      this.synthVibrato,
      this.synthTremolo,
      this.synthDrive,
      this.synthLofi,
      this.synthPhaser,
      this.synthEq,
      this.synthChorus,
      this.synthDelay,
      this.synthReverb,
      this.synthBus
    )

    // Filter LFO -> synthFilter.detune (in cents) so synthFilter.frequency is NEVER overridden!
    this.synthLfo = new Tone.LFO({ frequency: 1.5, min: -1800, max: 1800, type: 'sine' }).start()
    this.synthLfo.amplitude.value = 0.15
    this.synthLfo.connect(this.synthFilter.detune)

    // Main Tone.js Synth Engines
    this.polySynth = new Tone.PolySynth(Tone.Synth, {
      oscillator: { type: 'fatsawtooth', count: 3, spread: 18 },
      envelope: { attack: 0.04, decay: 0.3, sustain: 0.6, release: 0.6 },
    })
    this.polySynth.maxPolyphony = 12
    this.polySynth.connect(this.synthHpf)

    this.fmSynth = new Tone.PolySynth(Tone.FMSynth, {
      harmonicity: 3,
      modulationIndex: 6,
      oscillator: { type: 'sine' },
      envelope: { attack: 0.01, decay: 0.5, sustain: 0.25, release: 0.7 },
      modulation: { type: 'triangle' },
      modulationEnvelope: { attack: 0.01, decay: 0.35, sustain: 0.1, release: 0.4 },
    })
    this.fmSynth.maxPolyphony = 10
    this.fmSynth.connect(this.synthHpf)

    this.duoSynth = new Tone.PolySynth(Tone.AMSynth, {
      harmonicity: 2,
      oscillator: { type: 'fatsquare' },
      envelope: { attack: 0.015, decay: 0.3, sustain: 0.55, release: 0.4 },
      modulation: { type: 'sawtooth' },
    })
    this.duoSynth.maxPolyphony = 10
    this.duoSynth.connect(this.synthHpf)

    this.monoSynth = new Tone.MonoSynth({
      oscillator: { type: 'sawtooth' },
      filter: { Q: 6, type: 'lowpass', rolloff: -24 },
      envelope: { attack: 0.008, decay: 0.25, sustain: 0.4, release: 0.2 },
      filterEnvelope: {
        attack: 0.008,
        decay: 0.22,
        sustain: 0.18,
        release: 0.2,
        baseFrequency: 240,
        octaves: 3,
      },
    })
    this.monoSynth.connect(this.synthHpf)

    // Independent OSC 2 (intervals, fifths, octaves, detuned dual-osc layer)
    this.osc2Gain = new Tone.Gain(0)
    this.osc2Synth = new Tone.PolySynth(Tone.Synth, {
      oscillator: { type: 'sawtooth' },
      envelope: { attack: 0.015, decay: 0.35, sustain: 0.6, release: 0.5 },
    })
    this.osc2Synth.maxPolyphony = 10
    this.osc2Synth.connect(this.osc2Gain)
    this.osc2Gain.connect(this.synthHpf)

    // Dedicated Juno-106 / SH-101 Sub-Oscillator (-1 Octave)
    this.subGain = new Tone.Gain(0.25)
    this.subSynth = new Tone.PolySynth(Tone.Synth, {
      oscillator: { type: 'square' },
      envelope: { attack: 0.01, decay: 0.3, sustain: 0.7, release: 0.5 },
    })
    this.subSynth.maxPolyphony = 8
    this.subSynth.connect(this.subGain)
    this.subGain.connect(this.synthHpf)

    // Dedicated Analog Noise Layer
    this.noiseGain = new Tone.Gain(0)
    this.noiseEnv = new Tone.AmplitudeEnvelope({
      attack: 0.005,
      decay: 0.25,
      sustain: 0.2,
      release: 0.25,
    })
    this.noiseSource = new Tone.Noise('pink').start()
    this.noiseSource.chain(this.noiseEnv, this.noiseGain, this.synthHpf)

    // Metronome
    this.metroHigh = new Tone.Synth({
      oscillator: { type: 'triangle' },
      envelope: { attack: 0.001, decay: 0.04, sustain: 0, release: 0.02 },
      volume: -14,
    }).toDestination()
    this.metroLow = new Tone.Synth({
      oscillator: { type: 'triangle' },
      envelope: { attack: 0.001, decay: 0.035, sustain: 0, release: 0.02 },
      volume: -18,
    }).toDestination()

    // Stutter gate clock (runs at 32n)
    this.stutterEventId = Tone.getTransport().scheduleRepeat((time) => {
      if (this.stutterAmount <= 0.03) {
        this.fxStutterGain.gain.setValueAtTime(1, time)
        return
      }
      const pos = Tone.getTransport().position.toString().split(':')
      const sixteenths = Math.floor(parseFloat(pos[2] || '0') * 2)
      const mod = this.stutterAmount > 0.72 ? 2 : this.stutterAmount > 0.38 ? 4 : 8
      const isMuted = sixteenths % mod >= mod / 2
      const targetGain = isMuted ? Math.max(0.02, 1 - this.stutterAmount * 0.98) : 1
      this.fxStutterGain.gain.setTargetAtTime(targetGain, time, 0.004)
    }, '32n')

    if (initialSynthParams) {
      this.applySynthParams(initialSynthParams)
    }

    this.initialized = true
  }

  getRawContext(): AudioContext {
    return Tone.getContext().rawContext as AudioContext
  }

  setPadBuffer(padId: string, buffer: AudioBuffer | null): void {
    if (!buffer) {
      this.buffers.delete(padId)
      this.reversedCache.delete(padId)
      this.reversedCache.delete(`ss:${padId}`)
      return
    }
    this.buffers.set(padId, buffer)
    this.reversedCache.delete(padId)
    this.reversedCache.delete(`ss:${padId}`)
  }

  getPadBuffer(padId: string): AudioBuffer | undefined {
    return this.buffers.get(padId)
  }

  triggerPad(
    pad: PadData,
    options?: { velocity?: number; pitchOffset?: number; time?: number }
  ): void {
    if (!this.initialized || !pad.hasSample) return
    const rawBuffer = this.buffers.get(pad.id)
    if (!rawBuffer) return

    const ctx = this.getRawContext()
    const now = options?.time ?? ctx.currentTime
    const velocity = options?.velocity ?? 1
    const semitones = pad.pitch + (options?.pitchOffset ?? 0)
    const bpmScale =
      pad.bpmSync && pad.originalBpm && pad.originalBpm > 0
        ? Math.max(0.5, Math.min(2.0, (Tone.getTransport().bpm.value || 92) / pad.originalBpm))
        : 1
    const playbackRate = Math.pow(2, semitones / 12) * bpmScale

    if (pad.chokeGroup > 0) {
      this.activeVoices
        .filter((v) => v.chokeGroup === pad.chokeGroup)
        .forEach((v) => v.stop(0.015))
    }

    if (pad.playMode === 'loop') {
      const existing = this.activeVoices.filter((v) => v.padId === pad.id)
      if (existing.length > 0) {
        existing.forEach((v) => v.stop(0.02))
        return
      }
    }

    let playBuffer = rawBuffer
    if (pad.reverse) {
      let rev = this.reversedCache.get(pad.id)
      if (!rev) {
        rev = reverseAudioBuffer(ctx, rawBuffer)
        this.reversedCache.set(pad.id, rev)
      }
      playBuffer = rev
    }

    const source = ctx.createBufferSource()
    source.buffer = playBuffer
    source.playbackRate.setValueAtTime(playbackRate, now)

    const bufDur = playBuffer.duration
    const trimStartSec = Math.max(0, Math.min(bufDur - 0.01, pad.trimStart * bufDur))
    const trimEndSec = Math.max(trimStartSec + 0.01, Math.min(bufDur, pad.trimEnd * bufDur))
    const regionDur = trimEndSec - trimStartSec

    if (pad.playMode === 'loop') {
      source.loop = true
      source.loopStart = trimStartSec
      source.loopEnd = trimEndSec
    }

    const filter = ctx.createBiquadFilter()
    if (pad.tone < -0.04) {
      filter.type = 'lowpass'
      const norm = 1 + pad.tone
      filter.frequency.setValueAtTime(180 * Math.pow(110, norm), now)
      filter.Q.setValueAtTime(1.2, now)
    } else if (pad.tone > 0.04) {
      filter.type = 'highpass'
      filter.frequency.setValueAtTime(60 * Math.pow(80, pad.tone), now)
      filter.Q.setValueAtTime(1.2, now)
    } else {
      filter.type = 'allpass'
    }

    const panner = ctx.createStereoPanner()
    panner.pan.setValueAtTime(pad.pan, now)

    const gainNode = ctx.createGain()
    const linearGain = Math.pow(10, pad.volume / 20) * velocity
    const attack = Math.max(0.002, pad.attack)

    gainNode.gain.setValueAtTime(0.0001, now)
    gainNode.gain.linearRampToValueAtTime(linearGain, now + attack)

    const scaledDur = regionDur / playbackRate
    if (pad.playMode === 'oneshot') {
      const releaseStart = Math.max(now + attack, now + scaledDur - Math.min(pad.release, scaledDur * 0.45))
      gainNode.gain.setValueAtTime(linearGain, releaseStart)
      gainNode.gain.exponentialRampToValueAtTime(0.0001, now + scaledDur + 0.015)
    }

    source.connect(filter)
    filter.connect(panner)
    panner.connect(gainNode)
    const bankBus = this.mixerBuses?.[pad.bank]?.input ?? this.samplerBus
    Tone.connect(gainNode, bankBus)

    let stopped = false
    const stopVoice = (fadeSec = 0.03) => {
      if (stopped) return
      stopped = true
      const t = ctx.currentTime
      try {
        gainNode.gain.cancelScheduledValues(t)
        gainNode.gain.setValueAtTime(Math.max(0.0001, gainNode.gain.value), t)
        gainNode.gain.exponentialRampToValueAtTime(0.0001, t + fadeSec)
        source.stop(t + fadeSec + 0.01)
      } catch {
        // already stopped
      }
      this.activeVoices = this.activeVoices.filter((v) => v.source !== source)
    }

    const voice: ActiveVoice = {
      padId: pad.id,
      chokeGroup: pad.chokeGroup,
      source,
      gainNode,
      startTime: now,
      duration: scaledDur,
      trimStart: pad.trimStart,
      trimEnd: pad.trimEnd,
      loop: pad.playMode === 'loop',
      stop: stopVoice,
    }

    source.onended = () => {
      stopped = true
      this.activeVoices = this.activeVoices.filter((v) => v.source !== source)
      try {
        source.disconnect()
        filter.disconnect()
        panner.disconnect()
        gainNode.disconnect()
      } catch {
        // ignore
      }
    }

    this.activeVoices.push(voice)
    if (pad.playMode === 'loop') {
      source.start(now, trimStartSec)
    } else {
      source.start(now, trimStartSec, regionDur)
    }
  }

  releasePad(pad: PadData): void {
    if (pad.playMode !== 'gate') return
    this.activeVoices
      .filter((v) => v.padId === pad.id)
      .forEach((v) => v.stop(Math.max(0.02, pad.release)))
  }

  stopAllPads(): void {
    ;[...this.activeVoices].forEach((v) => v.stop(0.02))
  }

  getActivePlayheads(): PadPlayheadInfo[] {
    if (!this.initialized) return []
    const now = this.getRawContext().currentTime
    return this.activeVoices.map((v) => {
      const elapsed = Math.max(0, now - v.startTime)
      const ratio = v.duration > 0 ? elapsed / v.duration : 0
      const progress = v.loop ? ratio % 1 : Math.min(1, ratio)
      return { padId: v.padId, progress }
    })
  }

  // ==================== UPGRADED TONE.JS SYNTH ENGINE ====================

  private computeLfoHz(p: SynthParams): number {
    if (p.lfoSync) {
      const bpm = Tone.getTransport().bpm.value || 92
      const beatsPerSec = bpm / 60
      const div = p.lfoDivision ?? '8n'
      const mult: Record<string, number> = {
        '2n': 0.5,
        '4n': 1,
        '8n': 2,
        '8n.': 4 / 3,
        '16n': 4,
      }
      return Math.max(0.1, Math.min(20, beatsPerSec * (mult[div] ?? 2)))
    }
    return clampNum(p.lfoRate, 0.05, 20, 1.5)
  }

  private applyLfoAndWheels(): void {
    if (!this.initialized || !this.currentSynthParams) return
    const p = this.currentSynthParams
    const lfoRate = this.computeLfoHz(p)
    const lfoDepth = clampNum(p.lfoDepth, 0, 1, 0.15)
    const effectiveDepth = Math.max(0, Math.min(1, lfoDepth + this.modWheelAmount * 0.65))
    const lfoTarget = p.lfoTarget ?? 'filter'
    const lfoWaveform = p.lfoWaveform ?? 'sine'

    safeCall(() => {
      this.synthLfo.type = lfoWaveform
    })
    safeRamp(this.synthLfo.frequency, lfoRate, 0.05)

    if (lfoTarget === 'filter') {
      safeCall(() => {
        this.synthLfo.min = -2400
        this.synthLfo.max = 2400
      })
      safeRamp(this.synthLfo.amplitude, effectiveDepth, 0.05)
      safeRamp(this.synthVibrato.wet, 0, 0.04)
      safeRamp(this.synthTremolo.wet, 0, 0.04)
    } else if (lfoTarget === 'pitch') {
      safeRamp(this.synthLfo.amplitude, 0, 0.04)
      safeRamp(this.synthVibrato.frequency, lfoRate, 0.04)
      safeRamp(this.synthVibrato.depth, Math.min(1, 0.1 + effectiveDepth * 0.75), 0.04)
      safeRamp(this.synthVibrato.wet, effectiveDepth > 0.01 ? 1 : 0, 0.04)
      safeRamp(this.synthTremolo.wet, 0, 0.04)
    } else {
      safeRamp(this.synthLfo.amplitude, 0, 0.04)
      safeRamp(this.synthVibrato.wet, 0, 0.04)
      safeRamp(this.synthTremolo.frequency, lfoRate, 0.04)
      safeRamp(this.synthTremolo.depth, effectiveDepth * 0.85, 0.04)
      safeRamp(this.synthTremolo.wet, effectiveDepth > 0.01 ? 1 : 0, 0.04)
    }
  }

  setPitchBend(semitones: number): void {
    this.pitchBendSemitones = clampNum(semitones, -2, 2, 0)
    if (!this.initialized) return
    safeCall(() => {
      this.synthPitchShift.pitch = this.pitchBendSemitones
    })
  }

  setModWheel(amount: number): void {
    this.modWheelAmount = clampNum(amount, 0, 1, 0)
    this.applyLfoAndWheels()
  }

  applySynthParams(params: SynthParams): void {
    const prev = this.currentSynthParams
    this.currentSynthParams = params
    if (!this.initialized) return

    const volume = clampNum(params.volume, -36, 6, -6)
    const osc2Level = clampNum(params.osc2Level, 0, 1, 0)
    const osc2Type = params.osc2Type ?? 'sawtooth'
    const subLevel = clampNum(params.subLevel, 0, 1, 0.25)
    const noiseLevel = clampNum(params.noiseLevel, 0, 1, 0)
    const attack = clampNum(params.attack, 0.002, 2.5, 0.02)
    const decay = clampNum(params.decay, 0.01, 3.0, 0.35)
    const sustain = clampNum(params.sustain, 0, 1, 0.6)
    const release = clampNum(params.release, 0.02, 4.0, 0.5)
    const filterCutoff = clampNum(params.filterCutoff, 60, 16000, 1800)
    const filterResonance = clampNum(params.filterResonance, 0.5, 18, 2)
    const filterEnvAmount = clampNum(params.filterEnvAmount, 0, 4.5, 1.5)
    const filterDecay = clampNum(params.filterDecay, 0.02, 2.5, 0.35)
    const detune = clampNum(params.detune, -100, 100, 0)
    const glide = clampNum(params.glide, 0, 0.5, 0.02)
    const fmHarmonicity = clampNum(params.fmHarmonicity, 0.25, 16, 2)
    const fmModIndex = clampNum(params.fmModIndex, 0, 30, 4)
    const drive = clampNum(params.drive, 0, 1, 0.1)
    const phaserMix = clampNum(params.phaserMix, 0, 1, 0)
    const lofiMix = clampNum(params.lofiMix, 0, 1, 0)
    const eqLow = clampNum(params.eqLow, -12, 12, 0)
    const eqHigh = clampNum(params.eqHigh, -12, 12, 0)
    const delayMix = clampNum(params.delayMix, 0, 0.9, 0.2)
    const reverbMix = clampNum(params.reverbMix, 0, 0.9, 0.3)
    const hpfLevel = (params.hpfLevel ?? 0) as 0 | 1 | 2 | 3
    const oscType = params.oscType ?? 'sawtooth'
    const filterType = params.filterType ?? 'lowpass'
    const junoChorus = params.junoChorus ?? 'off'

    safeRamp(this.synthBus.gain, Tone.dbToGain(volume), 0.04)

    // OSC 2, Sub-Oscillator & Noise Mixer
    safeRamp(this.osc2Gain.gain, osc2Level * 0.65, 0.03)
    safeRamp(this.subGain.gain, subLevel * 0.55, 0.03)
    safeRamp(this.noiseGain.gain, noiseLevel * 0.35, 0.03)
    safeCall(() => {
      this.noiseEnv.set({
        attack: Math.max(0.004, attack),
        decay: Math.max(0.03, decay),
        sustain: sustain * 0.45,
        release: Math.max(0.04, release),
      })
    })

    // Juno HPF + 24dB Ladder VCF
    safeRamp(this.synthHpf.frequency, HPF_FREQS[hpfLevel] ?? 20, 0.03)
    safeCall(() => {
      if (this.synthFilter.type !== filterType) {
        this.synthFilter.type = filterType
      }
    })
    safeRamp(this.synthFilter.frequency, filterCutoff, 0.04)
    safeRamp(this.synthFilter.Q, filterResonance, 0.04)

    // LFO Routing Matrix
    this.applyLfoAndWheels()

    // Iconic Roland Juno-106 Chorus I / II / I+II
    if (junoChorus === 'off') {
      safeRamp(this.synthChorus.wet, 0, 0.04)
    } else if (junoChorus === 'I') {
      safeRamp(this.synthChorus.frequency, 0.52, 0.05)
      safeCall(() => { this.synthChorus.depth = 0.55 })
      safeRamp(this.synthChorus.wet, 0.45, 0.04)
    } else if (junoChorus === 'II') {
      safeRamp(this.synthChorus.frequency, 0.86, 0.05)
      safeCall(() => { this.synthChorus.depth = 0.8 })
      safeRamp(this.synthChorus.wet, 0.65, 0.04)
    } else {
      safeRamp(this.synthChorus.frequency, 1.35, 0.05)
      safeCall(() => { this.synthChorus.depth = 0.95 })
      safeRamp(this.synthChorus.wet, 0.8, 0.04)
    }

    safeCall(() => {
      this.synthDrive.distortion = 0.2 + drive * 0.8
    })
    safeRamp(this.synthDrive.wet, drive * 0.78, 0.04)
    safeRamp(this.synthLofi.wet, lofiMix * 0.75, 0.04)
    safeRamp(this.synthPhaser.wet, phaserMix * 0.85, 0.04)
    safeRamp(this.synthEq.low, eqLow, 0.04)
    safeRamp(this.synthEq.high, eqHigh, 0.04)
    safeCall(() => {
      this.synthDelay.delayTime.value = params.delayTime ?? '8n.'
    })
    safeRamp(this.synthDelay.wet, delayMix, 0.04)
    safeRamp(this.synthReverb.wet, reverbMix, 0.04)

    // Only mutate oscillator/envelope voice definitions when sound-shaping params actually changed
    // (skip when user only changes UI-level controls like scaleLock, rootNote, octave, or arpMode)
    const voiceChanged =
      !prev ||
      prev.oscType !== oscType ||
      prev.osc2Type !== osc2Type ||
      prev.detune !== detune ||
      prev.attack !== attack ||
      prev.decay !== decay ||
      prev.sustain !== sustain ||
      prev.release !== release ||
      prev.glide !== glide ||
      prev.fmHarmonicity !== fmHarmonicity ||
      prev.fmModIndex !== fmModIndex ||
      prev.filterType !== filterType ||
      prev.filterCutoff !== filterCutoff ||
      prev.filterResonance !== filterResonance ||
      prev.filterEnvAmount !== filterEnvAmount ||
      prev.filterDecay !== filterDecay

    if (voiceChanged) {
      safeCall(() => {
        this.polySynth.set({
          oscillator: { type: oscType as never },
          detune,
          envelope: { attack, decay, sustain, release },
        })
      })

      safeCall(() => {
        this.osc2Synth.set({
          oscillator: { type: osc2Type as never },
          detune: -detune * 0.6,
          envelope: { attack, decay, sustain, release },
        })
      })

      safeCall(() => {
        this.subSynth.set({
          envelope: { attack, decay, sustain, release },
        })
      })

      safeCall(() => {
        this.fmSynth.set({
          harmonicity: fmHarmonicity,
          modulationIndex: fmModIndex,
          detune,
          oscillator: { type: oscType.replace('fat', '') as never },
          envelope: { attack, decay, sustain, release },
        })
      })

      safeCall(() => {
        this.duoSynth.set({
          harmonicity: fmHarmonicity,
          detune,
          oscillator: { type: oscType as never },
          envelope: { attack, decay, sustain, release },
        })
      })

      safeCall(() => {
        this.monoSynth.portamento = glide
        this.monoSynth.set({
          oscillator: { type: oscType as never },
          detune,
          filter: {
            type: filterType,
            Q: filterResonance,
          },
          envelope: { attack, decay, sustain, release },
          filterEnvelope: {
            attack: Math.max(0.004, attack * 0.7),
            decay: filterDecay,
            sustain: sustain * 0.35,
            release,
            baseFrequency: Math.max(60, filterCutoff * 0.45),
            octaves: Math.max(0.2, filterEnvAmount),
          },
        })
      })
    }

    if (!params.arpEnabled) {
      this.stopArpLoop()
    }
  }

  private transposeNote(note: string, semitones: number): string {
    const midi = Tone.Frequency(note).toMidi()
    return Tone.Frequency(Math.max(24, Math.min(108, midi + semitones)), 'midi').toNote()
  }

  private subNoteOf(note: string): string {
    return this.transposeNote(note, -12)
  }

  private triggerFilterKick(time: number): void {
    const p = this.currentSynthParams
    if (!p || p.engine === 'mono' || p.filterEnvAmount <= 0.15) return
    const base = Math.max(80, p.filterCutoff)
    const peak = Math.min(16500, base * Math.pow(2, p.filterEnvAmount * 0.7))
    try {
      this.synthFilter.frequency.cancelScheduledValues(time)
      this.synthFilter.frequency.setValueAtTime(base, time)
      this.synthFilter.frequency.linearRampToValueAtTime(peak, time + Math.max(0.006, p.attack * 0.6))
      this.synthFilter.frequency.exponentialRampToValueAtTime(base, time + Math.max(0.05, p.filterDecay))
    } catch {
      // safe fallback
    }
  }

  private getSampleSynthBuffer(padId: string, reverse: boolean): AudioBuffer | null {
    const raw =
      this.buffers.get(padId) ??
      this.buffers.get('B0') ??
      this.buffers.values().next().value
    if (!raw) return null
    if (!reverse) return raw
    const cacheKey = `ss:${padId}`
    let rev = this.reversedCache.get(cacheKey)
    if (!rev) {
      rev = reverseAudioBuffer(this.getRawContext(), raw)
      this.reversedCache.set(cacheKey, rev)
    }
    return rev
  }

  private triggerSampleSynthAttack(
    note: string,
    velocity = 0.85,
    time?: number,
    autoReleaseDurSec?: number
  ): void {
    const p = this.currentSynthParams
    if (!p) return
    const padId = p.samplePadId ?? 'B0'
    const buf = this.getSampleSynthBuffer(padId, !!p.sampleReverse)
    if (!buf) return

    const ctx = this.getRawContext()
    const now = time !== undefined ? Math.max(ctx.currentTime, time) : ctx.currentTime

    // Steal oldest voice if polyphony cap reached
    while (this.activeSampleSynthVoices.length >= 12) {
      const oldest = this.activeSampleSynthVoices.shift()
      oldest?.release(now)
    }

    const source = ctx.createBufferSource()
    source.buffer = buf

    const targetMidi = Tone.Frequency(note).toMidi()
    const rootMidi = Tone.Frequency(p.sampleRootNote || 'C3').toMidi()
    const detuneSemi = clampNum(p.detune, -100, 100, 0) / 100
    const playbackRate = Math.max(0.125, Math.min(8, Math.pow(2, (targetMidi - rootMidi + detuneSemi) / 12)))
    source.playbackRate.setValueAtTime(playbackRate, now)

    const bufDur = buf.duration
    const startRatio = clampNum(p.sampleStart, 0, 0.78, 0)
    const startSec = Math.max(0, Math.min(bufDur - 0.03, startRatio * bufDur))

    if (p.sampleLoop && bufDur > 0.15) {
      source.loop = true
      source.loopStart = Math.min(bufDur - 0.08, startSec + (bufDur - startSec) * 0.08)
      source.loopEnd = Math.max(source.loopStart + 0.04, bufDur * 0.94)
    }

    const attack = clampNum(p.attack, 0.003, 2.5, 0.015)
    const decay = clampNum(p.decay, 0.02, 3.0, 0.45)
    const sustain = clampNum(p.sustain, 0.01, 1, 0.7)
    const release = clampNum(p.release, 0.03, 3.5, 0.5)

    const peakGain = Math.max(0.05, velocity * 0.95)
    const sustainGain = Math.max(0.0005, peakGain * sustain)

    const gainNode = ctx.createGain()
    gainNode.gain.setValueAtTime(0.0001, now)
    gainNode.gain.linearRampToValueAtTime(peakGain, now + attack)
    gainNode.gain.exponentialRampToValueAtTime(sustainGain, now + attack + decay)

    source.connect(gainNode)
    Tone.connect(gainNode, this.synthHpf)

    let released = false
    const releaseVoice = (when?: number) => {
      if (released) return
      released = true
      const t = when !== undefined ? Math.max(ctx.currentTime, when) : ctx.currentTime
      try {
        gainNode.gain.cancelScheduledValues(t)
        gainNode.gain.setValueAtTime(Math.max(0.0002, gainNode.gain.value || sustainGain), t)
        gainNode.gain.exponentialRampToValueAtTime(0.0001, t + release)
        source.stop(t + release + 0.02)
      } catch {
        // already stopped
      }
      this.activeSampleSynthVoices = this.activeSampleSynthVoices.filter((v) => v.source !== source)
    }

    const voice: ActiveSampleSynthVoice = {
      note,
      source,
      gainNode,
      release: releaseVoice,
    }

    source.onended = () => {
      released = true
      this.activeSampleSynthVoices = this.activeSampleSynthVoices.filter((v) => v.source !== source)
      try {
        source.disconnect()
        gainNode.disconnect()
      } catch {
        // ignore
      }
    }

    this.activeSampleSynthVoices.push(voice)
    source.start(now, startSec)

    if (autoReleaseDurSec !== undefined) {
      releaseVoice(now + Math.max(0.04, autoReleaseDurSec))
    }
  }

  private triggerSampleSynthRelease(note: string, time?: number): void {
    const matches = this.activeSampleSynthVoices.filter((v) => v.note === note)
    matches.forEach((v) => v.release(time))
  }

  private triggerEngineAttack(note: string, velocity = 0.85, time?: number): void {
    if (!this.initialized || !this.currentSynthParams) return
    const p = this.currentSynthParams
    const t = time ?? Tone.now()

    if (p.engine === 'sampler') this.triggerSampleSynthAttack(note, velocity, t)
    else if (p.engine === 'poly') this.polySynth.triggerAttack(note, t, velocity)
    else if (p.engine === 'fm') this.fmSynth.triggerAttack(note, t, velocity)
    else if (p.engine === 'duo') this.duoSynth.triggerAttack(note, t, velocity)
    else this.monoSynth.triggerAttack(note, t, velocity)

    if ((p.osc2Level ?? 0) > 0.02) {
      this.osc2Synth.triggerAttack(this.transposeNote(note, p.osc2Semi ?? 7), t, velocity)
    }
    if (p.subLevel > 0.02) {
      this.subSynth.triggerAttack(this.subNoteOf(note), t, velocity)
    }
    if (p.noiseLevel > 0.01) {
      this.noiseEnv.triggerAttack(t, velocity)
    }
    this.triggerFilterKick(t)
  }

  private triggerEngineRelease(note: string, time?: number): void {
    if (!this.initialized || !this.currentSynthParams) return
    const p = this.currentSynthParams
    const t = time ?? Tone.now()

    if (p.engine === 'sampler') this.triggerSampleSynthRelease(note, t)
    else if (p.engine === 'poly') this.polySynth.triggerRelease(note, t)
    else if (p.engine === 'fm') this.fmSynth.triggerRelease(note, t)
    else if (p.engine === 'duo') this.duoSynth.triggerRelease(note, t)
    else this.monoSynth.triggerRelease(t)

    this.osc2Synth.triggerRelease(this.transposeNote(note, p.osc2Semi ?? 7), t)
    this.subSynth.triggerRelease(this.subNoteOf(note), t)
    this.noiseEnv.triggerRelease(t)
  }

  triggerSynthAttackRelease(
    note: string,
    duration: Tone.Unit.Time,
    time?: number,
    velocity = 0.85
  ): void {
    if (!this.initialized || !this.currentSynthParams) return
    const p = this.currentSynthParams
    const t = time ?? Tone.now()

    if (p.engine === 'sampler') {
      const durSec = typeof duration === 'number' ? duration : Tone.Time(duration).toSeconds()
      this.triggerSampleSynthAttack(note, velocity, t, durSec)
    } else if (p.engine === 'poly') this.polySynth.triggerAttackRelease(note, duration, t, velocity)
    else if (p.engine === 'fm') this.fmSynth.triggerAttackRelease(note, duration, t, velocity)
    else if (p.engine === 'duo') this.duoSynth.triggerAttackRelease(note, duration, t, velocity)
    else this.monoSynth.triggerAttackRelease(note, duration, t, velocity)

    if ((p.osc2Level ?? 0) > 0.02) {
      this.osc2Synth.triggerAttackRelease(
        this.transposeNote(note, p.osc2Semi ?? 7),
        duration,
        t,
        velocity
      )
    }
    if (p.subLevel > 0.02) {
      this.subSynth.triggerAttackRelease(this.subNoteOf(note), duration, t, velocity)
    }
    if (p.noiseLevel > 0.01) {
      this.noiseEnv.triggerAttackRelease(duration, t, velocity)
    }
    this.triggerFilterKick(t)
  }

  noteOn(note: string, velocity = 0.88): void {
    if (!this.initialized) return
    if (this.currentSynthParams?.arpEnabled) {
      if (!this.arpHeldNotes.includes(note)) {
        this.arpHeldNotes.push(note)
        this.arpHeldNotes.sort((a, b) => Tone.Frequency(a).toMidi() - Tone.Frequency(b).toMidi())
      }
      this.ensureArpRunning()
      return
    }
    this.triggerEngineAttack(note, velocity)
  }

  noteOff(note: string): void {
    if (!this.initialized) return
    if (this.currentSynthParams?.arpEnabled) {
      this.arpHeldNotes = this.arpHeldNotes.filter((n) => n !== note)
      if (this.arpHeldNotes.length === 0) {
        this.stopArpLoop()
      }
      return
    }
    this.triggerEngineRelease(note)
  }

  releaseAllSynthNotes(): void {
    if (!this.initialized) return
    this.arpHeldNotes = []
    this.stopArpLoop()
    ;[...this.activeSampleSynthVoices].forEach((v) => v.release())
    this.polySynth.releaseAll()
    this.osc2Synth.releaseAll()
    this.fmSynth.releaseAll()
    this.duoSynth.releaseAll()
    this.subSynth.releaseAll()
    this.monoSynth.triggerRelease()
    this.noiseEnv.triggerRelease()
  }

  private ensureArpRunning(): void {
    if (this.arpTimer !== null) return
    const tick = () => {
      if (!this.currentSynthParams?.arpEnabled || this.arpHeldNotes.length === 0) {
        this.stopArpLoop()
        return
      }
      const notes = this.arpHeldNotes
      let chosen = notes[0]
      const mode = this.currentSynthParams.arpMode
      if (mode === 'random') {
        chosen = notes[Math.floor(Math.random() * notes.length)]
      } else if (mode === 'down') {
        const idx = notes.length - 1 - (this.arpIndex % notes.length)
        chosen = notes[idx]
        this.arpIndex++
      } else if (mode === 'updown') {
        if (notes.length === 1) {
          chosen = notes[0]
        } else {
          this.arpIndex = Math.max(0, Math.min(notes.length - 1, this.arpIndex))
          chosen = notes[this.arpIndex]
          this.arpIndex += this.arpDirection
          if (this.arpIndex >= notes.length - 1) this.arpDirection = -1
          else if (this.arpIndex <= 0) this.arpDirection = 1
        }
      } else {
        chosen = notes[this.arpIndex % notes.length]
        this.arpIndex++
      }
      const rate = this.currentSynthParams.arpRate
      this.triggerSynthAttackRelease(chosen, rate, undefined, 0.85)
    }

    const bpm = Tone.getTransport().bpm.value || 92
    const div = this.currentSynthParams.arpRate === '8n' ? 2 : this.currentSynthParams.arpRate === '32n' ? 8 : 4
    const intervalMs = (60 / bpm / div) * 1000
    tick()
    this.arpTimer = window.setInterval(tick, Math.max(55, intervalMs))
  }

  private stopArpLoop(): void {
    if (this.arpTimer !== null) {
      window.clearInterval(this.arpTimer)
      this.arpTimer = null
    }
    this.arpIndex = 0
    this.arpDirection = 1
  }

  // ==================== STRUDEL MINI-NOTATION MULTI-LANE LIVE ENGINE ====================

  updateStrudelCode(codeA: string, codeB?: string, enabledA = true, enabledB = false): void {
    this.strudelCodeA = codeA
    if (codeB !== undefined) this.strudelCodeB = codeB
    this.strudelEnabledA = enabledA
    this.strudelEnabledB = enabledB
  }

  startStrudelLoop(
    codeA: string,
    bpm: number,
    onStep: (step: number, tokenIndex: number) => void,
    codeB = '',
    enabledA = true,
    enabledB = false
  ): void {
    this.stopStrudelLoop()
    this.strudelCodeA = codeA
    this.strudelCodeB = codeB
    this.strudelEnabledA = enabledA
    this.strudelEnabledB = enabledB
    this.strudelStep = 0
    this.strudelCycle = 0
    this.strudelOnStep = onStep

    const stepMs = (60 / Math.max(40, Math.min(220, bpm)) / 4) * 1000
    const playSlot = (code: string) => {
      const slots = compileStrudelPattern(code, this.strudelCycle, 16)
      const slot = slots[this.strudelStep]
      if (slot && slot.notes.length > 0) {
        const durSec = Math.max(0.06, ((slot.durationSteps * stepMs) / 1000) * 0.9)
        if (this.currentSynthParams?.engine === 'mono') {
          this.triggerSynthAttackRelease(slot.notes[0], durSec, undefined, slot.velocity)
        } else {
          slot.notes.forEach((n) =>
            this.triggerSynthAttackRelease(n, durSec, undefined, slot.velocity)
          )
        }
      }
      return slot?.tokenIndex ?? -1
    }

    const tick = () => {
      if (!this.initialized) return
      let tokIdx = -1
      if (this.strudelEnabledA && this.strudelCodeA.trim()) {
        tokIdx = playSlot(this.strudelCodeA)
      }
      if (this.strudelEnabledB && this.strudelCodeB.trim()) {
        playSlot(this.strudelCodeB)
      }
      this.strudelOnStep?.(this.strudelStep, tokIdx)

      this.strudelStep = (this.strudelStep + 1) % 16
      if (this.strudelStep === 0) {
        this.strudelCycle++
      }
    }

    tick()
    this.strudelTimer = window.setInterval(tick, Math.max(50, stepMs))
  }

  stopStrudelLoop(): void {
    if (this.strudelTimer !== null) {
      window.clearInterval(this.strudelTimer)
      this.strudelTimer = null
    }
    this.strudelStep = 0
    this.strudelCycle = 0
  }

  // ==================== KOALA MIXER BUSES & AUX SENDS ====================

  applyMixerState(mixer: MixerState): void {
    if (!this.initialized || !this.mixerBuses) return
    const anySolo = (Object.values(mixer)).some((ch) => ch.solo)

    ;(Object.keys(this.mixerBuses) as MixerChannelId[]).forEach((id) => {
      const ch = mixer[id]
      const bus = this.mixerBuses[id]
      if (!ch || !bus) return
      const audible = anySolo ? ch.solo : !ch.mute
      const gainVal = audible ? Tone.dbToGain(clampNum(ch.volume, -36, 6, 0)) : 0
      safeRamp(bus.fader.gain, gainVal, 0.03)
      safeRamp(bus.panner.pan, clampNum(ch.pan, -1, 1, 0), 0.03)
      safeRamp(bus.eq.low, clampNum(ch.eqLow, -12, 12, 0), 0.04)
      safeRamp(bus.eq.mid, clampNum(ch.eqMid, -12, 12, 0), 0.04)
      safeRamp(bus.eq.high, clampNum(ch.eqHigh, -12, 12, 0), 0.04)
      safeRamp(bus.reverbSend.gain, clampNum(ch.reverbSend, 0, 1, 0) * 0.72, 0.04)
      safeRamp(bus.delaySend.gain, clampNum(ch.delaySend, 0, 1, 0) * 0.68, 0.04)
    })
  }

  // ==================== PERFORM FX BUS (KOALA PUNCH-IN) ====================

  applyPerformFx(fx: PerformFxState): void {
    if (!this.initialized) return

    this.stutterAmount = clampNum(fx.stutter.amount, 0, 1, 0)
    if (this.stutterAmount <= 0.03) {
      safeRamp(this.fxStutterGain.gain, 1, 0.02)
    }

    const lpfAmt = clampNum(fx.lpf.amount, 0, 1, 0)
    if (lpfAmt <= 0.02) {
      safeRamp(this.fxLpf.frequency, 20000, 0.04)
      safeRamp(this.fxLpf.Q, 1, 0.04)
    } else {
      const freq = 20000 * Math.pow(140 / 20000, Math.pow(lpfAmt, 0.72))
      safeRamp(this.fxLpf.frequency, freq, 0.03)
      safeRamp(this.fxLpf.Q, 1.5 + lpfAmt * 7.5, 0.03)
    }

    const hpfAmt = clampNum(fx.hpf.amount, 0, 1, 0)
    if (hpfAmt <= 0.02) {
      safeRamp(this.fxHpf.frequency, 20, 0.04)
      safeRamp(this.fxHpf.Q, 1, 0.04)
    } else {
      const freq = 25 * Math.pow(4600 / 25, Math.pow(hpfAmt, 0.8))
      safeRamp(this.fxHpf.frequency, freq, 0.03)
      safeRamp(this.fxHpf.Q, 1.5 + hpfAmt * 6.5, 0.03)
    }

    safeRamp(this.fxCrush.wet, clampNum(fx.crush.amount, 0, 1, 0) * 0.88, 0.03)
    safeRamp(this.fxDrive.wet, clampNum(fx.drive.amount, 0, 1, 0) * 0.85, 0.03)
    const vib = clampNum(fx.vibrato.amount, 0, 1, 0)
    safeRamp(this.fxVibrato.wet, vib, 0.03)
    safeRamp(this.fxVibrato.depth, 0.15 + vib * 0.8, 0.03)
    const del = clampNum(fx.delay.amount, 0, 1, 0)
    safeRamp(this.fxDelay.wet, del * 0.76, 0.03)
    safeRamp(this.fxDelay.feedback, 0.25 + del * 0.52, 0.03)
    safeRamp(this.fxReverb.wet, clampNum(fx.reverb.amount, 0, 1, 0) * 0.82, 0.04)
  }

  // ==================== TRANSPORT & SEQUENCER ====================

  setTransportConfig(bpm: number, swing: number, length: 16 | 32, metronome: boolean): void {
    Tone.getTransport().bpm.value = Math.max(40, Math.min(220, bpm))
    Tone.getTransport().swing = Math.max(0, Math.min(0.75, swing))
    Tone.getTransport().swingSubdivision = '16n'
    this.patternLength = length
    this.metronomeEnabled = metronome
    if (this.currentSynthParams?.lfoSync) {
      this.applyLfoAndWheels()
    }
  }

  startSequencer(onStep: StepCallback): void {
    if (!this.initialized) return
    this.stepCallback = onStep
    this.currentStep = 0

    if (this.transportEventId !== null) {
      Tone.getTransport().clear(this.transportEventId)
    }

    this.transportEventId = Tone.getTransport().scheduleRepeat((time) => {
      const step = this.currentStep % this.patternLength
      if (this.metronomeEnabled && step % 4 === 0) {
        if (step === 0) this.metroHigh.triggerAttackRelease('C6', '32n', time)
        else this.metroLow.triggerAttackRelease('G5', '32n', time)
      }
      this.stepCallback?.(step, time)
      this.currentStep = (this.currentStep + 1) % this.patternLength
    }, '16n')

    Tone.getTransport().start('+0.02')
  }

  stopSequencer(): void {
    Tone.getTransport().stop()
    if (this.transportEventId !== null) {
      Tone.getTransport().clear(this.transportEventId)
      this.transportEventId = null
    }
    this.currentStep = 0
    this.releaseAllSynthNotes()
  }

  // ==================== RECORDING (MIC, RESAMPLE, SYNTH->PAD) ====================

  async startResample(source: 'master' | 'synth'): Promise<void> {
    if (!this.initialized) return
    const rec = source === 'synth' ? this.synthRecorder : this.masterRecorder
    if (rec.state === 'started') return
    await rec.start()
  }

  async stopResample(source: 'master' | 'synth'): Promise<AudioBuffer | null> {
    if (!this.initialized) return null
    const rec = source === 'synth' ? this.synthRecorder : this.masterRecorder
    if (rec.state !== 'started') return null
    const blob = await rec.stop()
    const arrayBuf = await blob.arrayBuffer()
    if (arrayBuf.byteLength < 100) return null
    return await this.getRawContext().decodeAudioData(arrayBuf)
  }

  async startMicRecord(): Promise<void> {
    if (!navigator.mediaDevices?.getUserMedia) {
      throw new Error('Microphone recording is not supported in this browser.')
    }
    this.micStream = await navigator.mediaDevices.getUserMedia({ audio: true })
    this.micChunks = []
    this.micRecorder = new MediaRecorder(this.micStream)
    this.micRecorder.ondataavailable = (e) => {
      if (e.data.size > 0) this.micChunks.push(e.data)
    }
    this.micRecorder.start()
  }

  async stopMicRecord(): Promise<AudioBuffer | null> {
    if (!this.micRecorder || this.micRecorder.state !== 'recording') return null
    const blob = await new Promise<Blob>((resolve) => {
      if (!this.micRecorder) return
      this.micRecorder.onstop = () => {
        resolve(new Blob(this.micChunks, { type: this.micRecorder?.mimeType || 'audio/webm' }))
      }
      this.micRecorder.stop()
    })
    this.micStream?.getTracks().forEach((t) => t.stop())
    this.micStream = null
    this.micRecorder = null

    const arrayBuf = await blob.arrayBuffer()
    if (arrayBuf.byteLength < 100) return null
    return await this.getRawContext().decodeAudioData(arrayBuf)
  }

  async decodeFileToBuffer(file: File): Promise<AudioBuffer> {
    const arrayBuf = await file.arrayBuffer()
    return await this.getRawContext().decodeAudioData(arrayBuf)
  }

  getWaveformValues(): Float32Array {
    if (!this.initialized) return new Float32Array(64)
    return this.waveformAnalyser.getValue() as Float32Array
  }

  getFftValues(): Float32Array {
    if (!this.initialized) return new Float32Array(32)
    return this.fftAnalyser.getValue() as Float32Array
  }

  getMasterLevelDb(): number {
    if (!this.initialized) return -60
    const v = this.meter.getValue()
    return typeof v === 'number' ? v : -60
  }

  setMasterVolume(db: number): void {
    if (!this.initialized) return
    this.masterGain.gain.rampTo(Tone.dbToGain(db), 0.03)
  }

  isReady(): boolean {
    return this.initialized
  }
}

export const audioEngine = new KolaAudioEngine()
