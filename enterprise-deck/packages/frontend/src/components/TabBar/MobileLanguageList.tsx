import { i18n } from '@lingui/core';
import { useLingui } from '@lingui/react';
import { Check } from 'lucide-react';
import { observer } from 'mobx-react-lite';
import { useState } from 'react';

import {
  type LocaleCode,
  SUPPORTED_LOCALES,
} from '../../services/i18n/locales';
import { useSettingChange } from '../SettingsPage/settingsChange';

// Fully expanded language list (not a dropdown). Each row shows the native
// name + Latin name, with a check icon on the active locale and a hairline
// separator between rows. Aligned with Figma mobile settings design.
export const MobileLanguageList = observer(() => {
  useLingui();
  const changeSetting = useSettingChange();
  const currentLocale = (i18n.locale || 'en') as LocaleCode;
  const [pending, setPending] = useState<LocaleCode | null>(null);

  const handleSelect = async (next: LocaleCode) => {
    if (next === currentLocale || pending) return;
    setPending(next);
    try {
      await changeSetting('locale', next);
    } finally {
      setPending(null);
    }
  };

  return (
    <ul className='flex w-full flex-col'>
      {SUPPORTED_LOCALES.map((locale, index) => {
        const active = locale.code === currentLocale;
        const isPending = pending === locale.code;
        return (
          <li
            key={locale.code}
            className={
              index === 0
                ? ''
                : 'border-t border-black/[0.06] dark:border-white/[0.08]'
            }
          >
            <button
              type='button'
              disabled={pending !== null}
              onClick={() => handleSelect(locale.code)}
              className='flex h-10 w-full items-center gap-1 py-[5px] text-left disabled:opacity-60'
            >
              <span className='flex flex-1 items-baseline gap-[3px] truncate'>
                <span className='text-[14px] leading-[22px] text-clear-800'>
                  {locale.nativeName}
                </span>
                <span className='text-[12px] leading-[18px] text-clear-500'>
                  ({locale.name})
                </span>
              </span>
              {(active || isPending) && (
                <Check
                  size={14}
                  className={`shrink-0 ${isPending ? 'opacity-40' : 'text-clear-900'}`}
                />
              )}
            </button>
          </li>
        );
      })}
    </ul>
  );
});
