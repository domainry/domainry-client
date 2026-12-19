import type { DiffViewMode } from './types';

export interface DiffPreferences {
  viewMode: DiffViewMode;
  fontSize: number;
  showLineNumbers: boolean;
  showMinimap: boolean;
  wordWrap: boolean;
  renderWhitespace: 'none' | 'boundary' | 'selection' | 'trailing' | 'all';
  ignoreTrimWhitespace: boolean;
  hideUnchangedRegions: boolean;
  smoothScrolling: boolean;
  mouseWheelZoom: boolean;
  stickyScroll: boolean;
  bracketPairColorization: boolean;
}

export const defaultPreferences: DiffPreferences = {
  viewMode: 'inline',
  fontSize: 12,
  showLineNumbers: true,
  showMinimap: false,
  wordWrap: false,
  renderWhitespace: 'selection',
  ignoreTrimWhitespace: false,
  hideUnchangedRegions: true,
  smoothScrolling: true,
  mouseWheelZoom: false,
  stickyScroll: true,
  bracketPairColorization: true,
};
