import { t } from '@lingui/core/macro';
import { useLingui } from '@lingui/react';
import { Trans } from '@lingui/react/macro';
import { Input, Select, SelectItem, Switch } from '@verdent/design/v2';
import { observer } from 'mobx-react-lite';
import { Fragment } from 'react';

import { defaultPreferences as defaultDiffPreferences } from '../MonacoDiffViewer/preferences';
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

interface DiffSectionProps {
  settingsPageVM: SettingsPageViewModel;
}

export const DiffSection = observer(({ settingsPageVM }: DiffSectionProps) => {
  useLingui();
  const d = settingsPageVM.diff ?? defaultDiffPreferences;

  const toggles = [
    {
      key: 'showLineNumbers' as const,
      title: t`Show line numbers`,
      desc: t`Display line numbers in diff editors`,
      value: d.showLineNumbers,
      on: (v: boolean) => settingsPageVM.setDiffShowLineNumbers(v),
    },
    {
      key: 'showMinimap' as const,
      title: t`Show minimap`,
      desc: t`Display the code minimap`,
      value: d.showMinimap,
      on: (v: boolean) => settingsPageVM.setDiffShowMinimap(v),
    },
    {
      key: 'wordWrap' as const,
      title: t`Word wrap`,
      desc: t`Wrap long lines in diff editors`,
      value: d.wordWrap,
      on: (v: boolean) => settingsPageVM.setDiffWordWrap(v),
    },
    {
      key: 'ignoreTrimWhitespace' as const,
      title: t`Ignore trim whitespace`,
      desc: t`Ignore leading/trailing whitespace in diffs`,
      value: d.ignoreTrimWhitespace,
      on: (v: boolean) => settingsPageVM.setDiffIgnoreTrimWhitespace(v),
    },
    {
      key: 'hideUnchangedRegions' as const,
      title: t`Hide unchanged regions`,
      desc: t`Collapse unchanged code regions`,
      value: d.hideUnchangedRegions,
      on: (v: boolean) => settingsPageVM.setDiffHideUnchangedRegions(v),
    },
    {
      key: 'smoothScrolling' as const,
      title: t`Smooth scrolling`,
      desc: t`Enable smooth scrolling animations`,
      value: d.smoothScrolling,
      on: (v: boolean) => settingsPageVM.setDiffSmoothScrolling(v),
    },
    {
      key: 'mouseWheelZoom' as const,
      title: t`Mouse wheel zoom`,
      desc: t`Allow zooming with mouse wheel + Ctrl`,
      value: d.mouseWheelZoom,
      on: (v: boolean) => settingsPageVM.setDiffMouseWheelZoom(v),
    },
    {
      key: 'stickyScroll' as const,
      title: t`Sticky scroll`,
      desc: t`Keep headers visible when scrolling`,
      value: d.stickyScroll,
      on: (v: boolean) => settingsPageVM.setDiffStickyScroll(v),
    },
    {
      key: 'bracketPairColorization' as const,
      title: t`Bracket pair colorization`,
      desc: t`Colorize matching bracket pairs in diffs`,
      value: d.bracketPairColorization,
      on: (v: boolean) => settingsPageVM.setDiffBracketPairColorization(v),
    },
  ];

  return (
    <div className='w-full flex flex-col gap-6 pb-5'>
      <SettingsGroup title={<Trans>Diff settings</Trans>}>
        <SettingsCard>
          <SettingsCardRow
            className='settings-card-row--stack'
            label={
              <span data-testid='diff-section-label-view-mode'>
                <Trans>View mode</Trans>
              </span>
            }
            description={<Trans>Choose diff display layout</Trans>}
          >
            <Select
              className='w-[244px]'
              size={36}
              aria-label={t`Diff view mode`}
              placeholder={t`Select view mode`}
              classNames={settingsSelectClassNames}
              popoverProps={settingsSelectPopoverProps}
              listboxProps={settingsSelectListboxProps}
              selectedKeys={new Set([d.viewMode])}
              onSelectionChange={keys => {
                const selectedKey = Array.from(keys)[0] as 'side-by-side' | 'inline';
                if (selectedKey) settingsPageVM.setDiffViewMode(selectedKey);
              }}
            >
              <SelectItem key='side-by-side' textValue={t`Split view`}>
                <Trans>Split view</Trans>
              </SelectItem>
              <SelectItem key='inline' textValue={t`Unified view`}>
                <Trans>Unified view</Trans>
              </SelectItem>
            </Select>
          </SettingsCardRow>

          <SettingsCardDivider />

          <SettingsCardRow
            className='settings-card-row--stack'
            label={
              <span data-testid='diff-section-label-font-size'>
                <Trans>Font size</Trans>
              </span>
            }
            description={<Trans>Set the font size for diffs</Trans>}
          >
            <Input
              className='w-[244px]'
              classNames={settingsInputClassNames}
              type='number'
              aria-label={t`Font size`}
              value={d.fontSize.toString()}
              onValueChange={value => settingsPageVM.setDiffFontSize(parseInt(value) || 12)}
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
              <span data-testid='diff-section-label-render-whitespace'>
                <Trans>Render whitespace</Trans>
              </span>
            }
            description={<Trans>Render whitespace characters</Trans>}
          >
            <Select
              className='w-[244px]'
              size={36}
              aria-label={t`Diff render whitespace`}
              placeholder={t`Select whitespace rendering`}
              classNames={settingsSelectClassNames}
              popoverProps={settingsSelectPopoverProps}
              listboxProps={settingsSelectListboxProps}
              selectedKeys={new Set([d.renderWhitespace])}
              onSelectionChange={keys => {
                const selectedKey = Array.from(keys)[0] as
                  | 'none'
                  | 'boundary'
                  | 'selection'
                  | 'trailing'
                  | 'all';
                if (selectedKey) settingsPageVM.setDiffRenderWhitespace(selectedKey);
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
                label={<span data-testid={`diff-section-label-${item.key}`}>{item.title}</span>}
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
