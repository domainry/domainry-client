import { useService } from '@verdent/service-store-sdk';
import { useEffect, useState } from 'react';
import { MonacoThemeService } from '../../../services/theme';
import { ThemeStore } from '../../../models/theme';
import { useTheme } from '../../ThemeContext';
import { themeRegistry } from '../../../themes';
import { ensureShikiMonacoReady } from './monacoRuntime';

let initialized = false;

export function MonacoThemeInitializer() {
  const themeService = useService(MonacoThemeService);
  const themeStore = useService(ThemeStore);
  const { theme } = useTheme();
  const [shikiReady, setShikiReady] = useState(false);

  useEffect(() => {
    void ensureShikiMonacoReady().then(() => setShikiReady(true));
  }, []);

  useEffect(() => {
    if (!shikiReady) return;
    themeStore.getState().updateSystemTheme(theme === 'dark');
    themeService.applyTheme();
  }, [theme, themeStore, themeService, shikiReady]);

  useEffect(() => {
    if (!shikiReady) return;

    const handleThemeChange = () => {
      const pref = themeRegistry.getPreference();
      if (pref.selectedFamily) {
        themeStore.getState().setSelectedFamily(pref.selectedFamily);
      }
      themeService.applyTheme();
    };

    const unsubscribe = themeRegistry.subscribe(handleThemeChange);

    if (!initialized) {
      initialized = true;
      themeService.initialize();
    }

    return () => {
      unsubscribe();
    };
  }, [themeService, themeStore, shikiReady]);

  return null;
}
