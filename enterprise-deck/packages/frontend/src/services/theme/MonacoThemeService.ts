import * as monaco from 'monaco-editor';
import { BaseService, Inject, Injectable } from '@verdent/service-store-sdk';
import { ThemeStore } from '../../models/theme';
import { MONACO_THEME_SERVICE, MONACO_THEME_STORE } from '../../constants/themeTokens';
import { themeRegistry, initializeThemes, injectCSSVars } from '../../themes';

@Injectable({ identifier: MONACO_THEME_SERVICE })
export class MonacoThemeService extends BaseService {
  private initialized = false;

  constructor(@Inject(MONACO_THEME_STORE) public readonly themeStore: ThemeStore) {
    super();
  }

  initialize(): void {
    if (this.initialized) {
      console.warn('[MonacoThemeService] Already initialized');
      return;
    }

    initializeThemes();
    this.initialized = true;
  }

  applyTheme(): void {
    if (!this.themeStore) {
      console.error('[MonacoThemeService] themeStore is undefined');
      return;
    }
    const systemMode = this.themeStore.getState().systemTheme;
    const { name, theme } = themeRegistry.resolve(systemMode);
    monaco.editor.setTheme(name);
    if (theme) {
      injectCSSVars(theme);
    }
  }

  dispose(): void {
    this.initialized = false;
    super.dispose();
  }
}
