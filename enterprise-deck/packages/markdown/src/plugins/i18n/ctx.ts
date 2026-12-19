import { i18n, type I18n } from '@lingui/core';
import { $ctx } from '@milkdown/kit/utils';

export const markdownI18nCtx = $ctx<I18n, 'markdownI18n'>(i18n, 'markdownI18n');
