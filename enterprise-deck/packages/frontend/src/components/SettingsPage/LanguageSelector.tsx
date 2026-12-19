import { i18n } from '@lingui/core';
import { t } from '@lingui/core/macro';
import { useLingui } from '@lingui/react';
import { Select, SelectItem } from '@verdent/design/v2';
import { observer } from 'mobx-react-lite';
import { useState } from 'react';

import { type LocaleCode, SUPPORTED_LOCALES } from '../../services/i18n/locales';
import { useSettingChange } from './settingsChange';

interface LanguageSelectorProps {
  onLocaleChange?: (locale: LocaleCode) => void;
}

export const LanguageSelector = observer(({ onLocaleChange }: LanguageSelectorProps) => {
  useLingui();
  const changeSetting = useSettingChange();
  const currentLocale = (i18n.locale || 'en') as LocaleCode;
  const [isChanging, setIsChanging] = useState(false);

  const handleLocaleChange = async (keys: Set<string>) => {
    const newLocale = Array.from(keys)[0] as LocaleCode;
    if (newLocale && newLocale !== currentLocale) {
      setIsChanging(true);
      try {
        await changeSetting('locale', newLocale);
        onLocaleChange?.(newLocale);
      } finally {
        setIsChanging(false);
      }
    }
  };

  return (
    <Select
      triggerTestId='settings-language-select'
      className='w-[244px]'
      size={36}
      aria-label={t`Select language`}
      isDisabled={isChanging}
      classNames={{
        trigger: 'px-3',
        value: 'text-[14px]',
        popoverContent:
          'select-popover-fit min-w-[244px] rounded-[12px] border-[0.5px] border-black-clear-10-v2 bg-background-deck-overlay-modal-v2 p-[6px] shadow-[0px_4px_16px_0px_rgba(0,0,0,0.05)] backdrop-blur-[15px]',
      }}
      popoverProps={{ placement: 'bottom-end', className: '!w-auto' }}
      listboxProps={{
        classNames: { list: 'gap-[2px]' },
        itemClasses: {
          base: 'h-[30px] rounded-[8px] px-[6px] py-[3px] whitespace-nowrap data-[hover=true]:bg-black-clear-4-v2',
          title: 'text-[14px] leading-[22px] whitespace-nowrap',
        },
      }}
      selectedKeys={new Set([currentLocale])}
      onSelectionChange={keys => handleLocaleChange(keys as Set<string>)}
    >
      {SUPPORTED_LOCALES.map(locale => (
        <SelectItem key={locale.code} textValue={locale.nativeName}>
          <div className='flex items-center gap-2'>
            <span className='text-[14px]'>{locale.nativeName}</span>
            <span className='text-[14px] text-clear-400'>({locale.name})</span>
          </div>
        </SelectItem>
      ))}
    </Select>
  );
});
