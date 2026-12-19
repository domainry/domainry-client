/** @deprecated Use `Row` + `Tag` instead. */
import type { ComponentRenderProps } from '../../react';
import React from 'react';

import type { TagItem, TagListProps } from '../catalog';

import { Tag } from './Tag';
import { useFontColorStyle } from './shared';

export function TagList({ element, spec, emit, on }: ComponentRenderProps<TagListProps>) {
  const { tags = [], style: customStyle, className: customClassName } = element.props ?? {};
  const fontColorStyle = useFontColorStyle();

  if (tags.length === 0) return null;

  return (
    <div
      className={`flex flex-wrap gap-[8px] py-[6px] ${customClassName ?? ''}`}
      style={{ ...fontColorStyle, ...(customStyle as React.CSSProperties | undefined) }}
    >
      {tags.map((tag, idx) => {
        const key = typeof tag === 'string' ? tag : tag.key;
        const item = typeof tag === 'string' ? null : (tag as TagItem);

        return (
          <Tag
            key={`${key}-${idx}`}
            element={{
              ...element,
              props: {
                label: typeof tag === 'string' ? tag : (item?.label ?? ''),
                icon: item?.icon,
                script: item?.script,
              },
            }}
            spec={spec}
            emit={emit}
            on={on}
          />
        );
      })}
    </div>
  );
}
