import UniverPresetSheetsCoreArSA from '@univerjs/preset-sheets-core/locales/ar-SA';
import UniverPresetSheetsCoreDeDE from '@univerjs/preset-sheets-core/locales/de-DE';
import UniverPresetSheetsCoreEnUS from '@univerjs/preset-sheets-core/locales/en-US';
import UniverPresetSheetsCoreEsES from '@univerjs/preset-sheets-core/locales/es-ES';
import UniverPresetSheetsCoreFrFR from '@univerjs/preset-sheets-core/locales/fr-FR';
import UniverPresetSheetsCoreItIT from '@univerjs/preset-sheets-core/locales/it-IT';
import UniverPresetSheetsCoreJaJP from '@univerjs/preset-sheets-core/locales/ja-JP';
import UniverPresetSheetsCoreKoKR from '@univerjs/preset-sheets-core/locales/ko-KR';
import UniverPresetSheetsCorePtBR from '@univerjs/preset-sheets-core/locales/pt-BR';
import UniverPresetSheetsCoreZhCN from '@univerjs/preset-sheets-core/locales/zh-CN';
import UniverPresetSheetsCoreZhTW from '@univerjs/preset-sheets-core/locales/zh-TW';
import UniverPresetSheetsFindReplaceArSA from '@univerjs/preset-sheets-find-replace/locales/ar-SA';
import UniverPresetSheetsFindReplaceDeDE from '@univerjs/preset-sheets-find-replace/locales/de-DE';
import UniverPresetSheetsFindReplaceEnUS from '@univerjs/preset-sheets-find-replace/locales/en-US';
import UniverPresetSheetsFindReplaceEsES from '@univerjs/preset-sheets-find-replace/locales/es-ES';
import UniverPresetSheetsFindReplaceFrFR from '@univerjs/preset-sheets-find-replace/locales/fr-FR';
import UniverPresetSheetsFindReplaceItIT from '@univerjs/preset-sheets-find-replace/locales/it-IT';
import UniverPresetSheetsFindReplaceJaJP from '@univerjs/preset-sheets-find-replace/locales/ja-JP';
import UniverPresetSheetsFindReplaceKoKR from '@univerjs/preset-sheets-find-replace/locales/ko-KR';
import UniverPresetSheetsFindReplacePtBR from '@univerjs/preset-sheets-find-replace/locales/pt-BR';
import UniverPresetSheetsFindReplaceZhCN from '@univerjs/preset-sheets-find-replace/locales/zh-CN';
import UniverPresetSheetsFindReplaceZhTW from '@univerjs/preset-sheets-find-replace/locales/zh-TW';
import UniverPresetSheetsSortArSA from '@univerjs/preset-sheets-sort/locales/ar-SA';
import UniverPresetSheetsSortDeDE from '@univerjs/preset-sheets-sort/locales/de-DE';
import UniverPresetSheetsSortEnUS from '@univerjs/preset-sheets-sort/locales/en-US';
import UniverPresetSheetsSortEsES from '@univerjs/preset-sheets-sort/locales/es-ES';
import UniverPresetSheetsSortFrFR from '@univerjs/preset-sheets-sort/locales/fr-FR';
import UniverPresetSheetsSortItIT from '@univerjs/preset-sheets-sort/locales/it-IT';
import UniverPresetSheetsSortJaJP from '@univerjs/preset-sheets-sort/locales/ja-JP';
import UniverPresetSheetsSortKoKR from '@univerjs/preset-sheets-sort/locales/ko-KR';
import UniverPresetSheetsSortPtBR from '@univerjs/preset-sheets-sort/locales/pt-BR';
import UniverPresetSheetsSortZhCN from '@univerjs/preset-sheets-sort/locales/zh-CN';
import UniverPresetSheetsSortZhTW from '@univerjs/preset-sheets-sort/locales/zh-TW';
import { LocaleType, mergeLocales } from '@univerjs/presets';

type UniverLocaleMessages = ReturnType<typeof mergeLocales>;

interface UniverLocaleConfig {
  locale: LocaleType;
  messages: UniverLocaleMessages;
}

function createLocaleConfig(
  locale: LocaleType,
  core: object,
  findReplace: object,
  sort: object,
): UniverLocaleConfig {
  return { locale, messages: mergeLocales(core, findReplace, sort) };
}

const ENGLISH_LOCALE = createLocaleConfig(
  LocaleType.EN_US,
  UniverPresetSheetsCoreEnUS,
  UniverPresetSheetsFindReplaceEnUS,
  UniverPresetSheetsSortEnUS,
);

const UNIVER_LOCALES: Partial<Record<string, UniverLocaleConfig>> = {
  en: ENGLISH_LOCALE,
  'zh-CN': createLocaleConfig(LocaleType.ZH_CN, UniverPresetSheetsCoreZhCN, UniverPresetSheetsFindReplaceZhCN, UniverPresetSheetsSortZhCN),
  'zh-TW': createLocaleConfig(LocaleType.ZH_TW, UniverPresetSheetsCoreZhTW, UniverPresetSheetsFindReplaceZhTW, UniverPresetSheetsSortZhTW),
  ja: createLocaleConfig(LocaleType.JA_JP, UniverPresetSheetsCoreJaJP, UniverPresetSheetsFindReplaceJaJP, UniverPresetSheetsSortJaJP),
  ko: createLocaleConfig(LocaleType.KO_KR, UniverPresetSheetsCoreKoKR, UniverPresetSheetsFindReplaceKoKR, UniverPresetSheetsSortKoKR),
  es: createLocaleConfig(LocaleType.ES_ES, UniverPresetSheetsCoreEsES, UniverPresetSheetsFindReplaceEsES, UniverPresetSheetsSortEsES),
  pt: createLocaleConfig(LocaleType.PT_BR, UniverPresetSheetsCorePtBR, UniverPresetSheetsFindReplacePtBR, UniverPresetSheetsSortPtBR),
  fr: createLocaleConfig(LocaleType.FR_FR, UniverPresetSheetsCoreFrFR, UniverPresetSheetsFindReplaceFrFR, UniverPresetSheetsSortFrFR),
  de: createLocaleConfig(LocaleType.DE_DE, UniverPresetSheetsCoreDeDE, UniverPresetSheetsFindReplaceDeDE, UniverPresetSheetsSortDeDE),
  it: createLocaleConfig(LocaleType.IT_IT, UniverPresetSheetsCoreItIT, UniverPresetSheetsFindReplaceItIT, UniverPresetSheetsSortItIT),
  ar: createLocaleConfig(LocaleType.AR_SA, UniverPresetSheetsCoreArSA, UniverPresetSheetsFindReplaceArSA, UniverPresetSheetsSortArSA),
};

export function resolveUniverLocale(locale: string): UniverLocaleConfig {
  return UNIVER_LOCALES[locale] ?? ENGLISH_LOCALE;
}