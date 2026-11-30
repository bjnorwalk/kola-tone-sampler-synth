import type { SynthParams, SynthPatchCategory } from '../types/audio'
import { SYNTH_PRESETS } from './synthPresets'
import { audioEngine } from './engine'

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t
}

function lerpLog(a: number, b: number, t: number): number {
  const sa = Math.max(20, a)
  const sb = Math.max(20, b)
  return sa * Math.pow(sb / sa, t)
}

/**
 * Smoothly morphs all continuous synth parameters between Patch A (t = 0) and Patch B (t = 1).
 */
export function morphSynthParams(a: SynthParams, b: SynthParams, t: number): SynthParams {
  const m = Math.max(0, Math.min(1, t))
  const pick = m < 0.5 ? a : b

  return {
    ...pick,
    presetName:
      m <= 0.02
        ? a.presetName
        : m >= 0.98
          ? b.presetName
          : `${a.presetName.slice(0, 10)} ⇄ ${b.presetName.slice(0, 10)}`,
    detune: Math.round(lerp(a.detune, b.detune, m)),
    osc2Level: Number(lerp(a.osc2Level ?? 0, b.osc2Level ?? 0, m).toFixed(2)),
    osc2Semi: Math.round(lerp(a.osc2Semi ?? 7, b.osc2Semi ?? 7, m)),
    subLevel: Number(lerp(a.subLevel, b.subLevel, m).toFixed(2)),
    noiseLevel: Number(lerp(a.noiseLevel, b.noiseLevel, m).toFixed(2)),
    sampleStart: Number(lerp(a.sampleStart ?? 0, b.sampleStart ?? 0, m).toFixed(2)),
    fmHarmonicity: Number(lerp(a.fmHarmonicity, b.fmHarmonicity, m).toFixed(2)),
    fmModIndex: Number(lerp(a.fmModIndex, b.fmModIndex, m).toFixed(2)),
    filterCutoff: Math.round(lerpLog(a.filterCutoff, b.filterCutoff, m)),
    filterResonance: Number(lerp(a.filterResonance, b.filterResonance, m).toFixed(1)),
    filterEnvAmount: Number(lerp(a.filterEnvAmount, b.filterEnvAmount, m).toFixed(2)),
    filterDecay: Number(lerp(a.filterDecay, b.filterDecay, m).toFixed(2)),
    attack: Number(lerp(a.attack, b.attack, m).toFixed(3)),
    decay: Number(lerp(a.decay, b.decay, m).toFixed(2)),
    sustain: Number(lerp(a.sustain, b.sustain, m).toFixed(2)),
    release: Number(lerp(a.release, b.release, m).toFixed(2)),
    glide: Number(lerp(a.glide, b.glide, m).toFixed(3)),
    lfoRate: Number(lerp(a.lfoRate, b.lfoRate, m).toFixed(2)),
    lfoDepth: Number(lerp(a.lfoDepth, b.lfoDepth, m).toFixed(2)),
    chorusMix: Number(lerp(a.chorusMix, b.chorusMix, m).toFixed(2)),
    delayMix: Number(lerp(a.delayMix, b.delayMix, m).toFixed(2)),
    reverbMix: Number(lerp(a.reverbMix, b.reverbMix, m).toFixed(2)),
    phaserMix: Number(lerp(a.phaserMix ?? 0, b.phaserMix ?? 0, m).toFixed(2)),
    lofiMix: Number(lerp(a.lofiMix ?? 0, b.lofiMix ?? 0, m).toFixed(2)),
    eqLow: Number(lerp(a.eqLow ?? 0, b.eqLow ?? 0, m).toFixed(1)),
    eqHigh: Number(lerp(a.eqHigh ?? 0, b.eqHigh ?? 0, m).toFixed(1)),
    drive: Number(lerp(a.drive, b.drive, m).toFixed(2)),
    volume: Number(lerp(a.volume, b.volume, m).toFixed(1)),
  }
}

// ==================== URL PATCH SHARING ====================

export function encodePatchToShareUrl(patch: SynthParams): string {
  const json = JSON.stringify(patch)
  const bytes = new TextEncoder().encode(json)
  let binary = ''
  bytes.forEach((b) => {
    binary += String.fromCharCode(b)
  })
  const b64 = btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
  const url = new URL(window.location.href)
  url.searchParams.set('patch', b64)
  return url.toString()
}

export function decodePatchFromUrl(): SynthParams | null {
  try {
    const params = new URLSearchParams(window.location.search)
    const raw = params.get('patch')
    if (!raw) return null
    const padded = raw.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((raw.length + 3) % 4)
    const binary = atob(padded)
    const bytes = new Uint8Array(binary.length)
    for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i)
    const parsed = JSON.parse(new TextDecoder().decode(bytes)) as Partial<SynthParams>
    if (!parsed || typeof parsed !== 'object') return null
    return { ...SYNTH_PRESETS[0], ...parsed }
  } catch {
    return null
  }
}

// ==================== JSON PATCH BANK IMPORT / EXPORT ====================

export function exportPatchesJson(patches: SynthParams[], filename = 'kola-tone-synthlib.json'): void {
  const payload = {
    app: 'KOLA // TONE SynthLib',
    version: 1,
    exportedAt: new Date().toISOString(),
    patches,
  }
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  a.click()
  URL.revokeObjectURL(url)
}

