import type { ITheme, Terminal } from '@xterm/xterm';
import { useEffect } from 'react';

import { useTheme } from '../ThemeContext';

interface ThemeData {
  name: string;
  color_01: string;
  color_02: string;
  color_03: string;
  color_04: string;
  color_05: string;
  color_06: string;
  color_07: string;
  color_08: string;
  color_09: string;
  color_10: string;
  color_11: string;
  color_12: string;
  color_13: string;
  color_14: string;
  color_15: string;
  color_16: string;
  background: string;
  foreground: string;
  cursor: string;
  hash: string;
}

const themes: ThemeData[] = [
  {
    name: 'Github Dark',
    color_01: '#000000',
    color_02: '#F78166',
    color_03: '#56D364',
    color_04: '#E3B341',
    color_05: '#6CA4F8',
    color_06: '#DB61A2',
    color_07: '#2B7489',
    color_08: '#FFFFFF',
    color_09: '#4D4D4D',
    color_10: '#F78166',
    color_11: '#56D364',
    color_12: '#E3B341',
    color_13: '#6CA4F8',
    color_14: '#DB61A2',
    color_15: '#2B7489',
    color_16: '#FFFFFF',
    background: '#1B1C1D',
    foreground: '#8B949E',
    cursor: '#C9D1D9',
    hash: 'd75dd30bccb7a1fea7598bd03375ba6b108b20e819716f02cbb1f86032266f56',
  },
  {
    name: 'Github Light',
    color_01: '#24292f',
    color_02: '#cf222e',
    color_03: '#1a7f37',
    color_04: '#9a6700',
    color_05: '#0969da',
    color_06: '#8250df',
    color_07: '#1b7c83',
    color_08: '#6e7781',
    color_09: '#57606a',
    color_10: '#a40e26',
    color_11: '#2da44e',
    color_12: '#bf8700',
    color_13: '#218bff',
    color_14: '#a475f9',
    color_15: '#3192aa',
    color_16: '#8c959f',
    background: '#F9F9FB',
    foreground: '#1f2328',
    cursor: '#1f2328',
    hash: 'a21d84f605749472b2473a9621f5b0a23a64acbbf4c9c313e4261752e73c3a64',
  },
  {
    name: 'Vs Code Dark+',
    color_01: '#6A787A',
    color_02: '#E9653B',
    color_03: '#39E9A8',
    color_04: '#E5B684',
    color_05: '#44AAE6',
    color_06: '#E17599',
    color_07: '#3DD5E7',
    color_08: '#C3DDE1',
    color_09: '#598489',
    color_10: '#E65029',
    color_11: '#00FF9A',
    color_12: '#E89440',
    color_13: '#009AFB',
    color_14: '#FF578F',
    color_15: '#5FFFFF',
    color_16: '#D9FBFF',
    background: '#1B1C1D',
    foreground: '#CCCCCC',
    cursor: '#CCCCCC',
    hash: 'e795c16ad4368b11ac8f3eb28ad2adfe464e676ad9cc9e9514d93c94b0a894ae',
  },
  {
    name: 'Vs Code Light+',
    color_01: '#020202',
    color_02: '#CD3232',
    color_03: '#00BC00',
    color_04: '#A5A900',
    color_05: '#0752A8',
    color_06: '#BC05BC',
    color_07: '#0598BC',
    color_08: '#343434',
    color_09: '#5E5E5E',
    color_10: '#CD3333',
    color_11: '#1BCE1A',
    color_12: '#ADBB5B',
    color_13: '#0752A8',
    color_14: '#C451CE',
    color_15: '#52A8C7',
    color_16: '#A6A3A6',
    background: '#F9F9FB',
    foreground: '#020202',
    cursor: '#020202',
    hash: 'e2375864208d140eaa6eee3b64cb21b596e32da35b5f1454ee177c68af9f15eb',
  },
  {
    name: 'One Dark',
    color_01: '#000000',
    color_02: '#E06C75',
    color_03: '#98C379',
    color_04: '#D19A66',
    color_05: '#61AFEF',
    color_06: '#C678DD',
    color_07: '#56B6C2',
    color_08: '#ABB2BF',
    color_09: '#5C6370',
    color_10: '#E06C75',
    color_11: '#98C379',
    color_12: '#D19A66',
    color_13: '#61AFEF',
    color_14: '#C678DD',
    color_15: '#56B6C2',
    color_16: '#FFFEFE',
    background: '#1B1C1D',
    foreground: '#5C6370',
    cursor: '#5C6370',
    hash: 'f289744cb4e19c902480ec1efca7dc65feb098c8d3a2d3368063027162c028ca',
  },
  {
    name: 'One Light',
    color_01: '#000000',
    color_02: '#DA3E39',
    color_03: '#41933E',
    color_04: '#855504',
    color_05: '#315EEE',
    color_06: '#930092',
    color_07: '#0E6FAD',
    color_08: '#8E8F96',
    color_09: '#2A2B32',
    color_10: '#DA3E39',
    color_11: '#41933E',
    color_12: '#855504',
    color_13: '#315EEE',
    color_14: '#930092',
    color_15: '#0E6FAD',
    color_16: '#FFFEFE',
    background: '#F9F9FB',
    foreground: '#2A2B32',
    cursor: '#2A2B32',
    hash: 'df33484684487a569d46b337d3afa892fe1e239bf2e4e7ada6b28b364a5b9fa7',
  },
];

