/**
 * Lightweight Strudel / TidalCycles mini-notation parser for 16-step live synth coding.
 *
 * Supported syntax:
 *  - Notes: c2, eb3, f#4, bb1 (case-insensitive)
 *  - Rests: ~ or -
 *  - Chords: [c3,eb3,g3,bb3]
 *  - Subdivisions: [c2 eb2] (splits slot evenly)
 *  - Multipliers: c2*2, eb3*4
 *  - Alternation per bar cycle: <c2 eb2 f2 g2>
 *  - Euclidean rhythms: c2(3,8), g3(5,16)
 */

export interface StrudelStepSlot {
  notes: string[] // empty = rest
  durationSteps: number
  velocity: number
  tokenIndex: number
}

export interface StrudelPreset {
  name: string
  code: string
  recommendedPatch?: string
}

export const STRUDEL_PRESETS: StrudelPreset[] = [
  {
    name: 'ACID 303',
    code: 'c2 [c2 c3] ~ eb2 f2 ~ [g2 f2] <bb1 g1>',
    recommendedPatch: 'TB-303 Acid Squelch',
  },
  {
    name: 'JUNO CHORDS',
    code: '[c3,eb3,g3,bb3] ~ ~ [ab2,c3,eb3,g3] ~ [f2,ab2,c3,eb3] ~ [g2,b2,d3,f3]',
    recommendedPatch: 'Juno-106 Brass Pad',
  },
  {
    name: 'EUCLID (5,16)',
    code: 'c3(5,16)',
    recommendedPatch: 'FM Glass Pluck',
  },
  {
    name: 'DUB SKANK',
    code: '~ [c3,eb3,g3] ~ [c3,eb3,g3] ~ [f3,ab3,c4] ~ [g3,bb3,d4]',
    recommendedPatch: 'Lo-Fi Rhodes',
  },
  {
    name: 'CYBER ARP',
    code: 'c2 c3 [eb2 eb3] g2 [f2 f3] <ab2 g2> [bb1 bb2] g2',
    recommendedPatch: 'NV-1 Cyberpunk Lead',
  },
  {
    name: 'SH-101 SUB',
    code: 'c2 ~ c2 [eb2 f2] ~ g1 [bb1 c2] ~',
    recommendedPatch: 'SH-101 Sub Bass',
  },
]

