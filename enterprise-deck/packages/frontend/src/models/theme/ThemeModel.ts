import { makeObservable, observable, action, computed } from 'mobx';
import type { editor } from 'monaco-editor';
import {
  type ThemeColorConfig,
  DEFAULT_DARK_COLORS,
  DEFAULT_LIGHT_COLORS,
  THEME_NAMES,
  createThemeData,
} from './themeDefinitions';

const STORAGE_KEY = 'verdent:theme-colors';

export class ThemeModel {
  darkColors: ThemeColorConfig = { ...DEFAULT_DARK_COLORS };
  lightColors: ThemeColorConfig = { ...DEFAULT_LIGHT_COLORS };
  // 系统主题状态（observable，用于追踪系统主题变化）
  systemTheme: 'light' | 'dark' = window.matchMedia('(prefers-color-scheme: dark)').matches
    ? 'dark'
    : 'light';

  constructor() {
    makeObservable(this, {
      darkColors: observable,
      lightColors: observable,
      systemTheme: observable,
      updateDarkColors: action,
      updateLightColors: action,
      updateSystemTheme: action,
      resetColors: action,
      hasCustomColors: computed,
      currentThemeName: computed,
      darkThemeData: computed,
      lightThemeData: computed,
    });

    this.loadCustomColors();
  }

  /**
   * 检查是否有用户自定义的颜色配置
   */
  get hasCustomColors(): boolean {
    return localStorage.getItem(STORAGE_KEY) !== null;
  }

  get currentThemeName(): string {
    const isDark = this.systemTheme === 'dark';
    return isDark ? 'pierre-dark' : 'pierre-light';
  }

  get darkThemeData(): editor.IStandaloneThemeData {
    return createThemeData('vs-dark', this.darkColors);
  }

  get lightThemeData(): editor.IStandaloneThemeData {
    return createThemeData('vs', this.lightColors);
  }

  updateDarkColors(colors: Partial<ThemeColorConfig>): void {
    this.darkColors = { ...this.darkColors, ...colors };
    this.saveCustomColors();
  }

  updateLightColors(colors: Partial<ThemeColorConfig>): void {
    this.lightColors = { ...this.lightColors, ...colors };
    this.saveCustomColors();
  }

  resetColors(): void {
    this.darkColors = { ...DEFAULT_DARK_COLORS };
    this.lightColors = { ...DEFAULT_LIGHT_COLORS };
    // 重置时删除 localStorage 中的自定义配置，回退到内置主题
    try {
      localStorage.removeItem(STORAGE_KEY);
    } catch (error) {
      console.error('[ThemeModel] Failed to remove custom colors from localStorage:', error);
    }
  }

  /**
   * 更新系统主题状态（从 window.matchMedia 事件调用）
   */
  updateSystemTheme(isDark: boolean): void {
    const newTheme = isDark ? 'dark' : 'light';
    this.systemTheme = newTheme;
  }

  getColors(mode: 'dark' | 'light'): ThemeColorConfig {
    return mode === 'dark' ? this.darkColors : this.lightColors;
  }

  private loadCustomColors(): void {
    try {
      const stored = localStorage.getItem(STORAGE_KEY);
      if (!stored) return;
      const parsed = JSON.parse(stored) as Partial<{
        darkColors: ThemeColorConfig;
        lightColors: ThemeColorConfig;
      }>;
      if (parsed.darkColors) {
        this.darkColors = { ...this.darkColors, ...parsed.darkColors };
      }
      if (parsed.lightColors) {
        this.lightColors = { ...this.lightColors, ...parsed.lightColors };
      }
    } catch (error) {
      console.error('[ThemeModel] Failed to load custom colors:', error);
    }
  }

  private saveCustomColors(): void {
    try {
      const content = JSON.stringify({
        darkColors: this.darkColors,
        lightColors: this.lightColors,
      });
      localStorage.setItem(STORAGE_KEY, content);
    } catch (error) {
      console.error('[ThemeModel] Failed to save custom colors:', error);
    }
  }
}
