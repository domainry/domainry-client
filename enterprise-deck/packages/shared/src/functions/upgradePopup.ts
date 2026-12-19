import type { UpgradePopupConfig } from '../types/upgradePopup.js';

export function getUpgradePopupCoverImage(
  config: UpgradePopupConfig,
  isDark: boolean,
): string | undefined {
  if (config.type !== 'major' || !config.coverImages) {
    return undefined;
  }

  return isDark ? config.coverImages.dark : config.coverImages.light;
}
