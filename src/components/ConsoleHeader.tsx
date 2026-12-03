import React, { type RefObject } from 'react'
import {
  Play,
  Square,
  Grid2x2,
  AudioWaveform,
  ListMusic,
  SlidersHorizontal,
  Volume2,
  Bell,
  Hand,
  Usb,
  RotateCcw,
  Sliders,
  FolderDown,
  FolderUp,
  Undo2,
  Redo2,
} from 'lucide-react'
import type { AppMode } from '../types/audio'
import { OledVisualizer } from './OledVisualizer'

const NAV_TABS = [
  { id: 'sample', label: 'SAMPLE', icon: Grid2x2, color: '#FF4D2E' },
  { id: 'synth', label: 'SYNTH', icon: AudioWaveform, color: '#FFB020' },
  { id: 'sequence', label: 'SEQUENCE', icon: ListMusic, color: '#2CEAA3' },
  { id: 'mix', label: 'MIX', icon: Sliders, color: '#A855F7' },
  { id: 'perform', label: 'PERFORM', icon: SlidersHorizontal, color: '#3B82F6' },
] as const

interface ConsoleHeaderProps {
  mode: AppMode
  onChangeMode: (mode: AppMode) => void
  audioStarted: boolean
  activeFxCount: number
  kitLoaded: boolean
  isPlaying: boolean
  onTogglePlay: () => void
  bpm: number
  onChangeBpm: (bpm: number) => void
  onTapTempo: () => void
  canUndo: boolean
  canRedo: boolean
  undoLabel: string
  redoLabel: string | null
  onUndo: () => void
  onRedo: () => void
  metronome: boolean
  onToggleMetronome: () => void
  midiActive: boolean
  onOpenMidiModal: () => void
  onExportProject: () => void
  onImportProjectFile: (file: File) => void
  projectImportRef: RefObject<HTMLInputElement | null>
  onResetProject: () => void
  masterVol: number
  onChangeMasterVol: (db: number) => void
}

