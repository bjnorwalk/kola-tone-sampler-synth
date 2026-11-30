import React from 'react'
import { X, Radio, Trash2, Usb } from 'lucide-react'

export type MidiTargetId =
  | 'cutoff'
  | 'resonance'
  | 'morph'
  | 'drive'
  | 'fx_stutter'
  | 'fx_crush'
  | 'fx_lpf'
  | 'fx_hpf'
  | 'fx_delay'
  | 'fx_reverb'
  | 'fx_vibrato'
  | 'fx_drive'

export const MIDI_TARGETS: { id: MidiTargetId; label: string; group: 'SYNTH' | 'PERFORM FX' }[] = [
  { id: 'cutoff', label: 'Filter Cutoff', group: 'SYNTH' },
  { id: 'resonance', label: 'Filter Resonance', group: 'SYNTH' },
  { id: 'morph', label: 'Patch Morph A ⇄ B', group: 'SYNTH' },
  { id: 'drive', label: 'Synth Drive', group: 'SYNTH' },
  { id: 'fx_stutter', label: 'FX: Stutter', group: 'PERFORM FX' },
  { id: 'fx_crush', label: 'FX: Crush', group: 'PERFORM FX' },
  { id: 'fx_lpf', label: 'FX: LPF Sweep', group: 'PERFORM FX' },
  { id: 'fx_hpf', label: 'FX: HPF Sweep', group: 'PERFORM FX' },
  { id: 'fx_delay', label: 'FX: Dub Echo', group: 'PERFORM FX' },
  { id: 'fx_reverb', label: 'FX: Wash Reverb', group: 'PERFORM FX' },
  { id: 'fx_vibrato', label: 'FX: Warble', group: 'PERFORM FX' },
  { id: 'fx_drive', label: 'FX: Dirty Drive', group: 'PERFORM FX' },
]

interface MidiLearnModalProps {
  isOpen: boolean
  onClose: () => void
  midiDevices: string[]
  midiMappings: Partial<Record<MidiTargetId, number>>
  learningTarget: MidiTargetId | null
  lastCcEvent: { cc: number; value: number } | null
  onStartLearn: (target: MidiTargetId | null) => void
  onClearMapping: (target: MidiTargetId) => void
  onClearAllMappings: () => void
}

export const MidiLearnModal: React.FC<MidiLearnModalProps> = ({
  isOpen,
  onClose,
  midiDevices,
  midiMappings,
  learningTarget,
  lastCcEvent,
  onStartLearn,
  onClearMapping,
  onClearAllMappings,
}) => {
  if (!isOpen) return null

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
      onClick={() => {
        onStartLearn(null)
        onClose()
      }}
    >
      <div
        className="hardware-panel flex max-h-[85vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-white/15"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-white/10 bg-[#161413] px-4 py-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#2CEAA3]/15 text-[#2CEAA3]">
              <Usb className="h-4 w-4" />
            </div>
            <div>
              <h2 className="text-sm font-extrabold tracking-wide text-[#F5F0E8] uppercase">
                HARDWARE MIDI LEARN
              </h2>
              <p className="font-mono-tech text-[10px] text-[#9C9489]">
                {midiDevices.length > 0
                  ? `CONNECTED: ${midiDevices.join(', ')}`
                  : 'NO USB MIDI CONTROLLER DETECTED (PLUG IN & ALLOW MIDI)'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {lastCcEvent && (
              <span className="font-mono-tech rounded-lg bg-[#2CEAA3]/15 px-2 py-1 text-[10px] font-bold text-[#2CEAA3]">
                CC#{lastCcEvent.cc} = {lastCcEvent.value}
              </span>
            )}
            <button
              type="button"
              onClick={onClearAllMappings}
              className="rounded-lg bg-[#2B2825] px-2.5 py-1 text-[10px] font-bold text-[#9C9489] hover:text-red-400"
            >
              CLEAR ALL
            </button>
            <button
              type="button"
              onClick={() => {
                onStartLearn(null)
                onClose()
              }}
              className="rounded-lg bg-[#2B2825] p-1.5 text-[#9C9489] hover:text-white"
              aria-label="Close MIDI Learn"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        <div className="overflow-y-auto p-4">
          <p className="mb-3 text-xs text-[#9C9489]">
            Click <span className="font-bold text-[#FFB020]">LEARN</span> next to any parameter, then move a knob or fader on your hardware MIDI controller to bind its CC channel. Notes 36–51 automatically trigger Sampler pads, and all notes play the Synth in SYNTH mode.
          </p>

          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {MIDI_TARGETS.map((t) => {
              const boundCc = midiMappings[t.id]
              const isLearning = learningTarget === t.id
              return (
                <div
                  key={t.id}
                  className={`flex items-center justify-between rounded-xl border px-3 py-2 transition ${
                    isLearning
                      ? 'rec-pulse border-[#FF4D2E] bg-[#FF4D2E]/15'
                      : 'border-white/8 bg-[#151312]'
                  }`}
                >
                  <div>
                    <div className="font-mono-tech text-[9px] font-bold text-[#69625A]">
                      {t.group}
                    </div>
                    <div className="text-xs font-bold text-[#F5F0E8]">{t.label}</div>
                  </div>

                  <div className="flex items-center gap-1.5">
                    {boundCc !== undefined && (
                      <span className="font-mono-tech rounded bg-[#2CEAA3]/15 px-2 py-0.5 text-[10px] font-bold text-[#2CEAA3]">
                        CC {boundCc}
                      </span>
                    )}
                    <button
                      type="button"
                      onClick={() => onStartLearn(isLearning ? null : t.id)}
                      className={`flex items-center gap-1 rounded-lg px-2 py-1 text-[10px] font-extrabold transition ${
                        isLearning
                          ? 'bg-[#FF4D2E] text-white'
                          : 'bg-[#2B2825] text-[#FFB020] hover:bg-[#3A3531]'
                      }`}
                    >
                      <Radio className="h-3 w-3" />
                      {isLearning ? 'MOVE KNOB...' : 'LEARN'}
                    </button>
                    {boundCc !== undefined && (
                      <button
                        type="button"
                        onClick={() => onClearMapping(t.id)}
                        className="rounded p-1 text-[#69625A] hover:text-red-400"
                        title="Unbind CC"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              )
            })}
          </div>
        </div>
      </div>
    </div>
  )
}
