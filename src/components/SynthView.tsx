import React, { useMemo, useState } from 'react'
import type {
  JunoChorusMode,
  LfoTarget,
  PadData,
  SynthEngineType,
  SynthOscType,
  SynthParams,
} from '../types/audio'
import { SYNTH_PRESETS } from '../audio/synthPresets'
import { morphSynthParams } from '../audio/patchTools'
import { PatchVaultModal } from './PatchVaultModal'
import { SynthPresetBar } from './synth/SynthPresetBar'
import { OscillatorPanel } from './synth/OscillatorPanel'
import { FilterPanel } from './synth/FilterPanel'
import { EnvelopePanel } from './synth/EnvelopePanel'
import { ModulationPanel } from './synth/ModulationPanel'
import { XyDrivePanel } from './synth/XyDrivePanel'
import { StompboxRack } from './synth/StompboxRack'
import { StrudelDeck } from './synth/StrudelDeck'
import { KeyboardDeck } from './synth/KeyboardDeck'

interface SynthViewProps {
  params: SynthParams
  onChangeParams: (patch: Partial<SynthParams>) => void
  onSelectPreset: (preset: SynthParams) => void
  userPresets: SynthParams[]
  onSaveUserPreset: (name: string) => void
  onDeleteUserPreset: (name: string) => void
  favorites: Set<string>
  onToggleFavorite: (name: string) => void
  auditioningName: string | null
  onAuditionPatch: (patch: SynthParams) => void
  onStopAudition: () => void
  onShareCurrentPatch: () => void
  onExportBank: () => void
  onImportBankFile: (file: File) => void
  activeNotes: Set<string>
  onNoteOn: (note: string) => void
  onNoteOff: (note: string) => void
  onReleaseAllNotes: () => void
  onPitchBend: (semitones: number) => void
  onModWheel: (amount: number) => void
  pads: PadData[]
  captureTargetPadId: string
  onChangeCaptureTargetPad: (padId: string) => void
  isRecordingSynthToPad: boolean
  onToggleSynthRecordToPad: () => void
  onQuickBounceChordToPad: () => void
  onBounceChordBankToPads: () => void
  // Strudel Multi-Lane Live Coding Engine
  strudelCode: string
  onChangeStrudelCode: (code: string) => void
  strudelCodeB: string
  onChangeStrudelCodeB: (code: string) => void
  strudelEnabledA: boolean
  onToggleStrudelLaneA: () => void
  strudelEnabledB: boolean
  onToggleStrudelLaneB: () => void
  isStrudelRunning: boolean
  strudelStep: number
  onToggleStrudelRun: () => void
  onBounceStrudelToPad: () => void
  onExportStrudelToSeq: () => void
  // MIDI-controllable morph
  morphAmount: number
  onChangeMorphAmount: (val: number) => void
}

