import type { ComponentRenderProps } from '../../react';
import React from 'react';

import type { TextProps } from '../catalog';

import { useFontColorStyle } from './shared';

export function Text({ element }: ComponentRenderProps<TextProps>) {
  const {
    content,
    variant = 'body',
    level,
    size,
    weight,
    divider,
    style: customStyle,
    className: customClassName,
  } = element.props ?? {
    content: '',
    variant: 'body' as const,
  };
  const fontColorStyle = useFontColorStyle();

  if (variant === 'heading') {
    const levelDefaults: Record<number, { size: string; weight: string; divider: boolean }> = {
      2: { size: 'lg', weight: 'bold', divider: false },
      3: { size: 'md', weight: 'semibold', divider: true },
      4: { size: 'sm', weight: 'semibold', divider: true },
      5: { size: 'xs', weight: 'semibold', divider: false },
    };

    const lvl = level ?? 4;
    const defaults = levelDefaults[lvl] ?? levelDefaults[4];
    const resolvedSize = size ?? defaults.size;
    const resolvedWeight = weight ?? defaults.weight;
    const resolvedDivider = divider ?? defaults.divider;

    const sizeClass: Record<string, string> = {
      lg: 'text-[17px] leading-6',
      md: 'text-[15px] leading-5',
      sm: 'text-[13px] leading-5',
      xs: 'text-[12px] leading-4 uppercase tracking-wide',
    };

    const weightClass: Record<string, string> = {
      bold: 'font-bold',
      semibold: 'font-semibold',
      medium: 'font-medium',
    };

    const cls = [
      sizeClass[resolvedSize] ?? sizeClass.sm,
      weightClass[resolvedWeight] ?? weightClass.semibold,
      'text-black-clear-85-v2',
      resolvedDivider ? 'pb-1.5 border-b-[1px] border-black-clear-6-v2' : '',
      customClassName ?? '',
    ]
      .filter(Boolean)
      .join(' ');

    const Tag = `h${lvl}` as keyof React.JSX.IntrinsicElements;
    return (
      <Tag
        className={cls}
        style={{ ...fontColorStyle, ...(customStyle as React.CSSProperties | undefined) }}
      >
        {content}
      </Tag>
    );
  }

  if (variant === 'caption') {
    return (
      <p
        className={`text-[12px] leading-5 italic text-black-clear-45-v2 ${customClassName ?? ''}`}
        style={{ ...fontColorStyle, ...(customStyle as React.CSSProperties | undefined) }}
      >
        {content}
      </p>
    );
  }

  if (variant === 'code') {
    return (
      <div
        className={`rounded-[6px] py-2 px-3 font-mono text-[12px] leading-[18px] bg-black-clear-4-v2 text-black-clear-65-v2 border-l-[2px] border-status-info-info-v2 ${customClassName ?? ''}`}
        style={{ ...fontColorStyle, ...(customStyle as React.CSSProperties | undefined) }}
      >
        {content}
      </div>
    );
  }

  return (
    <p
      className={`break-words text-[13px] leading-[20px] text-black-clear-65-v2 ${customClassName ?? ''}`}
      style={{ ...fontColorStyle, ...(customStyle as React.CSSProperties | undefined) }}
    >
      {content}
    </p>
  );
}
