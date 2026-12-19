export type ModelSettingsTab = 'api-keys' | 'cli-agents';
export type LegacyModelSettingsTab = 'presets' | 'configure' | 'built-in';
export type ModelSettingsTabInput = ModelSettingsTab | LegacyModelSettingsTab;

export function normalizeModelSettingsTab(tab?: ModelSettingsTabInput): ModelSettingsTab {
  switch (tab) {
    case 'api-keys':
    case 'cli-agents':
      return tab;
    case 'configure':
      return 'api-keys';
    default:
      return 'api-keys';
  }
}
