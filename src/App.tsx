import { useCallback, useEffect, useRef, useState } from 'react'
import { Sparkles } from 'lucide-react'
import type { AppMode, SynthParams } from './types/audio'
import { audioEngine } from './audio/engine'
import { SYNTH_PRESETS } from './audio/synthPresets'
import { loadSessionState } from './storage/projectStore'
import { useMixerAndPerform } from './state/useMixerAndPerform'
import { useSamplerState } from './state/useSamplerState'
import { useSequencerState } from './state/useSequencerState'
import { useSynthState } from './state/useSynthState'
import {
  useWorkstationHistory,
  type CommitSnapshotFn,
} from './state/useWorkstationHistory'
import { useProjectPersistence } from './state/useProjectPersistence'
import { useMidiMapping } from './state/useMidiMapping'
import { useKeyboardShortcuts } from './state/useKeyboardShortcuts'
import { ConsoleHeader } from './components/ConsoleHeader'
import { SamplerView } from './components/SamplerView'
import { SynthView } from './components/SynthView'
import { SequencerView } from './components/SequencerView'
import { MixerView } from './components/MixerView'
import { PerformView } from './components/PerformView'
import { MidiLearnModal } from './components/MidiLearnModal'

export function App() {
  const initialSaved = useRef(loadSessionState())
  const [mode, setMode] = useState<AppMode>('sample')
  const [audioStarted, setAudioStarted] = useState(false)
  const [toast, setToast] = useState<string | null>(null)
  const toastTimer = useRef<number | null>(null)

  // Cross-hook bridge refs to keep hook composition flat and free of stale closures
  const commitSnapshotRef = useRef<CommitSnapshotFn | null>(null)
  const recordOverdubRef = useRef<((padId: string, pitchOffset: number) => void) | null>(null)
  const synthParamsBridgeRef = useRef<SynthParams>(SYNTH_PRESETS[0])
  const selectSynthPresetBridgeRef = useRef<
    ((preset: SynthParams, recordHistory?: boolean) => void) | null
  >(null)

  const showToast = useCallback((msg: string) => {
    setToast(msg)
    if (toastTimer.current) window.clearTimeout(toastTimer.current)
    toastTimer.current = window.setTimeout(() => setToast(null), 3200)
  }, [])

  useEffect(() => {
    return () => {
      if (toastTimer.current) window.clearTimeout(toastTimer.current)
    }
  }, [])

  const mixerPerform = useMixerAndPerform({
    initialMixer: initialSaved.current?.mixer,
    showToast,
  })

  const bootAudio = useCallback(async () => {
    if (!audioEngine.isReady()) {
      await audioEngine.ensureStarted(synthParamsBridgeRef.current)
      audioEngine.applyPerformFx(mixerPerform.fxStateRef.current)
      audioEngine.applyMixerState(mixerPerform.mixerRef.current)
      audioEngine.setMasterVolume(mixerPerform.masterVolRef.current)
      setAudioStarted(true)
    }
  }, [mixerPerform.fxStateRef, mixerPerform.mixerRef, mixerPerform.masterVolRef])

  const sampler = useSamplerState({
    bootAudio,
    showToast,
    commitSnapshotRef,
    recordOverdubRef,
  })

  const handleSelectSynthPresetBridge = useCallback(
    (preset: SynthParams, recordHistory?: boolean) => {
      selectSynthPresetBridgeRef.current?.(preset, recordHistory)
    },
    []
  )

  const sequencer = useSequencerState({
    initialSaved: initialSaved.current,
    padsRef: sampler.padsRef,
    synthParamsRef: synthParamsBridgeRef,
    mixerRef: mixerPerform.mixerRef,
    masterVolRef: mixerPerform.masterVolRef,
    bootAudio,
    flashPad: sampler.flashPad,
    onSelectSynthPreset: handleSelectSynthPresetBridge,
    showToast,
    commitSnapshotRef,
  })
  recordOverdubRef.current = sequencer.recordOverdubPadStep

  const synth = useSynthState({
    initialSaved: initialSaved.current,
    bpm: sequencer.bpm,
    bootAudio,
    showToast,
    setMode,
    setActiveBank: sampler.setActiveBank,
    recordingState: sampler.recordingState,
    setRecordingState: sampler.setRecordingState,
    assignBufferToPad: sampler.assignBufferToPad,
    onUpdatePad: sampler.handleUpdatePad,
    onExportStrudelNotesToActivePattern: sequencer.replaceActivePatternSynthNotes,
    commitSnapshotRef,
  })
  synthParamsBridgeRef.current = synth.synthParams
  selectSynthPresetBridgeRef.current = synth.selectSynthPreset

  const history = useWorkstationHistory({
    getCurrentState: () => ({
      patterns: sequencer.patternsRef.current,
      pads: sampler.padsRef.current,
      synthParams: synth.synthParamsRef.current,
    }),
    applySnapshot: (snapshot) => {
      sequencer.applyPatterns(snapshot.patterns)
      sampler.applyPads(snapshot.pads)
      synth.applySynthParamsState(snapshot.synthParams)
    },
    showToast,
  })
  commitSnapshotRef.current = history.commitSnapshot

  const persistence = useProjectPersistence({
    initialSaved: initialSaved.current,
    kitLoaded: sampler.kitLoaded,
    setKitLoaded: sampler.setKitLoaded,
    pads: sampler.pads,
    padsRef: sampler.padsRef,
    applyPads: sampler.applyPads,
    onHydrated: (hydratedPads) => history.syncBaseline({ pads: hydratedPads }),
    bpm: sequencer.bpm,
    swing: sequencer.swing,
    activePatternIndex: sequencer.activePatternIndex,
    songModeEnabled: sequencer.songModeEnabled,
    songChain: sequencer.songChain,
    patterns: sequencer.patterns,
    synthParams: synth.synthParams,
    strudelCode: synth.strudelCode,
    strudelCodeB: synth.strudelCodeB,
    strudelEnabledB: synth.strudelEnabledB,
    mixer: mixerPerform.mixer,
    showToast,
  })

  const midi = useMidiMapping({
    mode,
    activeBank: sampler.activeBank,
    padsRef: sampler.padsRef,
    onPadDown: sampler.handlePadDown,
    onSynthNoteOn: synth.handleSynthNoteOn,
    onSynthNoteOff: synth.handleSynthNoteOff,
    onUpdateSynthParams: synth.updateSynthParams,
    onChangeMorphAmount: synth.setMorphAmount,
    setFxState: mixerPerform.setFxState,
    showToast,
  })

  useKeyboardShortcuts({
    mode,
    activeBank: sampler.activeBank,
    padsRef: sampler.padsRef,
    synthParamsRef: synth.synthParamsRef,
    onSelectPad: sampler.setSelectedPadId,
    onTogglePlay: sequencer.togglePlay,
    onPadDown: sampler.handlePadDown,
    onPadUp: sampler.handlePadUp,
    onSynthNoteOn: synth.handleSynthNoteOn,
    onSynthNoteOff: synth.handleSynthNoteOff,
    onUpdateSynthParams: synth.updateSynthParams,
    onUndo: history.undo,
    onRedo: history.redo,
  })

  const activePattern = sequencer.patterns[sequencer.activePatternIndex]

  return (
    <div className="hardware-chassis min-h-screen w-full text-[#F5F0E8]">
      <div className="mx-auto flex max-w-[1440px] flex-col gap-3.5 px-3 py-3 sm:px-5 sm:py-4">
        <ConsoleHeader
          mode={mode}
          onChangeMode={setMode}
          audioStarted={audioStarted}
          activeFxCount={mixerPerform.activeFxCount}
          kitLoaded={sampler.kitLoaded}
          isPlaying={sequencer.isPlaying}
          onTogglePlay={sequencer.togglePlay}
          bpm={sequencer.bpm}
          onChangeBpm={sequencer.setBpm}
          onTapTempo={sequencer.handleTapTempo}
          canUndo={history.canUndo}
          canRedo={history.canRedo}
          undoLabel={history.undoLabel}
          redoLabel={history.redoLabel}
          onUndo={history.undo}
          onRedo={history.redo}
          metronome={sequencer.metronome}
          onToggleMetronome={() => sequencer.setMetronome((m) => !m)}
          midiActive={
            midi.midiDevices.length > 0 || Object.keys(midi.midiMappings).length > 0
          }
          onOpenMidiModal={() => midi.setMidiModalOpen(true)}
          onExportProject={persistence.handleExportKolaProject}
          onImportProjectFile={(file) => void persistence.handleImportKolaProject(file)}
          projectImportRef={persistence.projectImportRef}
          onResetProject={persistence.handleResetProject}
          masterVol={mixerPerform.masterVol}
          onChangeMasterVol={mixerPerform.setMasterVol}
        />

        {/* ACTIVE WORKSTATION VIEW */}
        <main className="flex-1">
          {mode === 'sample' && (
            <SamplerView
              activeBank={sampler.activeBank}
              onChangeBank={sampler.setActiveBank}
              pads={sampler.pads}
              selectedPadId={sampler.selectedPadId}
              onSelectPad={sampler.setSelectedPadId}
              playheads={sampler.playheads}
              triggeredPadIds={sampler.triggeredPadIds}
              recordingState={sampler.recordingState}
              onPadDown={sampler.handlePadDown}
              onPadUp={sampler.handlePadUp}
              onSendPadToSynth={synth.handleSendPadToSynth}
              onUpdatePad={sampler.handleUpdatePad}
              onAutoChop={sampler.handleAutoChop}
              onCropTrim={sampler.handleCropTrim}
              onNormalize={sampler.handleNormalize}
              onExportWav={sampler.handleExportWav}
              onClearPad={sampler.handleClearPad}
              onToggleMicRecord={sampler.handleToggleMicRecord}
              onToggleResample={sampler.handleToggleResample}
              onImportAudioFile={sampler.handleImportAudioFile}
              onStopAll={sampler.handleStopAllAudio}
              onLoadKit={sampler.handleLoadKit}
            />
          )}

          {mode === 'synth' && (
            <SynthView
              params={synth.synthParams}
              onChangeParams={synth.updateSynthParams}
              onSelectPreset={synth.selectSynthPreset}
              userPresets={synth.userPresets}
              onSaveUserPreset={synth.handleSaveUserPreset}
              onDeleteUserPreset={synth.handleDeleteUserPreset}
              favorites={synth.favorites}
              onToggleFavorite={synth.handleToggleFavorite}
              auditioningName={synth.auditioningName}
              onAuditionPatch={synth.handleAuditionPatch}
              onStopAudition={synth.handleStopAudition}
              onShareCurrentPatch={synth.handleShareCurrentPatch}
              onExportBank={synth.handleExportBank}
              onImportBankFile={synth.handleImportBankFile}
              activeNotes={synth.activeNotes}
              onNoteOn={synth.handleSynthNoteOn}
              onNoteOff={synth.handleSynthNoteOff}
              onReleaseAllNotes={synth.handleReleaseAllNotes}
              onPitchBend={(semi) => audioEngine.setPitchBend(semi)}
              onModWheel={(amt) => audioEngine.setModWheel(amt)}
              pads={sampler.pads}
              captureTargetPadId={synth.captureTargetPadId}
              onChangeCaptureTargetPad={synth.setCaptureTargetPadId}
              isRecordingSynthToPad={sampler.recordingState.mode === 'synth'}
              onToggleSynthRecordToPad={synth.handleToggleSynthRecordToPad}
              onQuickBounceChordToPad={synth.handleQuickBounceChordToPad}
              onBounceChordBankToPads={synth.handleBounceChordBankToPads}
              strudelCode={synth.strudelCode}
              onChangeStrudelCode={synth.handleChangeStrudelCode}
              strudelCodeB={synth.strudelCodeB}
              onChangeStrudelCodeB={synth.handleChangeStrudelCodeB}
              strudelEnabledA={synth.strudelEnabledA}
              onToggleStrudelLaneA={synth.handleToggleStrudelLaneA}
              strudelEnabledB={synth.strudelEnabledB}
              onToggleStrudelLaneB={synth.handleToggleStrudelLaneB}
              isStrudelRunning={synth.isStrudelRunning}
              strudelStep={synth.strudelStep}
              onToggleStrudelRun={synth.handleToggleStrudelRun}
              onBounceStrudelToPad={synth.handleBounceStrudelToPad}
              onExportStrudelToSeq={synth.handleExportStrudelToSeq}
              morphAmount={synth.morphAmount}
              onChangeMorphAmount={synth.setMorphAmount}
            />
          )}

          {mode === 'sequence' && (
            <SequencerView
              patterns={sequencer.patterns}
              activePatternIndex={sequencer.activePatternIndex}
              onSelectPattern={sequencer.setActivePatternIndex}
              currentStep={sequencer.currentStep}
              isPlaying={sequencer.isPlaying}
              isOverdubRec={sequencer.isOverdubRec}
              onToggleOverdubRec={() => sequencer.setIsOverdubRec((v) => !v)}
              swing={sequencer.swing}
              onChangeSwing={sequencer.setSwing}
              activeBank={sampler.activeBank}
              onChangeBank={sampler.setActiveBank}
              pads={sampler.pads}
              onTogglePadStep={sequencer.handleTogglePadStep}
              onClearPadTrack={sequencer.handleClearPadTrack}
              onToggleSynthNote={sequencer.handleToggleSynthNote}
              onClearSynthTrack={sequencer.handleClearSynthTrack}
              onSetPatternLength={sequencer.handleSetPatternLength}
              onDoublePattern={sequencer.handleDoublePattern}
              onClearPattern={sequencer.handleClearPattern}
              onLoadDemoBeat={sequencer.handleLoadDemoBeat}
              onAuditionPad={(pad) => sampler.handlePadDown(pad)}
              onAuditionSynthNote={sequencer.handleAuditionSynthNote}
              songModeEnabled={sequencer.songModeEnabled}
              onToggleSongMode={() => sequencer.setSongModeEnabled((v) => !v)}
              songChain={sequencer.songChain}
              songChainIndex={sequencer.songChainIndex}
              onAddToSongChain={(patIdx) =>
                sequencer.setSongChain((prev) => [...prev, patIdx].slice(0, 16))
              }
              onRemoveFromSongChain={(pos) =>
                sequencer.setSongChain((prev) => prev.filter((_, idx) => idx !== pos))
              }
              onClearSongChain={() => sequencer.setSongChain([])}
              isExportingWav={sequencer.isExportingWav}
              exportStatus={sequencer.exportStatus}
              onExportMasterWav={sequencer.handleExportMasterWav}
              onExportStemsZip={sequencer.handleExportStemsZip}
            />
          )}

          {mode === 'mix' && (
            <MixerView
              mixer={mixerPerform.mixer}
              onUpdateChannel={mixerPerform.updateMixerChannel}
              onResetMixer={mixerPerform.resetMixer}
              masterVol={mixerPerform.masterVol}
              onChangeMasterVol={mixerPerform.setMasterVol}
              activeBank={sampler.activeBank}
              onChangeBank={sampler.setActiveBank}
              pads={sampler.pads}
              onUpdatePad={sampler.handleUpdatePad}
              onAuditionPad={(pad) => sampler.handlePadDown(pad)}
              activePatternIndex={sequencer.activePatternIndex}
              songChainLength={sequencer.songChain.length}
              isExportingWav={sequencer.isExportingWav}
              exportStatus={sequencer.exportStatus}
              onExportMasterWav={sequencer.handleExportMasterWav}
              onExportStemsZip={sequencer.handleExportStemsZip}
            />
          )}

          {mode === 'perform' && (
            <PerformView
              fxState={mixerPerform.fxState}
              onUpdateFx={mixerPerform.updatePerformFx}
              onToggleHold={mixerPerform.togglePerformHold}
              onToggleHoldAll={mixerPerform.togglePerformHoldAll}
              onResetAllFx={mixerPerform.resetAllPerformFx}
              pads={sampler.pads}
              resampleTargetPadId={mixerPerform.resampleTargetPadId}
              onChangeResampleTargetPad={mixerPerform.setResampleTargetPadId}
              isResampling={sampler.recordingState.mode === 'resample'}
              onToggleResample={() =>
                sampler.handleToggleResample(mixerPerform.resampleTargetPadId)
              }
            />
          )}
        </main>

        {/* Subtle Hardware Status Footer */}
        <footer className="flex flex-wrap items-center justify-between gap-2 px-1 pb-2 text-[11px] text-[#69625A]">
          <div className="flex items-center gap-2">
            <Sparkles className="h-3.5 w-3.5 text-[#FFB020]" />
            <span>
              Powered by <span className="text-[#9C9489]">Tone.js</span> &amp; Web Audio API •
              Inspired by <span className="text-[#9C9489]">Koala Sampler</span>
            </span>
          </div>
          <div className="font-mono-tech flex items-center gap-3 text-[10px]">
            <span>PATTERN P{sequencer.activePatternIndex + 1}</span>
            <span>
              STEP {String(sequencer.currentStep + 1).padStart(2, '0')}/
              {activePattern?.length ?? 16}
            </span>
            <span>PRESET: {synth.synthParams.presetName.toUpperCase()}</span>
          </div>
        </footer>
      </div>

      {/* Hardware MIDI Learn Modal */}
      <MidiLearnModal
        isOpen={midi.midiModalOpen}
        onClose={() => midi.setMidiModalOpen(false)}
        midiDevices={midi.midiDevices}
        midiMappings={midi.midiMappings}
        learningTarget={midi.learningTarget}
        lastCcEvent={midi.lastCcEvent}
        onStartLearn={midi.setLearningTarget}
        onClearMapping={midi.clearMidiMapping}
        onClearAllMappings={midi.clearAllMidiMappings}
      />

      {/* Floating Hardware Status Toast */}
      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed right-4 bottom-4 z-50 flex items-center gap-2 rounded-xl border border-[#FFB020]/40 bg-[#1B1918]/95 px-4 py-2.5 text-xs font-bold text-[#F5F0E8] shadow-2xl backdrop-blur"
        >
          <span className="h-2 w-2 rounded-full bg-[#2CEAA3]" />
          <span>{toast}</span>
        </div>
      )}
    </div>
  )
}

export default App
