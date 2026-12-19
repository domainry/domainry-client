import { t } from '@lingui/core/macro';
import { useLingui } from '@lingui/react';
import { Trans } from '@lingui/react/macro';
import { Input, Select, SelectItem, Switch } from '@verdent/design/v2';
import { observer } from 'mobx-react-lite';
import { Fragment } from 'react';

import { EDITOR_THEME_OPTIONS } from '../../themes/editorThemes';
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

interface EditorSectionProps {
  settingsPageVM: SettingsPageViewModel;
}

export const EditorSection = observer(({ settingsPageVM }: EditorSectionProps) => {
  useLingui();

  const toggles = [
    {
      key: 'auto-save',
      title: t`Auto save`,
      desc: t`Automatically save files when modified`,
      value: settingsPageVM.editor.autoSave,
      on: (v: boolean) => settingsPageVM.setEditorAutoSave(v),
    },
    {
      key: 'show-minimap',
      title: t`Show minimap`,
      desc: t`Display the code minimap`,
      value: settingsPageVM.editor.showMinimap,
      on: (v: boolean) => settingsPageVM.setEditorShowMinimap(v),
    },
    {
      key: 'show-line-numbers',
      title: t`Show line numbers`,
      desc: t`Display line numbers in the editor`,
      value: settingsPageVM.editor.showLineNumbers,
      on: (v: boolean) => settingsPageVM.setEditorShowLineNumbers(v),
    },
    {
      key: 'word-wrap',
      title: t`Word wrap`,
      desc: t`Wrap lines that exceed the editor width`,
      value: settingsPageVM.editor.wordWrap,
      on: (v: boolean) => settingsPageVM.setEditorWordWrap(v),
    },
    {
      key: 'format-on-paste',
      title: t`Format on paste`,
      desc: t`Automatically format code when pasting`,
      value: settingsPageVM.editor.formatOnPaste,
      on: (v: boolean) => settingsPageVM.setEditorFormatOnPaste(v),
    },
    {
      key: 'format-on-type',
      title: t`Format on type`,
      desc: t`Automatically format code while typing`,
      value: settingsPageVM.editor.formatOnType,
      on: (v: boolean) => settingsPageVM.setEditorFormatOnType(v),
    },
    {
      key: 'smooth-scrolling',
      title: t`Smooth scrolling`,
      desc: t`Enable smooth scrolling animations`,
      value: settingsPageVM.editor.smoothScrolling,
      on: (v: boolean) => settingsPageVM.setEditorSmoothScrolling(v),
    },
    {
      key: 'mouse-wheel-zoom',
      title: t`Mouse wheel zoom`,
      desc: t`Allow zooming with mouse wheel + Ctrl`,
      value: settingsPageVM.editor.mouseWheelZoom,
      on: (v: boolean) => settingsPageVM.setEditorMouseWheelZoom(v),
    },
    {
      key: 'sticky-scroll',
      title: t`Sticky scroll`,
      desc: t`Keep function headers visible when scrolling`,
      value: settingsPageVM.editor.stickyScroll,
      on: (v: boolean) => settingsPageVM.setEditorStickyScroll(v),
    },
    {
      key: 'bracket-pair-colorization',
      title: t`Bracket pair colorization`,
      desc: t`Colorize matching bracket pairs`,
      value: settingsPageVM.editor.bracketPairColorization,
      on: (v: boolean) => settingsPageVM.setEditorBracketPairColorization(v),
    },
    {
      key: 'code-folding',
      title: t`Code folding`,
      desc: t`Enable code folding controls`,
      value: settingsPageVM.editor.folding,
      on: (v: boolean) => settingsPageVM.setEditorFolding(v),
    },
    {
      key: 'highlight-active-indent-guide',
      title: t`Highlight active indent guide`,
      desc: t`Highlight the active indentation guide`,
      value: settingsPageVM.editor.highlightActiveIndentGuide,
      on: (v: boolean) => settingsPageVM.setEditorHighlightActiveIndentGuide(v),
    },
  ];

  return (
    <div className='w-full flex flex-col gap-6 pb-5'>
      <SettingsGroup title={<Trans>Editor settings</Trans>}>
        <SettingsCard>
          <SettingsCardRow
            className='settings-card-row--stack'
            label={
              <span data-testid='editor-section-label-theme'>
                <Trans>Theme</Trans>
              </span>
            }
            description={<Trans>Set the color theme for the editor</Trans>}
          >
            <Select
              className='w-[244px]'
              size={36}
              aria-label={t`Theme`}
              placeholder={t`Select theme`}
              classNames={settingsSelectClassNames}
              popoverProps={settingsSelectPopoverProps}
              listboxProps={settingsSelectListboxProps}
              selectedKeys={new Set([settingsPageVM.editor.theme || 'verdent'])}
              onSelectionChange={keys => {
                const selectedKey = Array.from(keys)[0] as string;
                if (selectedKey) {
                  settingsPageVM.setEditorTheme(selectedKey);
                }
              }}
            >
              {EDITOR_THEME_OPTIONS.map(theme => (
                <SelectItem key={theme.key} textValue={theme.label}>
                  {theme.label}
                </SelectItem>
              ))}
            </Select>
          </SettingsCardRow>

          <SettingsCardDivider />

          <SettingsCardRow
            className='settings-card-row--stack'
            label={
              <span data-testid='editor-section-label-font-size'>
                <Trans>Font size</Trans>
              </span>
            }
            description={<Trans>Set the font size for editor text</Trans>}
          >
            <Input
              className='w-[244px]'
              classNames={settingsInputClassNames}
              type='number'
              aria-label={t`Font size`}
              value={settingsPageVM.editor.fontSize.toString()}
              onValueChange={value => settingsPageVM.setEditorFontSize(parseInt(value) || 14)}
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
              <span data-testid='editor-section-label-tab-size'>
                <Trans>Tab size</Trans>
              </span>
            }
            description={<Trans>Number of spaces per tab</Trans>}
          >
            <Input
              className='w-[244px]'
              classNames={settingsInputClassNames}
              type='number'
              aria-label={t`Tab size`}
              value={settingsPageVM.editor.tabSize.toString()}
              onValueChange={value => settingsPageVM.setEditorTabSize(parseInt(value) || 4)}
              validate={value => {
                const num = parseInt(value);
                if (Number.isNaN(num) || num < 1 || num > 8) return t`Value must be between 1 and 8`;
                return null;
              }}
            />
          </SettingsCardRow>

          <SettingsCardDivider />

          <SettingsCardRow
            className='settings-card-row--stack'
            label={
              <span data-testid='editor-section-label-auto-save-delay'>
                <Trans>Auto save delay</Trans>
              </span>
            }
            description={<Trans>Auto save delay in milliseconds</Trans>}
          >
            <Input
              className='w-[244px]'
              classNames={settingsInputClassNames}
              type='number'
              step='100'
              aria-label={t`Auto save delay`}
              value={settingsPageVM.editor.autoSaveDelay.toString()}
              onValueChange={value => settingsPageVM.setEditorAutoSaveDelay(parseInt(value) || 1000)}
              validate={value => {
                const num = parseInt(value);
                if (Number.isNaN(num) || num < 100 || num > 5000)
                  return t`Value must be between 100 and 5000`;
                return null;
              }}
            />
          </SettingsCardRow>

          <SettingsCardDivider />

          <SettingsCardRow
            className='settings-card-row--stack'
            label={
              <span data-testid='editor-section-label-cursor-style'>
                <Trans>Cursor style</Trans>
              </span>
            }
            description={<Trans>Set the cursor style for the editor</Trans>}
          >
            <Select
              className='w-[244px]'
              size={36}
              aria-label={t`Cursor style`}
              placeholder={t`Select cursor style`}
              classNames={settingsSelectClassNames}
              popoverProps={settingsSelectPopoverProps}
              listboxProps={settingsSelectListboxProps}
              selectedKeys={new Set([settingsPageVM.editor.cursorStyle])}
              onSelectionChange={keys => {
                const selectedKey = Array.from(keys)[0] as 'line' | 'block' | 'underline';
                if (selectedKey) {
                  settingsPageVM.setEditorCursorStyle(selectedKey);
                }
              }}
            >
              <SelectItem key='line' textValue={t`Line`}>
                <Trans>Line</Trans>
              </SelectItem>
              <SelectItem key='block' textValue={t`Block`}>
                <Trans>Block</Trans>
              </SelectItem>
              <SelectItem key='underline' textValue={t`Underline`}>
                <Trans>Underline</Trans>
              </SelectItem>
            </Select>
          </SettingsCardRow>

          <SettingsCardDivider />

          <SettingsCardRow
            className='settings-card-row--stack'
            label={
              <span data-testid='editor-section-label-cursor-blinking'>
                <Trans>Cursor blinking</Trans>
              </span>
            }
            description={<Trans>Set the cursor blinking behavior</Trans>}
          >
            <Select
              className='w-[244px]'
              size={36}
              aria-label={t`Cursor blinking`}
              placeholder={t`Select cursor blinking`}
              classNames={settingsSelectClassNames}
              popoverProps={settingsSelectPopoverProps}
              listboxProps={settingsSelectListboxProps}
              selectedKeys={new Set([settingsPageVM.editor.cursorBlinking])}
              onSelectionChange={keys => {
                const selectedKey = Array.from(keys)[0] as
                  | 'blink'
                  | 'smooth'
                  | 'phase'
                  | 'expand'
                  | 'solid';
                if (selectedKey) {
                  settingsPageVM.setEditorCursorBlinking(selectedKey);
                }
              }}
            >
              <SelectItem key='blink' textValue={t`Blink`}>
                <Trans>Blink</Trans>
              </SelectItem>
              <SelectItem key='smooth' textValue={t`Smooth`}>
                <Trans>Smooth</Trans>
              </SelectItem>
              <SelectItem key='phase' textValue={t`Phase`}>
                <Trans>Phase</Trans>
              </SelectItem>
              <SelectItem key='expand' textValue={t`Expand`}>
                <Trans>Expand</Trans>
              </SelectItem>
              <SelectItem key='solid' textValue={t`Solid`}>
                <Trans>Solid</Trans>
              </SelectItem>
            </Select>
          </SettingsCardRow>

          <SettingsCardDivider />

          <SettingsCardRow
            className='settings-card-row--stack'
            label={
              <span data-testid='editor-section-label-render-line-highlight'>
                <Trans>Render line highlight</Trans>
              </span>
            }
            description={<Trans>How to render the current line highlight</Trans>}
          >
            <Select
              className='w-[244px]'
              size={36}
              aria-label={t`Render line highlight`}
              placeholder={t`Select line highlight`}
              classNames={settingsSelectClassNames}
              popoverProps={settingsSelectPopoverProps}
              listboxProps={settingsSelectListboxProps}
              selectedKeys={new Set([settingsPageVM.editor.renderLineHighlight])}
              onSelectionChange={keys => {
                const selectedKey = Array.from(keys)[0] as 'none' | 'gutter' | 'line' | 'all';
                if (selectedKey) {
                  settingsPageVM.setEditorRenderLineHighlight(selectedKey);
                }
              }}
            >
              <SelectItem key='none' textValue={t`None`}>
                <Trans>None</Trans>
              </SelectItem>
              <SelectItem key='gutter' textValue={t`Gutter`}>
                <Trans>Gutter</Trans>
              </SelectItem>
              <SelectItem key='line' textValue={t`Line`}>
                <Trans>Line</Trans>
              </SelectItem>
              <SelectItem key='all' textValue={t`All`}>
                <Trans>All</Trans>
              </SelectItem>
            </Select>
          </SettingsCardRow>

          <SettingsCardDivider />

          <SettingsCardRow
            className='settings-card-row--stack'
            label={
              <span data-testid='editor-section-label-render-whitespace'>
                <Trans>Render whitespace</Trans>
              </span>
            }
            description={<Trans>How to render whitespace characters</Trans>}
          >
            <Select
              className='w-[244px]'
              size={36}
              aria-label={t`Render whitespace`}
              placeholder={t`Select whitespace rendering`}
              classNames={settingsSelectClassNames}
              popoverProps={settingsSelectPopoverProps}
              listboxProps={settingsSelectListboxProps}
              selectedKeys={new Set([settingsPageVM.editor.renderWhitespace])}
              onSelectionChange={keys => {
                const selectedKey = Array.from(keys)[0] as
                  | 'none'
                  | 'boundary'
                  | 'selection'
                  | 'trailing'
                  | 'all';
                if (selectedKey) {
                  settingsPageVM.setEditorRenderWhitespace(selectedKey);
                }
              }}
            >
              <SelectItem key='none' textValue={t`None`}>
                <Trans>None</Trans>
              </SelectItem>
              <SelectItem key='boundary' textValue={t`Boundary`}>
                <Trans>Boundary</Trans>
              </SelectItem>
              <SelectItem key='selection' textValue={t`Selection`}>
                <Trans>Selection</Trans>
              </SelectItem>
              <SelectItem key='trailing' textValue={t`Trailing`}>
                <Trans>Trailing</Trans>
              </SelectItem>
              <SelectItem key='all' textValue={t`All`}>
                <Trans>All</Trans>
              </SelectItem>
            </Select>
          </SettingsCardRow>

          {toggles.map(item => (
            <Fragment key={item.key}>
              <SettingsCardDivider />
              <SettingsCardRow
                label={<span data-testid={`editor-section-label-${item.key}`}>{item.title}</span>}
                description={item.desc}
              >
                <Switch isSelected={item.value} onValueChange={item.on} size='sm' />
              </SettingsCardRow>
            </Fragment>
          ))}
        </SettingsCard>
      </SettingsGroup>
    </div>
  );
});
