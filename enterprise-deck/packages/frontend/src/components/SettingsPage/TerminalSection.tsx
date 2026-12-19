import { t } from '@lingui/core/macro';
import { useLingui } from '@lingui/react';
import { Trans } from '@lingui/react/macro';
import { Input, Select, SelectItem, Switch } from '@verdent/design/v2';
import { observer } from 'mobx-react-lite';

import {
  SettingsCard,
  SettingsCardDivider,
  SettingsCardRow,
  SettingsGroup,
  settingsInputClassNames,
  settingsSelectClassNames,
  settingsSelectListboxProps,
  settingsSelectPopoverProps,
} from './SettingsComponents';
import { SettingsPageViewModel } from './SettingsPageViewModel';

interface TerminalSectionProps {
  settingsPageVM: SettingsPageViewModel;
}

export const TerminalSection = observer(({ settingsPageVM }: TerminalSectionProps) => {
  useLingui();
  return (
    <div className='w-full flex flex-col gap-6 pb-5'>
      <SettingsGroup title={<Trans>Terminal settings</Trans>}>
        <SettingsCard>
          <SettingsCardRow
            className='settings-card-row--stack'
            label={
              <span data-testid='terminal-section-label-font-size'>
                <Trans>Font size</Trans>
              </span>
            }
            description={<Trans>Set the font size for terminal text</Trans>}
          >
            <Input
              className='w-[244px]'
              classNames={settingsInputClassNames}
              type='number'
              aria-label={t`Font size`}
              value={settingsPageVM.terminal.fontSize.toString()}
              onValueChange={value => settingsPageVM.setTerminalFontSize(parseInt(value) || 0)}
              validate={value => {
                const num = parseInt(value);
                if (Number.isNaN(num) || num < 8 || num > 32) return t`Value must be between 8 and 32`;
                return null;
              }}
            />
          </SettingsCardRow>

          <SettingsCardDivider />

          <SettingsCardRow
            className='settings-card-row--stack'
            label={
              <span data-testid='terminal-section-label-font-family'>
                <Trans>Font family</Trans>
              </span>
            }
            description={<Trans>Set the font family for terminal text</Trans>}
          >
            <Input
              className='w-[244px]'
              classNames={settingsInputClassNames}
              type='text'
              aria-label={t`Font family`}
              value={settingsPageVM.terminal.fontFamily}
              onValueChange={value => settingsPageVM.setTerminalFontFamily(value)}
            />
          </SettingsCardRow>

          <SettingsCardDivider />

          <SettingsCardRow
            className='settings-card-row--stack'
            label={
              <span data-testid='terminal-section-label-cursor-style'>
                <Trans>Cursor style</Trans>
              </span>
            }
            description={<Trans>Set the cursor style for the terminal</Trans>}
          >
            <Select
              className='w-[244px]'
              size={36}
              aria-label={t`Cursor style`}
              placeholder={t`Select cursor style`}
              classNames={settingsSelectClassNames}
              popoverProps={settingsSelectPopoverProps}
              listboxProps={settingsSelectListboxProps}
              selectedKeys={new Set([settingsPageVM.terminal.cursorStyle])}
              onSelectionChange={keys => {
                const selectedKey = Array.from(keys)[0] as 'block' | 'underline' | 'bar';
                if (selectedKey) {
                  settingsPageVM.setTerminalCursorStyle(selectedKey);
                }
              }}
            >
              <SelectItem key='block'>{t`block`}</SelectItem>
              <SelectItem key='underline'>{t`underline`}</SelectItem>
              <SelectItem key='bar'>{t`bar`}</SelectItem>
            </Select>
          </SettingsCardRow>

          {settingsPageVM.terminal.cursorStyle === 'bar' && (
            <>
              <SettingsCardDivider />
              <SettingsCardRow
                className='settings-card-row--stack'
                label={
                  <span data-testid='terminal-section-label-cursor-width'>
                    <Trans>Cursor width</Trans>
                  </span>
                }
                description={<Trans>Set the cursor width in pixels</Trans>}
              >
                <Input
                  className='w-[244px]'
                  classNames={settingsInputClassNames}
                  type='number'
                  aria-label={t`Cursor width`}
                  value={settingsPageVM.terminal.cursorWidth.toString()}
                  onValueChange={value =>
                    settingsPageVM.setTerminalCursorWidth(parseInt(value) || 0)
                  }
                  validate={value => {
                    const num = parseInt(value);
                    if (Number.isNaN(num) || num < 1 || num > 10) return t`Value must be between 1 and 10`;
                    return null;
                  }}
                />
              </SettingsCardRow>
            </>
          )}

          <SettingsCardDivider />

          <SettingsCardRow
            className='settings-card-row--stack'
            label={
              <span data-testid='terminal-section-label-line-height'>
                <Trans>Line height</Trans>
              </span>
            }
            description={<Trans>Set the line height multiplier for terminal text</Trans>}
          >
            <Input
              className='w-[244px]'
              classNames={settingsInputClassNames}
              type='number'
              step='0.1'
              aria-label={t`Line height`}
              value={settingsPageVM.terminal.lineHeight.toString()}
              onValueChange={value => settingsPageVM.setTerminalLineHeight(parseFloat(value) || 0)}
              validate={value => {
                const num = parseFloat(value);
                if (Number.isNaN(num) || num < 0.5 || num > 3) return t`Value must be between 0.5 and 3`;
                return null;
              }}
            />
          </SettingsCardRow>

          <SettingsCardDivider />

          <SettingsCardRow
            className='settings-card-row--stack'
            label={
              <span data-testid='terminal-section-label-letter-spacing'>
                <Trans>Letter spacing</Trans>
              </span>
            }
            description={<Trans>Set the letter spacing in pixels</Trans>}
          >
            <Input
              className='w-[244px]'
              classNames={settingsInputClassNames}
              type='number'
              step='0.1'
              aria-label={t`Letter spacing`}
              value={settingsPageVM.terminal.letterSpacing.toString()}
              onValueChange={value =>
                settingsPageVM.setTerminalLetterSpacing(parseFloat(value) || 0)
              }
              validate={value => {
                const num = parseFloat(value);
                if (Number.isNaN(num) || num < -2 || num > 5) return t`Value must be between -2 and 5`;
                return null;
              }}
            />
          </SettingsCardRow>

          <SettingsCardDivider />

          <SettingsCardRow
            label={
              <span data-testid='terminal-section-label-cursor-blink'>
                <Trans>Cursor blink</Trans>
              </span>
            }
            description={<Trans>Enable cursor blinking animation</Trans>}
          >
            <Switch
              isSelected={settingsPageVM.terminal.cursorBlink}
              onValueChange={value => settingsPageVM.setTerminalCursorBlink(value)}
              size='sm'
            />
          </SettingsCardRow>
        </SettingsCard>
      </SettingsGroup>
    </div>
  );
});
