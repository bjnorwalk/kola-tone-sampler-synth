import type { MixerState, PadData, PatternData, SynthParams } from '../types/audio'

const SESSION_KEY = 'kola-tone-session-v1'
const DB_NAME = 'kola-tone-db'
const STORE_NAME = 'custom-pads'

export interface SavedPadOverride {
  id: string
  name: string
  color: string
  trimStart: number
  trimEnd: number
  pitch: number
  volume: number
  pan: number
  tone: number
  attack: number
  release: number
  reverse: boolean
  playMode: PadData['playMode']
  chokeGroup: number
  bpmSync?: boolean
  originalBpm?: number
}

export interface SavedSessionState {
  version: 1
  savedAt: number
  bpm: number
  swing: number
  activePatternIndex: number
  songModeEnabled: boolean
  songChain: number[]
  patterns: PatternData[]
  synthParams: SynthParams
  strudelCode: string
  strudelCodeB?: string
  strudelEnabledB?: boolean
  mixer?: MixerState
  padOverrides: Record<string, SavedPadOverride>
}

export function saveSessionState(state: SavedSessionState): void {
  try {
    localStorage.setItem(SESSION_KEY, JSON.stringify(state))
  } catch {
    // Ignore storage quota errors cleanly
  }
}

export function loadSessionState(): SavedSessionState | null {
  try {
    const raw = localStorage.getItem(SESSION_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as SavedSessionState
    if (!parsed || parsed.version !== 1 || !Array.isArray(parsed.patterns)) return null
    return parsed
  } catch {
    return null
  }
}

export function clearSessionState(): void {
  try {
    localStorage.removeItem(SESSION_KEY)
  } catch {
    // ignore
  }
}

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB unavailable'))
      return
    }
    const req = indexedDB.open(DB_NAME, 1)
    req.onupgradeneeded = () => {
      const db = req.result
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME)
      }
    }
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error)
  })
}

export interface StoredCustomPad {
  padId: string
  name: string
  color: string
  wavBlob: Blob
}

export async function saveCustomPadAudio(entry: StoredCustomPad): Promise<void> {
  try {
    const db = await openDb()
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite')
      tx.objectStore(STORE_NAME).put(entry, entry.padId)
      tx.oncomplete = () => resolve()
      tx.onerror = () => reject(tx.error)
    })
    db.close()
  } catch {
    // non-fatal
  }
}

export async function deleteCustomPadAudio(padId: string): Promise<void> {
  try {
    const db = await openDb()
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite')
      tx.objectStore(STORE_NAME).delete(padId)
      tx.oncomplete = () => resolve()
      tx.onerror = () => reject(tx.error)
    })
    db.close()
  } catch {
    // non-fatal
  }
}

export async function loadAllCustomPadAudio(): Promise<StoredCustomPad[]> {
  try {
    const db = await openDb()
    const items = await new Promise<StoredCustomPad[]>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly')
      const req = tx.objectStore(STORE_NAME).getAll()
      req.onsuccess = () => resolve((req.result as StoredCustomPad[]) ?? [])
      req.onerror = () => reject(req.error)
    })
    db.close()
    return items
  } catch {
    return []
  }
}

export async function clearAllCustomPadAudio(): Promise<void> {
  try {
    const db = await openDb()
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite')
      tx.objectStore(STORE_NAME).clear()
      tx.oncomplete = () => resolve()
      tx.onerror = () => reject(tx.error)
    })
    db.close()
  } catch {
    // non-fatal
  }
}

// ==================== PORTABLE .KOLA.JSON PROJECT EXPORT & IMPORT ====================

interface SerializedCustomPad {
  padId: string
  name: string
  color: string
  wavBase64: string
}

interface KolaProjectBundle {
  format: 'kola-tone-project'
  version: 1
  exportedAt: string
  session: SavedSessionState
  customPads: SerializedCustomPad[]
}

async function blobToBase64(blob: Blob): Promise<string> {
  const bytes = new Uint8Array(await blob.arrayBuffer())
  let bin = ''
  const chunk = 0x8000
  for (let i = 0; i < bytes.length; i += chunk) {
    bin += String.fromCharCode(...bytes.subarray(i, i + chunk))
  }
  return btoa(bin)
}

function base64ToBlob(b64: string, type = 'audio/wav'): Blob {
  const bin = atob(b64)
  const bytes = new Uint8Array(bin.length)
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i)
  return new Blob([bytes], { type })
}

export async function exportKolaProjectFile(session: SavedSessionState): Promise<void> {
  const stored = await loadAllCustomPadAudio()
  const customPads: SerializedCustomPad[] = []
  for (const item of stored) {
    customPads.push({
      padId: item.padId,
      name: item.name,
      color: item.color,
      wavBase64: await blobToBase64(item.wavBlob),
    })
  }
  const bundle: KolaProjectBundle = {
    format: 'kola-tone-project',
    version: 1,
    exportedAt: new Date().toISOString(),
    session,
    customPads,
  }
  const blob = new Blob([JSON.stringify(bundle)], { type: 'application/json' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = `kola-tone-project-${session.bpm}bpm.kola.json`
  a.click()
  URL.revokeObjectURL(url)
}

export async function importKolaProjectFile(file: File): Promise<SavedSessionState> {
  const text = await file.text()
  const parsed = JSON.parse(text) as KolaProjectBundle
  if (!parsed || parsed.format !== 'kola-tone-project' || !parsed.session) {
    throw new Error('Invalid .kola.json project file')
  }
  saveSessionState(parsed.session)
  await clearAllCustomPadAudio()
  if (Array.isArray(parsed.customPads)) {
    for (const cp of parsed.customPads) {
      if (cp.padId && cp.wavBase64) {
        await saveCustomPadAudio({
          padId: cp.padId,
          name: cp.name,
          color: cp.color,
          wavBlob: base64ToBlob(cp.wavBase64),
        })
      }
    }
  }
  return parsed.session
}
