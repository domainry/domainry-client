import { z } from 'zod';

export const upgradePopupLocaleSchema = z.enum([
  'en',
  'zh-CN',
  'zh-TW',
  'ja',
  'ko',
  'es',
  'pt',
  'fr',
  'de',
  'it',
  'tr',
]);

export const upgradePopupLocalizedTextSchema = z
  .object({
    en: z.string().trim().min(1),
    'zh-CN': z.string().trim().min(1),
    'zh-TW': z.string().trim().min(1),
    ja: z.string().trim().min(1),
    ko: z.string().trim().min(1),
    es: z.string().trim().min(1),
    pt: z.string().trim().min(1),
    fr: z.string().trim().min(1),
    de: z.string().trim().min(1),
    it: z.string().trim().min(1),
    tr: z.string().trim().min(1),
  })
  .strict();

export const upgradePopupFeatureSchema = z
  .object({
    text: upgradePopupLocalizedTextSchema,
    icon: z.string().trim().min(1).optional(),
  })
  .strict();

export const upgradePopupCoverImagesSchema = z
  .object({
    light: z.string().trim().min(1),
    dark: z.string().trim().min(1),
  })
  .strict();

const majorUpgradePopupConfigSchema = z
  .object({
    type: z.literal('major'),
    version: z.string().trim().min(1),
    title: upgradePopupLocalizedTextSchema,
    coverImages: upgradePopupCoverImagesSchema.optional(),
    features: z.array(upgradePopupFeatureSchema).min(1),
  })
  .strict();

const minorUpgradePopupConfigSchema = z
  .object({
    type: z.literal('minor'),
    version: z.string().trim().min(1),
    title: upgradePopupLocalizedTextSchema,
    description: upgradePopupLocalizedTextSchema.optional(),
  })
  .strict();

export const upgradePopupConfigSchema = z.discriminatedUnion('type', [
  majorUpgradePopupConfigSchema,
  minorUpgradePopupConfigSchema,
]);

export type UpgradePopupLocale = z.infer<typeof upgradePopupLocaleSchema>;
export type UpgradePopupLocalizedText = z.infer<typeof upgradePopupLocalizedTextSchema>;
export type UpgradePopupFeature = z.infer<typeof upgradePopupFeatureSchema>;
export type UpgradePopupConfig = z.infer<typeof upgradePopupConfigSchema>;

export type UpgradePopupVariant =
  | 'major-cover'
  | 'major-no-cover'
  | 'minor-with-body'
  | 'minor-no-body';

export function resolveUpgradePopupVariant(config: UpgradePopupConfig): UpgradePopupVariant {
  if (config.type === 'major') {
    return config.coverImages ? 'major-cover' : 'major-no-cover';
  }

  return config.description ? 'minor-with-body' : 'minor-no-body';
}