export const SynthView: React.FC<SynthViewProps> = ({
  params,
  onChangeParams,
  onSelectPreset,
  userPresets,
  onSaveUserPreset,
  onDeleteUserPreset,
  favorites,
  onToggleFavorite,
  auditioningName,
  onAuditionPatch,
  onStopAudition,
  onShareCurrentPatch,
  onExportBank,
  onImportBankFile,
  activeNotes,
  onNoteOn,
  onNoteOff,
  onReleaseAllNotes,
  onPitchBend,
  onModWheel,
  pads,
  captureTargetPadId,
  onChangeCaptureTargetPad,
  isRecordingSynthToPad,
  onToggleSynthRecordToPad,
  onQuickBounceChordToPad,
  onBounceChordBankToPads,
  strudelCode,
  onChangeStrudelCode,
  strudelCodeB,
  onChangeStrudelCodeB,
  strudelEnabledA,
  onToggleStrudelLaneA,
  strudelEnabledB,
  onToggleStrudelLaneB,
  isStrudelRunning,
  strudelStep,
  onToggleStrudelRun,
  onBounceStrudelToPad,
  onExportStrudelToSeq,
  morphAmount,
  onChangeMorphAmount,
}) => {
  const [vaultOpen, setVaultOpen] = useState(false)
  const [morphPatchA, setMorphPatchA] = useState<SynthParams>(() => ({ ...SYNTH_PRESETS[6] }))
  const [morphPatchB, setMorphPatchB] = useState<SynthParams>(() => ({ ...SYNTH_PRESETS[0] }))

  const allPresets = useMemo(
    () => [...SYNTH_PRESETS, ...userPresets],
    [userPresets]
  )

  const loadedPadsOrdered = useMemo(() => {
    const bankOrder: Record<string, number> = { B: 0, D: 1, C: 2, A: 3 }
    return pads
      .filter((p) => p.hasSample)
      .sort((a, b) => bankOrder[a.bank] - bankOrder[b.bank] || a.index - b.index)
  }, [pads])

  const activeSamplePad = useMemo(
    () =>
      pads.find((p) => p.id === (params.samplePadId ?? 'B0')) ??
      loadedPadsOrdered[0] ??
      null,
    [pads, params.samplePadId, loadedPadsOrdered]
  )

  const stepPreset = (dir: -1 | 1) => {
    const idx = allPresets.findIndex((p) => p.presetName === params.presetName)
    const nextIdx = idx === -1 ? 0 : (idx + dir + allPresets.length) % allPresets.length
    const next = allPresets[nextIdx]
    setMorphPatchA({ ...next })
    onChangeMorphAmount(0)
    onSelectPreset(next)
  }

  const handleSelectBasePatch = (patch: SynthParams) => {
    setMorphPatchA({ ...patch })
    onChangeMorphAmount(0)
    onSelectPreset(patch)
  }

  const handleMorphChange = (val: number) => {
    onChangeMorphAmount(val)
    onChangeParams(morphSynthParams(morphPatchA, morphPatchB, val))
  }

  const handleSelectMorphPatchB = (presetName: string) => {
    const found = allPresets.find((p) => p.presetName === presetName)
    if (found) {
      setMorphPatchB({ ...found })
      if (morphAmount > 0) {
        onChangeParams(morphSynthParams(morphPatchA, found, morphAmount))
      }
    }
  }

  const randomizePatch = () => {
    const engines: SynthEngineType[] = ['poly', 'fm', 'duo', 'mono']
    const oscs: SynthOscType[] = ['sawtooth', 'fatsawtooth', 'square', 'fatsquare', 'triangle', 'sine']
    const choruses: JunoChorusMode[] = ['off', 'I', 'II', 'I+II']
    const targets: LfoTarget[] = ['filter', 'pitch', 'amp']
    onChangeParams({
      presetName: 'MUTATED PATCH',
      engine: engines[Math.floor(Math.random() * engines.length)],
      oscType: oscs[Math.floor(Math.random() * oscs.length)],
      detune: Math.round((Math.random() - 0.5) * 44),
      subLevel: Number((Math.random() * 0.85).toFixed(2)),
      noiseLevel: Number((Math.random() * 0.14).toFixed(2)),
      fmHarmonicity: Number((0.5 + Math.random() * 5.5).toFixed(1)),
      fmModIndex: Number((1 + Math.random() * 14).toFixed(1)),
      hpfLevel: Math.floor(Math.random() * 3) as 0 | 1 | 2,
      filterCutoff: Math.round(280 + Math.random() * 5400),
      filterResonance: Number((1 + Math.random() * 12).toFixed(1)),
      filterEnvAmount: Number((0.4 + Math.random() * 3.4).toFixed(1)),
      filterDecay: Number((0.1 + Math.random() * 0.7).toFixed(2)),
      attack: Number((0.004 + Math.random() * 0.15).toFixed(3)),
      decay: Number((0.12 + Math.random() * 0.65).toFixed(2)),
      sustain: Number((0.12 + Math.random() * 0.75).toFixed(2)),
      release: Number((0.12 + Math.random() * 1.1).toFixed(2)),
      lfoTarget: targets[Math.floor(Math.random() * targets.length)],
      lfoRate: Number((0.4 + Math.random() * 7).toFixed(1)),
      lfoDepth: Number((Math.random() * 0.35).toFixed(2)),
      junoChorus: choruses[Math.floor(Math.random() * choruses.length)],
      delayMix: Number((Math.random() * 0.42).toFixed(2)),
      reverbMix: Number((Math.random() * 0.52).toFixed(2)),
      drive: Number((Math.random() * 0.48).toFixed(2)),
    })
  }

  const handleSavePatch = () => {
    const label = window.prompt('Save custom SynthLib patch as:', `${params.presetName} *`)
    if (label && label.trim()) {
      onSaveUserPreset(label.trim())
    }
  }

  return (
    <div className="flex flex-col gap-3.5">
      {/* TOP BAR & 5-PANEL JUNO-106 × VIKTOR NV-1 × ROLAND50 FACEPLATE */}
      <div className="hardware-panel flex flex-col gap-3 rounded-2xl p-3.5">
        <SynthPresetBar
          params={params}
          allPresets={allPresets}
          onChangeParams={onChangeParams}
          onOpenVault={() => setVaultOpen(true)}
          onStepPreset={stepPreset}
          onSavePatch={handleSavePatch}
          onShareCurrentPatch={onShareCurrentPatch}
          onRandomizePatch={randomizePatch}
          pads={pads}
          captureTargetPadId={captureTargetPadId}
          onChangeCaptureTargetPad={onChangeCaptureTargetPad}
          isRecordingSynthToPad={isRecordingSynthToPad}
          onToggleSynthRecordToPad={onToggleSynthRecordToPad}
          onQuickBounceChordToPad={onQuickBounceChordToPad}
          onBounceChordBankToPads={onBounceChordBankToPads}
          morphPatchA={morphPatchA}
          morphPatchB={morphPatchB}
          morphAmount={morphAmount}
          onSnapshotMorphA={() => {
            setMorphPatchA({ ...params })
            onChangeMorphAmount(0)
          }}
          onChangeMorphAmount={handleMorphChange}
          onSelectMorphPatchB={handleSelectMorphPatchB}
        />

        <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-5">
          <OscillatorPanel
            params={params}
            loadedPadsOrdered={loadedPadsOrdered}
            activeSamplePad={activeSamplePad}
            onChangeParams={onChangeParams}
          />
          <FilterPanel params={params} onChangeParams={onChangeParams} />
          <EnvelopePanel params={params} onChangeParams={onChangeParams} />
          <ModulationPanel params={params} onChangeParams={onChangeParams} />
          <XyDrivePanel params={params} onChangeParams={onChangeParams} />
        </div>

        <StompboxRack params={params} onChangeParams={onChangeParams} />
      </div>

      {/* STRUDEL MINI-NOTATION LIVE PATTERN CODER */}
      <StrudelDeck
        strudelCode={strudelCode}
        onChangeStrudelCode={onChangeStrudelCode}
        strudelCodeB={strudelCodeB}
        onChangeStrudelCodeB={onChangeStrudelCodeB}
        strudelEnabledA={strudelEnabledA}
        onToggleStrudelLaneA={onToggleStrudelLaneA}
        strudelEnabledB={strudelEnabledB}
        onToggleStrudelLaneB={onToggleStrudelLaneB}
        isStrudelRunning={isStrudelRunning}
        strudelStep={strudelStep}
        onToggleStrudelRun={onToggleStrudelRun}
        captureTargetPadId={captureTargetPadId}
        isRecordingSynthToPad={isRecordingSynthToPad}
        onBounceStrudelToPad={onBounceStrudelToPad}
        onExportStrudelToSeq={onExportStrudelToSeq}
      />

      {/* BOTTOM ROLAND50.STUDIO KEYBOARD DECK */}
      <KeyboardDeck
        params={params}
        activeNotes={activeNotes}
        onChangeParams={onChangeParams}
        onNoteOn={onNoteOn}
        onNoteOff={onNoteOff}
        onReleaseAllNotes={onReleaseAllNotes}
        onPitchBend={onPitchBend}
        onModWheel={onModWheel}
      />

      {/* SYNTHLIB VISUAL PATCH VAULT MODAL */}
      <PatchVaultModal
        isOpen={vaultOpen}
        onClose={() => setVaultOpen(false)}
        factoryPresets={SYNTH_PRESETS}
        userPresets={userPresets}
        activePresetName={params.presetName}
        morphPatchBName={morphPatchB.presetName}
        favorites={favorites}
        auditioningName={auditioningName}
        onToggleFavorite={onToggleFavorite}
        onSelectPatch={handleSelectBasePatch}
        onSetMorphPatchB={(patch) => {
          setMorphPatchB({ ...patch })
          if (morphAmount > 0) {
            onChangeParams(morphSynthParams(morphPatchA, patch, morphAmount))
          }
        }}
        onAuditionPatch={onAuditionPatch}
        onStopAudition={onStopAudition}
        onDeleteUserPatch={onDeleteUserPreset}
        onShareCurrentPatch={onShareCurrentPatch}
        onExportBank={onExportBank}
        onImportBankFile={onImportBankFile}
      />
    </div>
  )
}
