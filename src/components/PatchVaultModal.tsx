import React, { useMemo, useRef, useState } from 'react'
import {
  X,
  Search,
  Play,
  Square,
  Star,
  Download,
  Upload,
  Share2,
  Trash2,
  GitCompare,
  Sparkles,
} from 'lucide-react'
import type {
  SynthModelTag,
  SynthParams,
  SynthPatchCategory,
} from '../types/audio'

interface PatchVaultModalProps {
  isOpen: boolean
  onClose: () => void
  factoryPresets: SynthParams[]
  userPresets: SynthParams[]
  activePresetName: string
  morphPatchBName: string | null
  favorites: Set<string>
  auditioningName: string | null
  onToggleFavorite: (name: string) => void
  onSelectPatch: (patch: SynthParams) => void
  onSetMorphPatchB: (patch: SynthParams) => void
  onAuditionPatch: (patch: SynthParams) => void
  onStopAudition: () => void
  onDeleteUserPatch: (name: string) => void
  onShareCurrentPatch: () => void
  onExportBank: () => void
  onImportBankFile: (file: File) => void
}

type CategoryFilter = 'ALL' | 'FAVS' | 'USER' | SynthPatchCategory

const CATEGORY_FILTERS: { id: CategoryFilter; label: string }[] = [
  { id: 'ALL', label: 'ALL' },
  { id: 'FAVS', label: '★ FAVS' },
  { id: 'USER', label: 'USER' },
  { id: 'PAD', label: 'PAD' },
  { id: 'BASS', label: 'BASS' },
  { id: 'ACID', label: 'ACID' },
  { id: 'KEYS', label: 'KEYS' },
  { id: 'LEAD', label: 'LEAD' },
  { id: 'PLUCK', label: 'PLUCK' },
  { id: 'FX', label: 'FX' },
]

const MODEL_FILTERS: ('ALL' | SynthModelTag)[] = [
  'ALL',
  'Juno-106',
  'TB-303',
  'SH-101',
  'DX7',
  'Prophet-5',
  'CS-80',
  'Moog',
  'OP-1 Field',
  'Dub Box',
  'Custom',
]

const CATEGORY_COLORS: Record<SynthPatchCategory, string> = {
  PAD: '#A855F7',
  BASS: '#FF4D2E',
  ACID: '#2CEAA3',
  KEYS: '#FFB020',
  LEAD: '#3B82F6',
  PLUCK: '#20C4CB',
  FX: '#EC4899',
}