export const ConsoleHeader: React.FC<ConsoleHeaderProps> = ({
  mode,
  onChangeMode,
  audioStarted,
  activeFxCount,
  kitLoaded,
  isPlaying,
  onTogglePlay,
  bpm,
  onChangeBpm,
  onTapTempo,
  canUndo,
  canRedo,
  undoLabel,
  redoLabel,
  onUndo,
  onRedo,
  metronome,
  onToggleMetronome,
  midiActive,
  onOpenMidiModal,
  onExportProject,
  onImportProjectFile,
  projectImportRef,
  onResetProject,
  masterVol,
  onChangeMasterVol,
}) => {
  return (
    <header className="hardware-panel flex flex-wrap items-center justify-between gap-3 rounded-2xl px-3.5 py-2.5">
      {/* Brand Logo */}
      <div className="flex items-center gap-3">
        <div className="relative flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-[#FF4D2E] to-[#C82A11] shadow-[0_0_20px_rgba(255,77,46,0.35)]">
          <div className="grid grid-cols-2 gap-1">
            <span className="h-2 w-2 rounded-[2px] bg-[#F5F0E8]" />
            <span className="h-2 w-2 rounded-[2px] bg-[#F5F0E8]/60" />
            <span className="h-2 w-2 rounded-[2px] bg-[#F5F0E8]/60" />
            <span className="h-2 w-2 rounded-[2px] bg-[#FFB020]" />
          </div>
        </div>
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-base font-extrabold tracking-tight text-[#F5F0E8]">
              KOLA <span className="text-[#FF4D2E]">//</span> TONE
            </h1>
            <span
              className={`h-2 w-2 rounded-full ${
                audioStarted
                  ? 'bg-[#2CEAA3] shadow-[0_0_8px_#2CEAA3]'
                  : 'bg-[#FFB020]'
              }`}
              title={
                audioStarted
                  ? 'Tone.js Audio Engine Active'
                  : 'Tap any pad or Play to wake audio'
              }
            />
          </div>
          <p className="font-mono-tech text-[10px] tracking-widest text-[#9C9489] uppercase">
            SAMPLER + TONE.JS SYNTH
          </p>
        </div>
      </div>

      {/* 5 Primary Workstation Tabs */}
      <nav
        aria-label="Workstation Views"
        className="flex flex-wrap items-center gap-1 rounded-xl bg-[#11100F] p-1 ring-1 ring-white/5"
      >
        {NAV_TABS.map((tab) => {
          const Icon = tab.icon
          const active = mode === tab.id
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => onChangeMode(tab.id)}
              className={`relative flex items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-extrabold tracking-wider transition ${
                active
                  ? 'text-[#11100F] shadow-md'
                  : 'text-[#9C9489] hover:bg-white/5 hover:text-[#F5F0E8]'
              }`}
              style={active ? { backgroundColor: tab.color } : undefined}
            >
              <Icon className="h-3.5 w-3.5" />
              <span>{tab.label}</span>
              {tab.id === 'perform' && activeFxCount > 0 && (
                <span className="font-mono-tech ml-0.5 rounded-full bg-black/30 px-1.5 text-[9px] text-white">
                  {activeFxCount}
                </span>
              )}
            </button>
          )
        })}
      </nav>

      {/* Global Transport, BPM, Undo/Redo, Metronome, MIDI, Project I/O & Master Vol */}
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={onTogglePlay}
          disabled={!kitLoaded}
          className={`flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-extrabold tracking-wider shadow transition active:scale-95 ${
            isPlaying
              ? 'bg-[#FF4D2E] text-white shadow-[0_0_16px_rgba(255,77,46,0.5)]'
              : 'bg-[#2CEAA3] text-[#11100F] hover:bg-[#49f3b4]'
          }`}
          title="Play / Stop Sequencer (Spacebar)"
        >
          {isPlaying ? (
            <>
              <Square className="h-3.5 w-3.5 fill-current" /> STOP
            </>
          ) : (
            <>
              <Play className="h-3.5 w-3.5 fill-current" /> PLAY BEAT
            </>
          )}
        </button>

        {/* BPM Readout & Tap */}
        <div className="oled-screen flex items-center gap-1.5 rounded-xl px-2.5 py-1">
          <div className="flex flex-col leading-none">
            <span className="font-mono-tech text-[8px] text-[#69625A]">BPM</span>
            <input
              type="number"
              aria-label="Tempo BPM"
              min={40}
              max={220}
              value={bpm}
              onChange={(e) =>
                onChangeBpm(Math.max(40, Math.min(220, Number(e.target.value) || 92)))
              }
              className="font-mono-tech w-11 bg-transparent text-sm font-bold text-[#FFB020] outline-none"
            />
          </div>
          <button
            type="button"
            onClick={onTapTempo}
            className="font-mono-tech flex items-center gap-0.5 rounded bg-[#23201E] px-1.5 py-1 text-[9px] font-bold text-[#F5F0E8] hover:bg-[#342F2C]"
            title="Tap repeatedly to set tempo"
          >
            <Hand className="h-2.5 w-2.5 text-[#FFB020]" /> TAP
          </button>
        </div>

        {/* Bounded Undo / Redo Buttons */}
        <div className="flex items-center gap-1 rounded-xl bg-[#141312] p-0.5 ring-1 ring-white/5">
          <button
            type="button"
            onClick={onUndo}
            disabled={!canUndo}
            aria-label="Undo"
            className="rounded-lg p-1.5 text-[#F5F0E8] transition hover:bg-white/10 hover:text-[#2CEAA3] disabled:cursor-not-allowed disabled:opacity-35"
            title={canUndo ? `Undo: ${undoLabel} (Ctrl+Z)` : 'Nothing to undo (Ctrl+Z)'}
          >
            <Undo2 className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={onRedo}
            disabled={!canRedo}
            aria-label="Redo"
            className="rounded-lg p-1.5 text-[#F5F0E8] transition hover:bg-white/10 hover:text-[#FFB020] disabled:cursor-not-allowed disabled:opacity-35"
            title={
              canRedo && redoLabel
                ? `Redo: ${redoLabel} (Ctrl+Shift+Z)`
                : 'Nothing to redo (Ctrl+Shift+Z)'
            }
          >
            <Redo2 className="h-3.5 w-3.5" />
          </button>
        </div>

        <button
          type="button"
          onClick={onToggleMetronome}
          aria-label="Toggle Metronome"
          className={`rounded-xl p-2 transition ${
            metronome
              ? 'bg-[#FFB020] text-[#11100F]'
              : 'bg-[#252220] text-[#9C9489] hover:text-white'
          }`}
          title="Toggle Metronome Click"
        >
          <Bell className="h-4 w-4" />
        </button>

        <button
          type="button"
          onClick={onOpenMidiModal}
          className={`font-mono-tech flex items-center gap-1 rounded-xl px-2.5 py-2 text-[10px] font-extrabold transition ${
            midiActive
              ? 'bg-[#2CEAA3]/15 text-[#2CEAA3] ring-1 ring-[#2CEAA3]/30'
              : 'bg-[#252220] text-[#9C9489] hover:text-white'
          }`}
          title="Open Hardware MIDI Learn"
        >
          <Usb className="h-3.5 w-3.5" />
          <span className="hidden sm:inline">MIDI</span>
        </button>

        <button
          type="button"
          onClick={onExportProject}
          aria-label="Export Project Bundle"
          className="rounded-xl bg-[#252220] p-2 text-[#9C9489] transition hover:text-[#2CEAA3]"
          title="Export complete .kola.json project bundle"
        >
          <FolderDown className="h-3.5 w-3.5" />
        </button>

        <button
          type="button"
          onClick={() => projectImportRef.current?.click()}
          aria-label="Import Project Bundle"
          className="rounded-xl bg-[#252220] p-2 text-[#9C9489] transition hover:text-[#FFB020]"
          title="Import .kola.json project bundle"
        >
          <FolderUp className="h-3.5 w-3.5" />
        </button>
        <input
          ref={projectImportRef}
          type="file"
          accept=".json,.kola.json,application/json"
          onChange={(e) => {
            const file = e.target.files?.[0]
            if (file) onImportProjectFile(file)
            e.target.value = ''
          }}
          className="hidden"
        />

        <button
          type="button"
          onClick={onResetProject}
          aria-label="Reset Project"
          className="rounded-xl bg-[#252220] p-2 text-[#9C9489] transition hover:bg-red-500/20 hover:text-red-300"
          title="Reset saved session to factory defaults"
        >
          <RotateCcw className="h-3.5 w-3.5" />
        </button>

        {/* Mini OLED live scope */}
        <div className="hidden w-28 sm:block">
          <OledVisualizer height={36} accent="#2CEAA3" compact />
        </div>

        {/* Master Volume */}
        <div className="hidden items-center gap-1.5 rounded-xl bg-[#141312] px-2.5 py-1.5 xl:flex">
          <Volume2 className="h-3.5 w-3.5 text-[#9C9489]" />
          <input
            type="range"
            aria-label="Master Volume"
            min={-24}
            max={4}
            step={0.5}
            value={masterVol}
            onChange={(e) => onChangeMasterVol(parseFloat(e.target.value))}
            className="tactile-range w-16"
            title={`Master Volume: ${masterVol} dB`}
          />
        </div>
      </div>
    </header>
  )
}
