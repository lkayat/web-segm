import type { ClassDefinition } from '../types';

export interface WLPreset {
  center: number;
  width: number;
}

export type HangingProtocolMatch =
  | 't2w-axial'
  | 'mrf-t2-axial'
  | 'adc'
  | 'dwi'
  | 't2w-sagittal'
  | 't2w-coronal'
  | 'any';

export interface HangingProtocolPane {
  pos: number;
  match: HangingProtocolMatch;
  label?: string;
}

export interface HangingProtocol {
  id: string;
  name: string;
  panes: HangingProtocolPane[];
}

export interface DatasetConfig {
  version: string;
  classes: ClassDefinition[];
  hangingProtocols: HangingProtocol[];
  defaultProtocolId: string;
  wlPresets: Record<string, WLPreset>;
}

export const CONFIG_VERSION = '1.0';

export const DEFAULT_CLASSES: ClassDefinition[] = [
  {
    id: 'prostate',
    name: 'Prostate',
    color: '#ffcc00',
    hotkey: '1',
    visible: true,
    splitByMidline: false,
    isLesion: false,
  },
  {
    id: 'pz',
    name: 'PZ',
    color: '#00b8d4',
    hotkey: '2',
    visible: true,
    splitByMidline: true,
    isLesion: false,
  },
  {
    id: 'tz',
    name: 'TZ',
    color: '#b388ff',
    hotkey: '3',
    visible: true,
    splitByMidline: true,
    isLesion: false,
  },
  {
    id: 'cz',
    name: 'CZ',
    color: '#ff5252',
    hotkey: '4',
    visible: true,
    splitByMidline: false,
    isLesion: false,
  },
  {
    id: 'lesion1',
    name: 'Lesion1',
    color: '#69f0ae',
    hotkey: '5',
    visible: true,
    splitByMidline: false,
    isLesion: true,
  },
];

export const DEFAULT_HANGING_PROTOCOLS: HangingProtocol[] = [
  {
    id: '1pane',
    name: '1-pane',
    panes: [{ pos: 0, match: 't2w-axial', label: 'T2W ax' }],
  },
  {
    id: '2pane',
    name: '2-pane',
    panes: [
      { pos: 0, match: 't2w-axial', label: 'T2W ax' },
      { pos: 1, match: 'mrf-t2-axial', label: 'MRF T2 ax' },
    ],
  },
  {
    id: '3pane',
    name: '3-pane',
    panes: [
      { pos: 0, match: 't2w-axial', label: 'T2W ax' },
      { pos: 1, match: 'mrf-t2-axial', label: 'MRF T2 ax' },
      { pos: 2, match: 'adc', label: 'ADC' },
    ],
  },
];

export const DEFAULT_WL_PRESETS: Record<string, WLPreset> = {
  T2W: { center: 600, width: 1200 },
  'MRF-T2': { center: 800, width: 1600 },
  ADC: { center: 1000, width: 2000 },
  DWI: { center: 400, width: 800 },
};

export const DEFAULT_DATASET_CONFIG: DatasetConfig = {
  version: CONFIG_VERSION,
  classes: DEFAULT_CLASSES,
  hangingProtocols: DEFAULT_HANGING_PROTOCOLS,
  defaultProtocolId: '2pane',
  wlPresets: DEFAULT_WL_PRESETS,
};
