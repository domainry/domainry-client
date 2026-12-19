import { isThemeFamily, themeMatchToKey } from './editorThemes';
import type { EditorTheme } from './schema';

export interface ThemePreference {
  selected?: string;
  selectedFamily?: string;
  isFamily?: boolean;
  lightFallback: string;
  darkFallback: string;
}

class ThemeRegistry {
  private themes = new Map<string, EditorTheme>();
  private preference: ThemePreference = {
    selectedFamily: 'pierre',
    isFamily: true,
    lightFallback: 'pierre-light',
    darkFallback: 'pierre-dark',
  };
  private listeners: Set<() => void> = new Set();

  register(theme: EditorTheme): void {
    this.themes.set(theme.name, theme);
  }

  registerAll(themes: EditorTheme[]): void {
    themes.forEach(t => this.register(t));
  }

  get(name: string): EditorTheme | undefined {
    return this.themes.get(name);
  }

  resolve(systemMode: 'light' | 'dark'): { name: string; theme?: EditorTheme } {
    if (this.preference.selected) {
      return { name: this.preference.selected, theme: this.themes.get(this.preference.selected) };
    }
    if (this.preference.selectedFamily) {
      const mapping =
        themeMatchToKey[this.preference.selectedFamily as keyof typeof themeMatchToKey];
      if (mapping) {
        const themeName = mapping[systemMode];
        const theme = this.themes.get(themeName);
        if (theme) {
          return { name: themeName, theme };
        }
      }
    }
    const fallback =
      systemMode === 'dark' ? this.preference.darkFallback : this.preference.lightFallback;
    return { name: fallback, theme: this.themes.get(fallback) };
  }

  setPreference(pref: Partial<ThemePreference>): void {
    if (pref.selectedFamily !== undefined && pref.isFamily === undefined) {
      pref.isFamily = isThemeFamily(pref.selectedFamily);
    }
    this.preference = { ...this.preference, ...pref };

    this.notifyListeners();
  }

  getPreference(): ThemePreference {
    return { ...this.preference };
  }

  list(type?: 'light' | 'dark'): EditorTheme[] {
    const all = Array.from(this.themes.values());
    return type ? all.filter(t => t.type === type) : all;
  }

  listDark(): EditorTheme[] {
    return this.list('dark');
  }

  listLight(): EditorTheme[] {
    return this.list('light');
  }

  subscribe(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  private notifyListeners(): void {
    this.listeners.forEach(fn => fn());
  }
}

export const themeRegistry = new ThemeRegistry();
