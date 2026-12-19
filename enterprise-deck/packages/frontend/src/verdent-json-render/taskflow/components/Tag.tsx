import React from 'react';
import type { ComponentRenderProps } from '../../react';

import type { TagProps } from '../catalog';

import { Folder2Icon, RelatedIcon, TagIconOutline } from '@verdent/design/icons';
import { getTaskFlowScriptIssue } from '../../../components/HomePage/taskFlowScripts';
import { TruncateWithTooltip, useFontColorStyle } from './shared';
import {
  stripTagPrefix,
  useTaskflowScriptClickHandler,
  wrapWithTaskflowTooltip,
} from './taskflowScript';

const TAG_ICON_MAP: Record<string, React.FC<{ size?: number | string; className?: string }>> = {
  folder: Folder2Icon,
  branch: RelatedIcon,
  tag: TagIconOutline,
};

export function Tag({ element }: ComponentRenderProps<TagProps>) {
  const {
    label,
    icon,
    script,
    description,
    style: customStyle,
    className: customClassName,
  } = element.props ?? { label: '' };
  const fontColorStyle = useFontColorStyle();
  const handleClick = useTaskflowScriptClickHandler();
  const scriptIssue = script ? getTaskFlowScriptIssue(script) : null;
  const isInteractive = !!script && !scriptIssue;

  const IconComp = icon ? TAG_ICON_MAP[icon] : undefined;

  const tagElement = (
    <span
      onClick={isInteractive ? () => handleClick(script) : undefined}
      className={`inline-flex max-w-full items-center rounded-[2px] px-[6px] gap-[4px] border border-[var(--color-black-clear-10-v2)] transition-colors ${isInteractive ? 'cursor-pointer hover:bg-[var(--color-primary-clear-6-v2)]' : ''} ${customClassName ?? ''}`}
      style={{ ...fontColorStyle, ...(customStyle as React.CSSProperties | undefined) }}
    >
      {IconComp && (
        <IconComp size={12} className='shrink-0 text-[var(--color-black-clear-65-v2)]' />
      )}
      <span className='text-[12px] font-normal leading-[18px] whitespace-nowrap text-[var(--color-black-clear-65-v2)]'>
        <TruncateWithTooltip className='max-w-[200px]'>{stripTagPrefix(label)}</TruncateWithTooltip>
      </span>
    </span>
  );

  return wrapWithTaskflowTooltip(tagElement, script, description);
}