export const PatchVaultModal: React.FC<PatchVaultModalProps> = ({
  isOpen,
  onClose,
  factoryPresets,
  userPresets,
  activePresetName,
  morphPatchBName,
  favorites,
  auditioningName,
  onToggleFavorite,
  onSelectPatch,
  onSetMorphPatchB,
  onAuditionPatch,
  onStopAudition,
  onDeleteUserPatch,
  onShareCurrentPatch,
  onExportBank,
  onImportBankFile,
}) => {
  const [search, setSearch] = useState('')
  const [catFilter, setCatFilter] = useState<CategoryFilter>('ALL')
  const [modelFilter, setModelFilter] = useState<'ALL' | SynthModelTag>('ALL')
  const importRef = useRef<HTMLInputElement | null>(null)

  const userNames = useMemo(
    () => new Set(userPresets.map((u) => u.presetName)),
    [userPresets]
  )

  const allPatches = useMemo(
    () => [...userPresets, ...factoryPresets],
    [userPresets, factoryPresets]
  )

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    return allPatches.filter((patch) => {
      if (catFilter === 'FAVS' && !favorites.has(patch.presetName)) return false
      if (catFilter === 'USER' && !userNames.has(patch.presetName)) return false
      if (
        catFilter !== 'ALL' &&
        catFilter !== 'FAVS' &&
        catFilter !== 'USER' &&
        patch.category !== catFilter
      ) {
        return false
      }
      if (modelFilter !== 'ALL' && (patch.synthModel ?? 'Custom') !== modelFilter) {
        return false
      }
      if (q) {
        const hay = [
          patch.presetName,
          patch.synthModel ?? '',
          patch.category ?? '',
          patch.description ?? '',
          ...(patch.tags ?? []),
        ]
          .join(' ')
          .toLowerCase()
        if (!hay.includes(q)) return false
      }
      return true
    })
  }, [allPatches, catFilter, modelFilter, search, favorites, userNames])

  if (!isOpen) return null

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-3 backdrop-blur-sm sm:p-5"
      onClick={onClose}
    >
      <div
        className="hardware-panel flex max-h-[88vh] w-full max-w-5xl flex-col overflow-hidden rounded-2xl border border-white/15"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Vault Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 bg-[#161413] px-4 py-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#FFB020]/20 text-[#FFB020]">
              <Sparkles className="h-4 w-4" />
            </div>
            <div>
              <h2 className="text-sm font-extrabold tracking-wide text-[#F5F0E8] uppercase">
                SYNTHLIB // PATCH VAULT
              </h2>
              <p className="font-mono-tech text-[10px] text-[#9C9489]">
                {filtered.length} OF {allPatches.length} PATCHES • CLICK ▶ TO AUDITION DEMO RIFF
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={onShareCurrentPatch}
              className="flex items-center gap-1 rounded-lg bg-[#2CEAA3]/15 px-2.5 py-1.5 text-[11px] font-bold text-[#2CEAA3] transition hover:bg-[#2CEAA3]/25"
              title="Copy shareable URL for the current synth patch"
            >
              <Share2 className="h-3.5 w-3.5" /> SHARE URL
            </button>
            <button
              type="button"
              onClick={onExportBank}
              className="flex items-center gap-1 rounded-lg bg-[#2B2825] px-2.5 py-1.5 text-[11px] font-bold text-[#F5F0E8] transition hover:bg-[#3A3531]"
              title="Export current + user patches as JSON"
            >
              <Download className="h-3.5 w-3.5 text-[#3B82F6]" /> EXPORT
            </button>
            <button
              type="button"
              onClick={() => importRef.current?.click()}
              className="flex items-center gap-1 rounded-lg bg-[#2B2825] px-2.5 py-1.5 text-[11px] font-bold text-[#F5F0E8] transition hover:bg-[#3A3531]"
              title="Import .json patch bank into SynthLib"
            >
              <Upload className="h-3.5 w-3.5 text-[#FFB020]" /> IMPORT
            </button>
            <input
              ref={importRef}
              type="file"
              accept=".json,application/json"
              onChange={(e) => {
                const file = e.target.files?.[0]
                if (file) onImportBankFile(file)
                e.target.value = ''
              }}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => {
                onStopAudition()
                onClose()
              }}
              className="rounded-lg bg-[#2B2825] p-1.5 text-[#9C9489] transition hover:bg-white/10 hover:text-white"
              aria-label="Close Patch Vault"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Search & Filter Strips */}
        <div className="flex flex-col gap-2.5 border-b border-white/5 bg-[#1A1817] px-4 py-3">
          <div className="flex flex-wrap items-center gap-2">
            {/* Search Box */}
            <div className="oled-screen flex min-w-[220px] flex-1 items-center gap-2 rounded-xl px-3 py-1.5">
              <Search className="h-3.5 w-3.5 text-[#9C9489]" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search Juno, 303, DX7, Rhodes, Warm, Acid, Dub..."
                className="font-mono-tech w-full bg-transparent text-xs text-[#F5F0E8] outline-none placeholder:text-[#69625A]"
              />
              {search && (
                <button
                  type="button"
                  onClick={() => setSearch('')}
                  className="text-xs text-[#9C9489] hover:text-white"
                >
                  ✕
                </button>
              )}
            </div>

            {/* Category Filter Pills */}
            <div className="flex flex-wrap gap-1">
              {CATEGORY_FILTERS.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => setCatFilter(c.id)}
                  className={`font-mono-tech rounded-lg px-2 py-1 text-[10px] font-bold transition ${
                    catFilter === c.id
                      ? 'bg-[#FFB020] text-[#11100F]'
                      : 'bg-[#252220] text-[#9C9489] hover:text-white'
                  }`}
                >
                  {c.label}
                </button>
              ))}
            </div>
          </div>

          {/* Hardware Model Filter Pills */}
          <div className="flex flex-wrap items-center gap-1">
            <span className="font-mono-tech mr-1 text-[9px] font-bold tracking-wider text-[#69625A] uppercase">
              MODEL:
            </span>
            {MODEL_FILTERS.map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => setModelFilter(m)}
                className={`font-mono-tech rounded-md px-2 py-0.5 text-[10px] font-bold transition ${
                  modelFilter === m
                    ? 'bg-[#2CEAA3] text-[#11100F]'
                    : 'bg-[#131211] text-[#9C9489] hover:text-white'
                }`}
              >
                {m === 'ALL' ? 'ALL MODELS' : m}
              </button>
            ))}
          </div>
        </div>

        {/* Scrollable Patch Cards Grid */}
        <div className="flex-1 overflow-y-auto p-4">
          {filtered.length === 0 ? (
            <div className="flex h-44 flex-col items-center justify-center gap-2 text-center">
              <p className="text-sm font-bold text-[#9C9489]">No matching patches found</p>
              <button
                type="button"
                onClick={() => {
                  setSearch('')
                  setCatFilter('ALL')
                  setModelFilter('ALL')
                }}
                className="rounded-lg bg-[#2B2825] px-3 py-1.5 text-xs font-bold text-[#FFB020] hover:bg-[#3A3531]"
              >
                RESET FILTERS
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {filtered.map((patch) => {
                const isActive = patch.presetName === activePresetName
                const isMorphB = patch.presetName === morphPatchBName
                const isFav = favorites.has(patch.presetName)
                const isUser = userNames.has(patch.presetName)
                const isAuditioning = auditioningName === patch.presetName
                const catColor = CATEGORY_COLORS[patch.category ?? 'KEYS'] ?? '#FFB020'

                // Mini fingerprint bars (0..100%)
                const cutPct = Math.round(
                  Math.max(
                    6,
                    Math.min(
                      100,
                      (Math.log(Math.max(80, patch.filterCutoff) / 80) / Math.log(12000 / 80)) * 100
                    )
                  )
                )
                const resPct = Math.round(Math.max(6, Math.min(100, (patch.filterResonance / 18) * 100)))
                const subPct = Math.round(Math.max(4, Math.min(100, patch.subLevel * 100)))
                const fxPct = Math.round(
                  Math.max(
                    6,
                    Math.min(100, ((patch.delayMix + patch.reverbMix + (patch.junoChorus !== 'off' ? 0.45 : 0)) / 1.8) * 100)
                  )
                )

                return (
                  <div
                    key={`${isUser ? 'u' : 'f'}-${patch.presetName}`}
                    className={`group flex flex-col justify-between gap-2.5 rounded-xl border p-3 transition ${
                      isActive
                        ? 'border-[#FFB020] bg-[#26221E] shadow-[0_0_20px_rgba(255,176,32,0.18)]'
                        : isAuditioning
                          ? 'border-[#2CEAA3] bg-[#1F2421]'
                          : 'border-white/8 bg-[#161413] hover:border-white/20 hover:bg-[#1E1C1A]'
                    }`}
                  >
                    {/* Card Header */}
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0 flex-1">
                        <div className="mb-1 flex flex-wrap items-center gap-1">
                          <span
                            className="font-mono-tech rounded px-1.5 py-0.5 text-[9px] font-extrabold text-[#11100F]"
                            style={{ backgroundColor: catColor }}
                          >
                            {patch.category ?? 'KEYS'}
                          </span>
                          <span className="font-mono-tech rounded bg-white/8 px-1.5 py-0.5 text-[9px] font-bold text-[#F5F0E8]">
                            {patch.synthModel ?? 'Custom'}
                          </span>
                          {isUser && (
                            <span className="font-mono-tech rounded bg-[#3B82F6]/25 px-1.5 py-0.5 text-[9px] font-bold text-[#93C5FD]">
                              USER
                            </span>
                          )}
                        </div>
                        <h3 className="truncate text-sm font-extrabold text-[#F5F0E8]">
                          {patch.presetName}
                        </h3>
                      </div>

                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => onToggleFavorite(patch.presetName)}
                          className={`rounded p-1 transition ${
                            isFav ? 'text-[#FFB020]' : 'text-[#69625A] hover:text-[#FFB020]'
                          }`}
                          title={isFav ? 'Remove from Favorites' : 'Add to Favorites'}
                        >
                          <Star className={`h-3.5 w-3.5 ${isFav ? 'fill-current' : ''}`} />
                        </button>
                        {isUser && (
                          <button
                            type="button"
                            onClick={() => onDeleteUserPatch(patch.presetName)}
                            className="rounded p-1 text-[#69625A] hover:text-red-400"
                            title="Delete user patch"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    </div>

                    {/* Description */}
                    {patch.description && (
                      <p className="line-clamp-2 text-[11px] leading-snug text-[#9C9489]">
                        {patch.description}
                      </p>
                    )}

                    {/* Mini Visual Parameter Fingerprint */}
                    <div className="grid grid-cols-4 gap-1.5 rounded-lg bg-[#0F0E0D] px-2 py-1.5">
                      {[
                        { k: 'CUT', pct: cutPct, color: '#2CEAA3' },
                        { k: 'RES', pct: resPct, color: '#FFB020' },
                        { k: 'SUB', pct: subPct, color: '#FF4D2E' },
                        { k: 'FX', pct: fxPct, color: '#3B82F6' },
                      ].map((bar) => (
                        <div key={bar.k} className="flex flex-col gap-0.5">
                          <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/10">
                            <div
                              className="h-full rounded-full"
                              style={{ width: `${bar.pct}%`, backgroundColor: bar.color }}
                            />
                          </div>
                          <span className="font-mono-tech text-[8px] text-[#69625A]">{bar.k}</span>
                        </div>
                      ))}
                    </div>

                    {/* Tags */}
                    {patch.tags && patch.tags.length > 0 && (
                      <div className="flex flex-wrap gap-1">
                        {patch.tags.slice(0, 3).map((tag) => (
                          <span
                            key={tag}
                            className="font-mono-tech rounded bg-white/5 px-1.5 py-0.5 text-[9px] text-[#9C9489]"
                          >
                            #{tag}
                          </span>
                        ))}
                      </div>
                    )}

                    {/* Action Row: Audition + Load + Morph B */}
                    <div className="flex items-center gap-1.5 pt-1">
                      <button
                        type="button"
                        onClick={() =>
                          isAuditioning ? onStopAudition() : onAuditionPatch(patch)
                        }
                        className={`flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-[11px] font-extrabold transition ${
                          isAuditioning
                            ? 'bg-[#2CEAA3] text-[#11100F] shadow-[0_0_12px_rgba(44,234,163,0.5)]'
                            : 'bg-[#252220] text-[#2CEAA3] hover:bg-[#322E2B]'
                        }`}
                        title="Play live demo riff with this patch"
                      >
                        {isAuditioning ? (
                          <>
                            <Square className="h-3 w-3 fill-current" /> STOP
                          </>
                        ) : (
                          <>
                            <Play className="h-3 w-3 fill-current" /> DEMO
                          </>
                        )}
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          onSelectPatch(patch)
                          onClose()
                        }}
                        className={`flex-1 rounded-lg px-2.5 py-1.5 text-[11px] font-extrabold transition ${
                          isActive
                            ? 'bg-[#FFB020] text-[#11100F]'
                            : 'bg-[#2B2825] text-[#F5F0E8] hover:bg-[#FFB020] hover:text-[#11100F]'
                        }`}
                      >
                        {isActive ? 'LOADED' : 'LOAD PATCH'}
                      </button>

                      <button
                        type="button"
                        onClick={() => onSetMorphPatchB(patch)}
                        className={`flex items-center gap-1 rounded-lg px-2 py-1.5 text-[10px] font-bold transition ${
                          isMorphB
                            ? 'bg-[#3B82F6] text-white'
                            : 'bg-[#252220] text-[#9C9489] hover:text-white'
                        }`}
                        title="Assign as Patch B for real-time A ↔ B Morph slider"
                      >
                        <GitCompare className="h-3 w-3" /> B
                      </button>
                    </div>
                  </div>
                )
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