const NOTE_RE = /^([a-gA-G][#b]?)(\d)$/

function normalizeNote(raw: string): string | null {
  const m = raw.trim().match(NOTE_RE)
  if (!m) return null
  const letter = m[1][0].toUpperCase()
  const acc = m[1].slice(1)
  return `${letter}${acc}${m[2]}`
}

function splitTopLevelTokens(input: string): string[] {
  const tokens: string[] = []
  let buf = ''
  let depthSquare = 0
  let depthAngle = 0
  let depthParen = 0

  for (let i = 0; i < input.length; i++) {
    const ch = input[i]
    if (ch === '[') depthSquare++
    else if (ch === ']') depthSquare = Math.max(0, depthSquare - 1)
    else if (ch === '<') depthAngle++
    else if (ch === '>') depthAngle = Math.max(0, depthAngle - 1)
    else if (ch === '(') depthParen++
    else if (ch === ')') depthParen = Math.max(0, depthParen - 1)

    if (/\s/.test(ch) && depthSquare === 0 && depthAngle === 0 && depthParen === 0) {
      if (buf.trim()) {
        tokens.push(buf.trim())
        buf = ''
      }
    } else {
      buf += ch
    }
  }
  if (buf.trim()) tokens.push(buf.trim())
  return tokens
}

function buildEuclideanSteps(pulses: number, steps: number): boolean[] {
  const p = Math.max(0, Math.min(steps, pulses))
  const result: boolean[] = new Array(steps).fill(false)
  if (p === 0) return result
  for (let i = 0; i < p; i++) {
    const idx = Math.floor((i * steps) / p)
    result[idx] = true
  }
  return result
}

function parseSingleEvent(token: string, cycle: number): string[] {
  let t = token.trim()
  if (!t || t === '~' || t === '-') return []

  // Alternation: <a b c>
  if (t.startsWith('<') && t.endsWith('>')) {
    const inner = splitTopLevelTokens(t.slice(1, -1))
    if (inner.length === 0) return []
    const chosen = inner[cycle % inner.length]
    return parseSingleEvent(chosen, cycle)
  }

  // Chord: [c3,eb3,g3]
  if (t.startsWith('[') && t.endsWith(']') && t.includes(',')) {
    return t
      .slice(1, -1)
      .split(',')
      .map((n) => normalizeNote(n))
      .filter((n): n is string => n !== null)
  }

  const single = normalizeNote(t)
  return single ? [single] : []
}

/**
 * Compiles a Strudel mini-notation string into a 16-step array for the given bar cycle.
 */
export function compileStrudelPattern(code: string, cycle = 0, totalSteps = 16): StrudelStepSlot[] {
  const slots: StrudelStepSlot[] = Array.from({ length: totalSteps }, () => ({
    notes: [],
    durationSteps: 1,
    velocity: 0.85,
    tokenIndex: -1,
  }))

  const trimmed = code.trim()
  if (!trimmed) return slots

  const topTokens = splitTopLevelTokens(trimmed)
  if (topTokens.length === 0) return slots

  // Single Euclidean expression covering the full bar: e.g. c3(5,16) or [c3,eb3,g3](3,8)
  if (topTokens.length === 1) {
    const eucMatch = topTokens[0].match(/^(.+)\((\d+),(\d+)\)$/)
    if (eucMatch) {
      const notes = parseSingleEvent(eucMatch[1], cycle)
      const pulses = parseInt(eucMatch[2], 10)
      const steps = Math.max(1, Math.min(totalSteps, parseInt(eucMatch[3], 10)))
      const pattern = buildEuclideanSteps(pulses, steps)
      for (let i = 0; i < totalSteps; i++) {
        if (pattern[i % steps] && notes.length > 0) {
          slots[i] = {
            notes,
            durationSteps: 1,
            velocity: i % 4 === 0 ? 0.96 : 0.78,
            tokenIndex: 0,
          }
        }
      }
      return slots
    }
  }

  const stepSpan = totalSteps / topTokens.length

  topTokens.forEach((rawToken, tokenIdx) => {
    const baseStep = Math.floor(tokenIdx * stepSpan)
    const spanSteps = Math.max(1, Math.round(stepSpan))

    // Euclidean inside a token list
    const eucMatch = rawToken.match(/^(.+)\((\d+),(\d+)\)$/)
    if (eucMatch) {
      const notes = parseSingleEvent(eucMatch[1], cycle)
      const pulses = parseInt(eucMatch[2], 10)
      const steps = Math.max(1, parseInt(eucMatch[3], 10))
      const pat = buildEuclideanSteps(pulses, steps)
      for (let k = 0; k < spanSteps; k++) {
        const s = baseStep + k
        if (s < totalSteps && pat[k % steps] && notes.length > 0) {
          slots[s] = { notes, durationSteps: 1, velocity: 0.85, tokenIndex: tokenIdx }
        }
      }
      return
    }

    // Multiplier: c2*2
    const multMatch = rawToken.match(/^(.+)\*(\d+)$/)
    if (multMatch) {
      const notes = parseSingleEvent(multMatch[1], cycle)
      const count = Math.max(1, Math.min(8, parseInt(multMatch[2], 10)))
      for (let k = 0; k < count; k++) {
        const s = baseStep + Math.floor((k * spanSteps) / count)
        if (s < totalSteps && notes.length > 0) {
          slots[s] = {
            notes,
            durationSteps: Math.max(1, Math.floor(spanSteps / count)),
            velocity: k === 0 ? 0.95 : 0.76,
            tokenIndex: tokenIdx,
          }
        }
      }
      return
    }

    // Subdivision group: [c2 eb2] (space-separated, NOT comma chord)
    if (rawToken.startsWith('[') && rawToken.endsWith(']') && !rawToken.includes(',')) {
      const subTokens = splitTopLevelTokens(rawToken.slice(1, -1))
      if (subTokens.length > 0) {
        subTokens.forEach((sub, subIdx) => {
          const s = baseStep + Math.floor((subIdx * spanSteps) / subTokens.length)
          const notes = parseSingleEvent(sub, cycle)
          if (s < totalSteps && notes.length > 0) {
            slots[s] = {
              notes,
              durationSteps: Math.max(1, Math.floor(spanSteps / subTokens.length)),
              velocity: subIdx === 0 ? 0.92 : 0.76,
              tokenIndex: tokenIdx,
            }
          }
        })
      }
      return
    }

    // Plain note, chord [c3,eb3,g3], alternation <c2 eb2>, or rest ~
    const notes = parseSingleEvent(rawToken, cycle)
    if (notes.length > 0 && baseStep < totalSteps) {
      slots[baseStep] = {
        notes,
        durationSteps: Math.min(4, spanSteps),
        velocity: baseStep % 4 === 0 ? 0.94 : 0.82,
        tokenIndex: tokenIdx,
      }
    }
  })

  return slots
}
