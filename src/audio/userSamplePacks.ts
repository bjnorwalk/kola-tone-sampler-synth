import { PAD_COLORS, type BankId, type PadPlayMode } from '../types/audio'
import type { GeneratedSample } from './starterKits'

export type PackId = 'ep40' | 'aeoner' | 'snapspack' | 'dub'

export interface SamplePackItem {
  padIndex: number
  name: string
  url: string
  color: string
  chokeGroup?: number
  playMode?: PadPlayMode
  bpmSync?: boolean
  originalBpm?: number
}

export const PACK_LABELS: Record<PackId, string> = {
  ep40: 'EP-40 RIDDIM',
  aeoner: 'AEONER OP-1',
  snapspack: 'SNAPSPACK',
  dub: 'DUB FX & KEYS',
}

export const USER_SAMPLE_PACKS: Record<PackId, SamplePackItem[]> = {
  ep40: [
    { padIndex: 0, name: 'MPC KICK', url: '/samples/ep40/mpc_kick.wav', color: PAD_COLORS[0] },
    { padIndex: 1, name: 'EP-40 KICK', url: '/samples/ep40/ep40_kick.wav', color: PAD_COLORS[1] },
    { padIndex: 2, name: 'MPC SNARE', url: '/samples/ep40/mpc_snare.wav', color: PAD_COLORS[2] },
    { padIndex: 3, name: 'MPC CLAP', url: '/samples/ep40/mpc_clap.wav', color: PAD_COLORS[3] },
    { padIndex: 4, name: 'ROOT HH', url: '/samples/ep40/root_hh.wav', color: PAD_COLORS[4], chokeGroup: 1 },
    { padIndex: 5, name: 'EP-40 OH', url: '/samples/ep40/ep40_oh.wav', color: PAD_COLORS[5], chokeGroup: 1 },
    { padIndex: 6, name: 'TIK RIM', url: '/samples/ep40/tik_rim.wav', color: PAD_COLORS[6] },
    { padIndex: 7, name: 'SHAKE', url: '/samples/ep40/shake.wav', color: PAD_COLORS[7] },
    { padIndex: 8, name: 'DRSKL BASS', url: '/samples/ep40/drskl_bass.wav', color: PAD_COLORS[8], chokeGroup: 2 },
    { padIndex: 9, name: 'PIANO Cm', url: '/samples/ep40/piano_cm.wav', color: PAD_COLORS[9], chokeGroup: 3 },
    { padIndex: 10, name: 'PIANO Fmaj', url: '/samples/ep40/piano_fmaj.wav', color: PAD_COLORS[10], chokeGroup: 3 },
    { padIndex: 11, name: 'TEKDUB Cm', url: '/samples/ep40/tekdub_cm.wav', color: PAD_COLORS[11], chokeGroup: 3 },
    { padIndex: 12, name: 'HORN SKANK', url: '/samples/ep40/horn_skank.wav', color: PAD_COLORS[12], chokeGroup: 3 },
    { padIndex: 13, name: 'DUB SYREN', url: '/samples/ep40/dub_syren.wav', color: PAD_COLORS[13] },
    { padIndex: 14, name: 'REWIND VOX', url: '/samples/ep40/rewind.wav', color: PAD_COLORS[14] },
    {
      padIndex: 15,
      name: 'MPC BREAK',
      url: '/samples/ep40/mpc_break_82.wav',
      color: PAD_COLORS[15],
      playMode: 'loop',
      bpmSync: true,
      originalBpm: 82,
    },
  ],

  aeoner: [
    // Row 1: Keys & Morphing Bass
    { padIndex: 0, name: 'LOFI PIANO', url: '/samples/aeoner/lofi_piano.wav', color: '#FFB020', chokeGroup: 3 },
    { padIndex: 1, name: 'ELEC PIANO', url: '/samples/aeoner/electric_piano.wav', color: '#FFB020', chokeGroup: 3 },
    { padIndex: 2, name: 'CRYSTAL PNO', url: '/samples/aeoner/crystal_piano.wav', color: '#F5D033', chokeGroup: 3 },
    { padIndex: 3, name: 'MORPH BASS', url: '/samples/aeoner/morphing_bass.wav', color: '#FF4D2E', chokeGroup: 2 },
    // Row 2: Synth Leads
    { padIndex: 4, name: 'RIDDIM SYN', url: '/samples/aeoner/riddim.wav', color: '#2CEAA3', chokeGroup: 3 },
    { padIndex: 5, name: 'KOENJI', url: '/samples/aeoner/koenji.wav', color: '#2CEAA3', chokeGroup: 3 },
    { padIndex: 6, name: 'NETRUNNER', url: '/samples/aeoner/netrunner.wav', color: '#20C4CB', chokeGroup: 3 },
    { padIndex: 7, name: 'SNOWCRASH', url: '/samples/aeoner/snowcrash.wav', color: '#20C4CB', chokeGroup: 3 },
    // Row 3: Shimmer & Plucks
    { padIndex: 8, name: 'KITSUNE', url: '/samples/aeoner/kitsune.wav', color: '#3B82F6', chokeGroup: 3 },
    { padIndex: 9, name: 'SHIMMER', url: '/samples/aeoner/shimmering_mist.wav', color: '#3B82F6', chokeGroup: 3 },
    { padIndex: 10, name: 'GION', url: '/samples/aeoner/gion.wav', color: '#A855F7', chokeGroup: 3 },
    { padIndex: 11, name: 'TACHYON', url: '/samples/aeoner/tachyon_beams.wav', color: '#EC4899', chokeGroup: 3 },
    // Row 4: Atmospheric Pads & Drones
    { padIndex: 12, name: 'CELESTIAL', url: '/samples/aeoner/celestial_arkestra.wav', color: '#A855F7', chokeGroup: 3 },
    { padIndex: 13, name: 'DARKWATERS', url: '/samples/aeoner/darkwaters.wav', color: '#3B82F6', chokeGroup: 3 },
    { padIndex: 14, name: 'DISTANT', url: '/samples/aeoner/distant_lights.wav', color: '#20C4CB', chokeGroup: 3 },
    { padIndex: 15, name: 'SUNN DRONE', url: '/samples/aeoner/sunn.wav', color: '#FF7A2E', chokeGroup: 3 },
  ],

  snapspack: [
    // Row 1: Organic Wood Percussion
    { padIndex: 0, name: 'TREE KICK', url: '/samples/snapspack/treekick.wav', color: '#FF4D2E' },
    { padIndex: 1, name: 'KUBB KICK', url: '/samples/snapspack/kubbkick.wav', color: '#FF4D2E' },
    { padIndex: 2, name: 'KUBB HIT 1', url: '/samples/snapspack/kubb_1.wav', color: '#FF7A2E' },
    { padIndex: 3, name: 'KUBB HIT 2', url: '/samples/snapspack/kubb_2.wav', color: '#FF7A2E' },
    // Row 2: Shaker, Fiddle & Accordion
    { padIndex: 4, name: 'BLADSHAKER', url: '/samples/snapspack/bladshaker.wav', color: '#FFB020' },
    { padIndex: 5, name: 'FIOL F3', url: '/samples/snapspack/skogsfiol_f3.wav', color: '#2CEAA3', chokeGroup: 3 },
    { padIndex: 6, name: 'FIOL C4', url: '/samples/snapspack/skogsfiol_c4.wav', color: '#2CEAA3', chokeGroup: 3 },
    { padIndex: 7, name: 'DRAGSPEL A', url: '/samples/snapspack/dragspel_a2.wav', color: '#20C4CB', chokeGroup: 3 },
    // Row 3: Accordion & Acoustic Phrases
    { padIndex: 8, name: 'DRAGSPEL G', url: '/samples/snapspack/dragspel_g3.wav', color: '#20C4CB', chokeGroup: 3 },
    { padIndex: 9, name: 'SNAPSDAGS', url: '/samples/snapspack/snapsdags.wav', color: '#3B82F6' },
    { padIndex: 10, name: 'DYK I VIK', url: '/samples/snapspack/dyk_i_vik.wav', color: '#A855F7' },
    {
      padIndex: 11,
      name: 'MIDSOMMAR',
      url: '/samples/snapspack/typisk_midsommar.wav',
      color: '#EC4899',
      playMode: 'loop',
      bpmSync: true,
      originalBpm: 92,
    },
    // Row 4: Acoustic Loops & Field Foley
    {
      padIndex: 12,
      name: 'FIOL LOOP',
      url: '/samples/snapspack/skogsfiol_1.wav',
      color: '#2CEAA3',
      playMode: 'loop',
      bpmSync: true,
      originalBpm: 92,
    },
    {
      padIndex: 13,
      name: 'VALS LOOP',
      url: '/samples/snapspack/dragspelsvals.wav',
      color: '#20C4CB',
      playMode: 'loop',
      bpmSync: true,
      originalBpm: 92,
    },
    {
      padIndex: 14,
      name: 'SOMMARNATT',
      url: '/samples/snapspack/sommarnatt.wav',
      color: '#3B82F6',
      playMode: 'loop',
      bpmSync: true,
      originalBpm: 92,
    },
    { padIndex: 15, name: 'BUZZ BI', url: '/samples/snapspack/bi.wav', color: '#FFB020' },
  ],

  dub: [
    // Row 1: Dub Percussion & Bass
    { padIndex: 0, name: 'BONGO', url: '/samples/dub/bongo.wav', color: '#FF7A2E' },
    { padIndex: 1, name: 'TIMBALE', url: '/samples/dub/timbale.wav', color: '#FF7A2E' },
    { padIndex: 2, name: 'COWBELL', url: '/samples/dub/cowbell.wav', color: '#FFB020' },
    { padIndex: 3, name: 'GROWL BASS', url: '/samples/dub/growl_bass.wav', color: '#FF4D2E', chokeGroup: 2 },
    // Row 2: Melodic Dub Instruments
    { padIndex: 4, name: 'MELODICA', url: '/samples/dub/melodica.wav', color: '#2CEAA3', chokeGroup: 3 },
    { padIndex: 5, name: 'HAMMOND', url: '/samples/dub/hammond.wav', color: '#2CEAA3', chokeGroup: 3 },
    { padIndex: 6, name: 'CLAVINET', url: '/samples/dub/clavinet.wav', color: '#20C4CB', chokeGroup: 3 },
    { padIndex: 7, name: 'HORN LEAD', url: '/samples/dub/horn_lead.wav', color: '#20C4CB', chokeGroup: 3 },
    // Row 3: Sound System FX & Chop Break (Row 4 D12-D15 stays open for live capture!)
    { padIndex: 8, name: 'FOGHORN', url: '/samples/dub/foghorn.wav', color: '#3B82F6' },
    { padIndex: 9, name: 'BACKSPIN', url: '/samples/dub/backspin.wav', color: '#A855F7' },
    { padIndex: 10, name: 'CHAMPION', url: '/samples/dub/champion.wav', color: '#EC4899' },
    {
      padIndex: 11,
      name: 'RIGO BREAK',
      url: '/samples/dub/rigo_break_94.wav',
      color: '#FF4D2E',
      playMode: 'loop',
      bpmSync: true,
      originalBpm: 94,
    },
  ],
}

