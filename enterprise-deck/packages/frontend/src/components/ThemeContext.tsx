import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';

import { ipcEvent, ipcService } from '../services/IPCService';

export type ThemeMode = 'light' | 'dark' | 'system';
type ResolvedTheme = 'light' | 'dark';

interface ThemeContextType {
  mode: ThemeMode;
  theme: ResolvedTheme;
  setMode: (mode: ThemeMode) => void;
}

const LOCAL_STORAGE_KEY = 'verdent:theme';
const ThemeContext = createContext<ThemeContextType | undefined>(undefined);

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const [mode, setMode] = useState<ThemeMode>(() => {
    const saved = localStorage.getItem(LOCAL_STORAGE_KEY) || '';
    if (['light', 'dark', 'system'].includes(saved)) return saved as ThemeMode;
    return 'system';
  });

  const [systemTheme, setSystemTheme] = useState<ResolvedTheme>(() => {
    if (window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches) {
      return 'dark';
    }
    return 'light';
  });

  useEffect(() => {
    const loadTheme = async () => {
      const themeMode = await ipcService.client.getTheme();
      if (themeMode !== mode) {
        setMode(themeMode);
      }
    };
    loadTheme().catch(console.error);
  }, []);

  useEffect(() => {
    return ipcEvent.on('client:theme-changed', (_event, theme) => {
      setMode(theme);
      localStorage.setItem(LOCAL_STORAGE_KEY, theme);
    });
  }, []);

  const handleModeChange = useCallback(async (mode: ThemeMode) => {
    setMode(mode);
    await ipcService.client.setTheme(mode);
    localStorage.setItem(LOCAL_STORAGE_KEY, mode);
  }, []);

  // Resolve the actual theme based on mode
  const theme: ResolvedTheme = mode === 'system' ? systemTheme : mode;

  useEffect(() => {
    const mediaQuery = window.matchMedia('(prefers-color-scheme: dark)');

    const handleChange = (e: MediaQueryListEvent) => {
      setSystemTheme(e.matches ? 'dark' : 'light');
    };

    // Add listener
    if (mediaQuery.addEventListener) {
      mediaQuery.addEventListener('change', handleChange);
    } else {
      // Fallback for older browsers
      mediaQuery.addListener(handleChange);
    }

    return () => {
      if (mediaQuery.removeEventListener) {
        mediaQuery.removeEventListener('change', handleChange);
      } else {
        mediaQuery.removeListener(handleChange);
      }
    };
  }, []);

  useEffect(() => {
    const root = window.document.documentElement;
    root.classList.add('disable-transitions');
    if (theme === 'dark') {
      root.classList.add('dark');
      root.classList.remove('light');
    } else {
      root.classList.add('light');
      root.classList.remove('dark');
    }
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        root.classList.remove('disable-transitions');
      });
    });
  }, [theme]);

  return (
    <ThemeContext.Provider value={{ mode, theme, setMode: handleModeChange }}>
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme() {
  const context = useContext(ThemeContext);
  if (context === undefined) {
    throw new Error('useTheme must be used within a ThemeProvider');
  }
  return context;
}