export function parseImportedPatchesJson(text: string): SynthParams[] {
  const parsed = JSON.parse(text) as unknown
  const arr = Array.isArray(parsed)
    ? parsed
    : typeof parsed === 'object' && parsed !== null && Array.isArray((parsed as { patches?: unknown[] }).patches)
      ? (parsed as { patches: unknown[] }).patches
      : typeof parsed === 'object' && parsed !== null && 'presetName' in parsed
        ? [parsed]
        : []

  return arr
    .filter((item): item is Partial<SynthParams> => typeof item === 'object' && item !== null)
    .map((item, idx) => ({
      ...SYNTH_PRESETS[0],
      ...item,
      presetName:
        typeof item.presetName === 'string' && item.presetName.trim()
          ? item.presetName.trim()
          : `Imported Patch ${idx + 1}`,
      synthModel: item.synthModel ?? 'Custom',
    }))
}

// ==================== LIVE MUSICAL AUDITION DEMOS ====================

interface DemoEvent {
  atMs: number
  notes: string[]
  durSec: number
  velocity?: number
}

const DEMO_PHRASES: Record<SynthPatchCategory, { totalMs: number; events: DemoEvent[] }> = {
  BASS: {
    totalMs: 1750,
    events: [
      { atMs: 0, notes: ['C2'], durSec: 0.24, velocity: 0.95 },
      { atMs: 320, notes: ['C2'], durSec: 0.18, velocity: 0.8 },
      { atMs: 560, notes: ['Eb2'], durSec: 0.22, velocity: 0.9 },
      { atMs: 880, notes: ['F2'], durSec: 0.26, velocity: 0.92 },
      { atMs: 1200, notes: ['G2'], durSec: 0.36, velocity: 0.88 },
    ],
  },
  ACID: {
    totalMs: 1700,
    events: [
      { atMs: 0, notes: ['C2'], durSec: 0.16, velocity: 0.98 },
      { atMs: 180, notes: ['C3'], durSec: 0.14, velocity: 0.82 },
      { atMs: 360, notes: ['Eb2'], durSec: 0.18, velocity: 0.92 },
      { atMs: 600, notes: ['F2'], durSec: 0.16, velocity: 0.94 },
      { atMs: 820, notes: ['G2'], durSec: 0.2, velocity: 0.9 },
      { atMs: 1080, notes: ['Bb2'], durSec: 0.15, velocity: 0.86 },
      { atMs: 1280, notes: ['G2'], durSec: 0.28, velocity: 0.95 },
    ],
  },
  KEYS: {
    totalMs: 1950,
    events: [
      { atMs: 0, notes: ['C3', 'Eb3', 'G3', 'Bb3', 'D4'], durSec: 0.78, velocity: 0.82 },
      { atMs: 880, notes: ['F3', 'Ab3', 'C4', 'Eb4', 'G4'], durSec: 0.85, velocity: 0.84 },
    ],
  },
  PAD: {
    totalMs: 2150,
    events: [
      { atMs: 0, notes: ['C3', 'G3', 'Bb3', 'D4', 'Eb4'], durSec: 1.55, velocity: 0.78 },
    ],
  },
  LEAD: {
    totalMs: 1850,
    events: [
      { atMs: 0, notes: ['C4'], durSec: 0.22, velocity: 0.9 },
      { atMs: 250, notes: ['Eb4'], durSec: 0.22, velocity: 0.88 },
      { atMs: 500, notes: ['G4'], durSec: 0.34, velocity: 0.94 },
      { atMs: 920, notes: ['F4'], durSec: 0.22, velocity: 0.85 },
      { atMs: 1180, notes: ['Bb4'], durSec: 0.48, velocity: 0.92 },
    ],
  },
  PLUCK: {
    totalMs: 1650,
    events: [
      { atMs: 0, notes: ['C4'], durSec: 0.16, velocity: 0.9 },
      { atMs: 160, notes: ['Eb4'], durSec: 0.16, velocity: 0.84 },
      { atMs: 320, notes: ['G4'], durSec: 0.16, velocity: 0.88 },
      { atMs: 480, notes: ['Bb4'], durSec: 0.16, velocity: 0.92 },
      { atMs: 640, notes: ['C5'], durSec: 0.22, velocity: 0.95 },
      { atMs: 920, notes: ['G4'], durSec: 0.2, velocity: 0.84 },
      { atMs: 1160, notes: ['Eb4'], durSec: 0.28, velocity: 0.82 },
    ],
  },
  FX: {
    totalMs: 1850,
    events: [
      { atMs: 0, notes: ['C3'], durSec: 0.55, velocity: 0.92 },
      { atMs: 750, notes: ['G3'], durSec: 0.65, velocity: 0.9 },
    ],
  },
}

let activeTimers: number[] = []

export function stopPatchAudition(): void {
  activeTimers.forEach((id) => window.clearTimeout(id))
  activeTimers = []
  audioEngine.releaseAllSynthNotes()
}

export function playPatchAudition(patch: SynthParams, onDone?: () => void): void {
  stopPatchAudition()
  audioEngine.applySynthParams(patch)

  const cat: SynthPatchCategory = patch.category ?? 'KEYS'
  const phrase = DEMO_PHRASES[cat] ?? DEMO_PHRASES.KEYS

  phrase.events.forEach((ev) => {
    const t = window.setTimeout(() => {
      if (patch.engine === 'mono') {
        audioEngine.triggerSynthAttackRelease(ev.notes[0], ev.durSec, undefined, ev.velocity ?? 0.9)
      } else {
        ev.notes.forEach((n) =>
          audioEngine.triggerSynthAttackRelease(n, ev.durSec, undefined, ev.velocity ?? 0.86)
        )
      }
    }, ev.atMs)
    activeTimers.push(t)
  })

  const endTimer = window.setTimeout(() => {
    activeTimers = []
    onDone?.()
  }, phrase.totalMs)
  activeTimers.push(endTimer)
}