export const BANK_DEFAULT_PACK: Record<BankId, PackId> = {
  A: 'ep40',
  B: 'aeoner',
  C: 'snapspack',
  D: 'dub',
}

/**
 * Fetches and decodes a pack of WAV samples from public/samples using an OfflineAudioContext
 * so decoding works cleanly on page load before the first user gesture.
 */
export async function loadSamplePack(packId: PackId): Promise<GeneratedSample[]> {
  const items = USER_SAMPLE_PACKS[packId]
  const decoderCtx = new OfflineAudioContext(2, 1, 44100)

  const settled = await Promise.allSettled(
    items.map(async (item): Promise<GeneratedSample> => {
      const res = await fetch(item.url)
      if (!res.ok) throw new Error(`HTTP ${res.status} for ${item.url}`)
      const arrayBuffer = await res.arrayBuffer()
      const audioBuffer = await decoderCtx.decodeAudioData(arrayBuffer)
      return {
        padIndex: item.padIndex,
        name: item.name,
        color: item.color,
        chokeGroup: item.chokeGroup,
        playMode: item.playMode,
        bpmSync: item.bpmSync,
        originalBpm: item.originalBpm,
        buffer: audioBuffer,
      }
    })
  )

  return settled
    .filter((r): r is PromiseFulfilledResult<GeneratedSample> => r.status === 'fulfilled')
    .map((r) => r.value)
}
