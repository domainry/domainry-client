import { Injectable } from '@verdent/service-store-sdk';
import { MONACO_THEME_MODEL } from '../../constants/themeTokens';
import { ThemeModel } from './ThemeModel';
import { ThemeStore } from './ThemeStore';

@Injectable({ identifier: MONACO_THEME_MODEL })
export class InjectableThemeModel extends ThemeModel {}

const registeredModels = [InjectableThemeModel, ThemeStore];

export { ThemeModel } from './ThemeModel';
export { ThemeStore } from './ThemeStore';
export * from './themeDefinitions';

export function ensureMonacoThemeModelsRegistered(): void {
  for (const modelCtor of registeredModels) {
    if (!modelCtor) {
      throw new Error('MonacoTheme 模型注册失败');
    }
  }

  void InjectableThemeModel;
  void ThemeStore;
}
