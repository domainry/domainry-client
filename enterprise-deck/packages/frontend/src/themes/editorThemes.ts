import type { ThemeRegistration } from 'shiki';
import pierreDark from './definitions/pierre/pierre-dark.json';
import pierreLight from './definitions/pierre/pierre-light.json';
import verdentDark from './definitions/verdent/verdent-dark.json';
import verdentLight from './definitions/verdent/verdent-light.json';

export interface EditorThemeOption {
  key: string;
  label: string;
  isFamily?: boolean;
}

export const CUSTOM_THEMES: ThemeRegistration[] = [
  pierreDark as ThemeRegistration,
  pierreLight as ThemeRegistration,
  verdentDark as ThemeRegistration,
  verdentLight as ThemeRegistration,
];

export const BUILTIN_SHIKI_THEMES = [
  'dark-plus',
  'light-plus',
  'github-dark',
  'github-light',
  'dracula',
  'dracula-soft',
  'one-dark-pro',
  'everforest-dark',
  'everforest-light',
  'gruvbox-dark-medium',
  'gruvbox-light-medium',
  'houston',
  'kanagawa-wave',
  'kanagawa-lotus',
  'laserwave',
  'material-theme-darker',
  'material-theme-lighter',
] as const;

export const EDITOR_THEME_OPTIONS: EditorThemeOption[] = [
  { key: 'pierre', label: 'Pierre', isFamily: true },
  { key: 'verdent', label: 'Verdent', isFamily: true },
  { key: 'verdent+', label: 'Verdent+' },
  { key: 'github', label: 'GitHub', isFamily: true },
  // { key: 'dracula', label: 'Dracula' },
  // { key: 'dracula-soft', label: 'Dracula Soft' },
  // { key: 'one-dark-pro', label: 'One Dark Pro' },
  { key: 'everforest', label: 'Everforest' },
  { key: 'gruvbox', label: 'Gruvbox' },
  // { key: 'houston', label: 'Houston' },
  // { key: 'kanagawa-wave', label: 'Kanagawa Wave' },
  // { key: 'kanagawa-lotus', label: 'Kanagawa Lotus' },
  // { key: 'laserwave', label: 'Laserwave' },
  { key: 'material', label: 'Material' },
];
export const themeMatchToKey = {
  verdent: {
    dark: 'verdent-dark',
    light: 'verdent-light',
  },
  pierre: {
    dark: 'pierre-dark',
    light: 'pierre-light',
  },
  'verdent+': {
    dark: 'dark-plus',
    light: 'light-plus',
  },
  github: {
    dark: 'github-dark',
    light: 'github-light',
  },
  dracula: {
    dark: 'dracula',
    light: 'dracula',
  },
  'dracula-soft': {
    dark: 'dracula-soft',
    light: 'dracula-soft',
  },
  'one-dark-pro': {
    dark: 'one-dark-pro',
    light: 'one-dark-pro',
  },
  everforest: {
    dark: 'everforest-dark',
    light: 'everforest-light',
  },
  gruvbox: {
    dark: 'gruvbox-dark-medium',
    light: 'gruvbox-light-medium',
  },
  houston: {
    dark: 'houston',
    light: 'houston',
  },
  'kanagawa-wave': {
    dark: 'kanagawa-wave',
    light: 'kanagawa-wave',
  },
  'kanagawa-lotus': {
    dark: 'kanagawa-lotus',
    light: 'kanagawa-lotus',
  },
  laserwave: {
    dark: 'laserwave',
    light: 'laserwave',
  },
  material: {
    dark: 'material-theme-darker',
    light: 'material-theme-lighter',
  },
};
export function isThemeFamily(key: string): boolean {
  const option = EDITOR_THEME_OPTIONS.find(o => o.key === key);
  return option?.isFamily === true;
}
