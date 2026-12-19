/**
 * ThemeStore - 主题状态管理
 * 使用 service-store-sdk 的 StoreBase 与 MobX adapter
 */

import { Injectable, StoreBase } from '@verdent/service-store-sdk';
import type { editor } from 'monaco-editor';
import { MONACO_THEME_STORE } from '../../constants/themeTokens';
import { themeMatchToKey } from '../../themes/editorThemes';
import { themeRegistry } from '../../themes';
import {
  type ThemeColorConfig,
  DEFAULT_DARK_COLORS,
  DEFAULT_LIGHT_COLORS,
  createThemeData,
} from './themeDefinitions';

const STORAGE_KEY = 'verdent:theme-colors';

// State 类型定义
export type ThemeState = {
  // 系统主题状态（跟踪 dark/light 模式）
  systemTheme: 'light' | 'dark';

  // 选择的主题系列（如 verdent, pierre）
  selectedFamily: string;

  // 自定义颜色配置
  darkColors: ThemeColorConfig;
  lightColors: ThemeColorConfig;
};

// Actions 类型定义
export type ThemeActions = {
  // 更新系统主题（从 ThemeContext 同步）
  updateSystemTheme: (isDark: boolean) => void;

  // 更新选择的主题系列
  setSelectedFamily: (family: string) => void;

  // 更新颜色配置
  updateDarkColors: (colors: Partial<ThemeColorConfig>) => void;
  updateLightColors: (colors: Partial<ThemeColorConfig>) => void;

  // 重置颜色配置
  resetColors: () => void;
};

type ThemeStoreOptions = {
  container?: any;
};

@Injectable({ identifier: MONACO_THEME_STORE })
export class ThemeStore extends StoreBase<ThemeState, ThemeActions> {
  constructor(options?: ThemeStoreOptions) {
    // 初始化 state
    const initialState: ThemeState = {
      systemTheme: window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light',
      selectedFamily: themeRegistry.getPreference().selectedFamily || 'pierre',
      darkColors: { ...DEFAULT_DARK_COLORS },
      lightColors: { ...DEFAULT_LIGHT_COLORS },
    };

    // 从 localStorage 加载自定义颜色
    ThemeStore.loadCustomColors(initialState);

    super(initialState, {
      // 强制传入容器引用，即使是空对象也要传入，确保 store 立即初始化
      // 参考 EditorGroupStore 的实现
      container: options?.container || {},
    });
  }

  protected createActions(
    set: (partial: Partial<ThemeState & ThemeActions>) => void,
    get: () => ThemeState & ThemeActions,
  ): Partial<ThemeActions> {
    return {
      updateSystemTheme: (isDark: boolean) => {
        const newTheme = isDark ? 'dark' : 'light';
        set({ systemTheme: newTheme });
      },

      setSelectedFamily: (family: string) => {
        set({ selectedFamily: family });
      },

      updateDarkColors: (colors: Partial<ThemeColorConfig>) => {
        const current = get().darkColors;
        const updated = { ...current, ...colors };
        set({ darkColors: updated });
        ThemeStore.saveCustomColors(get());
      },

      updateLightColors: (colors: Partial<ThemeColorConfig>) => {
        const current = get().lightColors;
        const updated = { ...current, ...colors };
        set({ lightColors: updated });
        ThemeStore.saveCustomColors(get());
      },

      resetColors: () => {
        set({
          darkColors: { ...DEFAULT_DARK_COLORS },
          lightColors: { ...DEFAULT_LIGHT_COLORS },
        });
        try {
          localStorage.removeItem(STORAGE_KEY);
        } catch (error) {
          console.error('[ThemeStore] Failed to clear localStorage:', error);
        }
      },
    };
  }

  // Computed properties（使用 getComputed）

  /**
   * 检查是否有用户自定义的颜色配置
   */
  hasCustomColors(): boolean {
    return this.getComputed(() => {
      return localStorage.getItem(STORAGE_KEY) !== null;
    });
  }

  /**
   * 获取当前应该使用的主题名称
   */
  currentThemeName(): string {
    return this.getComputed(state => {
      const { systemTheme, selectedFamily } = state;
      const mapping = themeMatchToKey[selectedFamily as keyof typeof themeMatchToKey];
      if (mapping) {
        return mapping[systemTheme];
      }
      const fallback = systemTheme === 'dark' ? 'pierre-dark' : 'pierre-light';
      return fallback;
    });
  }

  /**
   * 判断当前是否为深色模式
   */
  isDarkMode(): boolean {
    return this.getComputed(state => state.systemTheme === 'dark');
  }

  /**
   * 获取深色主题数据
   */
  darkThemeData(): editor.IStandaloneThemeData {
    return this.getComputed(state => {
      return createThemeData('vs-dark', state.darkColors);
    });
  }

  /**
   * 获取浅色主题数据
   */
  lightThemeData(): editor.IStandaloneThemeData {
    return this.getComputed(state => {
      return createThemeData('vs', state.lightColors);
    });
  }

  /**
   * 获取指定模式的颜色配置
   */
  getColors(mode: 'dark' | 'light'): ThemeColorConfig {
    return this.getComputed(state => {
      return mode === 'dark' ? state.darkColors : state.lightColors;
    });
  }

  // 持久化辅助方法

  /**
   * 从 localStorage 加载自定义颜色
   */
  private static loadCustomColors(state: ThemeState): void {
    try {
      const stored = localStorage.getItem(STORAGE_KEY);
      if (!stored) return;

      const parsed = JSON.parse(stored) as Partial<{
        darkColors: ThemeColorConfig;
        lightColors: ThemeColorConfig;
      }>;

      if (parsed.darkColors) {
        state.darkColors = { ...state.darkColors, ...parsed.darkColors };
      }
      if (parsed.lightColors) {
        state.lightColors = { ...state.lightColors, ...parsed.lightColors };
      }
    } catch (error) {
      console.error('[ThemeStore] Failed to load custom colors:', error);
    }
  }

  /**
   * 保存自定义颜色到 localStorage
   */
  private static saveCustomColors(state: ThemeState): void {
    try {
      const content = JSON.stringify({
        darkColors: state.darkColors,
        lightColors: state.lightColors,
      });
      localStorage.setItem(STORAGE_KEY, content);
    } catch (error) {
      console.error('[ThemeStore] Failed to save custom colors:', error);
    }
  }
}