const currentDarkTheme = 'Vs Code Dark+';
const currentLightTheme = 'Vs Code Light+';

const convertThemeToXterm = (theme: ThemeData): ITheme => {
  return {
    black: theme.color_01,
    red: theme.color_02,
    green: theme.color_03,
    yellow: theme.color_04,
    blue: theme.color_05,
    magenta: theme.color_06,
    cyan: theme.color_07,
    white: theme.color_08,
    brightBlack: theme.color_09,
    brightRed: theme.color_10,
    brightGreen: theme.color_11,
    brightYellow: theme.color_12,
    brightBlue: theme.color_13,
    brightMagenta: theme.color_14,
    brightCyan: theme.color_15,
    brightWhite: theme.color_16,
    background: theme.background,
    foreground: theme.foreground,
    cursor: theme.cursor,
    cursorAccent: theme.background,
  };
};

const getThemeByName = (name: string): ITheme | null => {
  const theme = themes.find(t => t.name === name);
  return theme ? convertThemeToXterm(theme) : null;
};

export const xtermThemeDark: ITheme = {
  ...getThemeByName(currentDarkTheme),
  selectionBackground: '#264f78',
};

export const xtermThemeLight: ITheme = {
  ...getThemeByName(currentLightTheme),
  selectionBackground: '#aad6ff',
};

const MANAGER_BACKGROUND_VARIABLE = '--color-background-manager-background-v2';

const resolveManagerBackground = (fallback: string): string => {
  if (typeof document === 'undefined') return fallback;

  return (
    getComputedStyle(document.documentElement)
      .getPropertyValue(MANAGER_BACKGROUND_VARIABLE)
      .trim() || fallback
  );
};

export const useXtermTheme = (xtermRef: React.RefObject<Terminal | null>) => {
  const { theme } = useTheme();
  const isDark = theme === 'dark';
  const xtermTheme = isDark ? xtermThemeDark : xtermThemeLight;

  useEffect(() => {
    // ThemeContext updates the root light/dark class after rendering its children.
    // Resolve the CSS-backed terminal background on the next frame so switching
    // from dark to light cannot cache the previous theme's value.
    const frameId = requestAnimationFrame(() => {
      const xterm = xtermRef.current;
      if (!xterm) return;

      let nextTheme = xtermTheme;
      if (!isDark) {
        const fallback =
          typeof xtermTheme.background === 'string' ? xtermTheme.background : '#F9F9FB';
        const background = resolveManagerBackground(fallback);
        nextTheme = {
          ...xtermTheme,
          background,
          cursorAccent: background,
        };
      }

      xterm.options.theme = nextTheme;
      xterm.refresh(0, xterm.rows - 1);
    });

    return () => cancelAnimationFrame(frameId);
  }, [isDark, xtermRef, xtermTheme]);

  return xtermTheme;
};
