import { t } from '@lingui/core/macro';
import { useLingui } from '@lingui/react';
import { Trans } from '@lingui/react/macro';
import { ArrowRightIcon } from '@verdent/design/icons';
import { IconButton } from '@verdent/design/v2';
import type { StoreSkillSearchResult } from '@verdent/main/types';
import type React from 'react';
import { SkillIcon } from './SkillIcon';

export const SKILL_CATEGORY_PREVIEW_LIMIT = 6;

export interface SkillOverviewGroup {
  category: string;
  items: StoreSkillSearchResult[];
}

interface SkillCategoryOverviewProps {
  groups: SkillOverviewGroup[];
  getCategoryLabel: (category: string) => string;
  renderSkill: (skill: StoreSkillSearchResult) => React.ReactNode;
  onViewMore: (category: string) => void;
}

export const SkillCategoryOverview = ({
  groups,
  getCategoryLabel,
  renderSkill,
  onViewMore,
}: SkillCategoryOverviewProps) => {
  useLingui();

  return (
    <div data-testid='skill-category-overview' className='flex flex-col gap-5'>
      {groups.map(group => {
        const previewItems = group.items.slice(0, SKILL_CATEGORY_PREVIEW_LIMIT);
        const hiddenItems = group.items.slice(SKILL_CATEGORY_PREVIEW_LIMIT);
        const hiddenCount = hiddenItems.length;
        const groupLabel = getCategoryLabel(group.category);
        const showMoreLabel = t`Show ${hiddenCount} more`;
        const skillsLabel = t`Skills`;

        return (
          <section
            key={group.category}
            data-testid={`skill-overview-group-${group.category}`}
            className='flex flex-col gap-2'
          >
            <h2 className='text-[14px] leading-[22px] font-medium text-black-clear-85-v2'>
              {groupLabel}
            </h2>
            <div className='skill-grid'>{previewItems.map(renderSkill)}</div>
            {hiddenCount > 0 ? (
              <button
                type='button'
                className='group/more flex min-h-8 w-fit items-center gap-2 rounded-[6px] text-[12px] leading-[18px] text-black-clear-55-v2 transition-colors hover:text-black-clear-85-v2 focus-visible:text-black-clear-85-v2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-black-clear-25-v2'
                aria-label={`${showMoreLabel} ${skillsLabel}: ${groupLabel}`}
                onClick={() => onViewMore(group.category)}
              >
                <span className='flex items-center' aria-hidden='true'>
                  {hiddenItems.slice(0, 3).map((skill, index) => (
                    <span
                      key={skill.id}
                      className='relative flex size-6 items-center justify-center overflow-hidden rounded-[7px] border border-background-feed-AI-background-v2 bg-background-feed-AI-background-v2 shadow-[0_0_0_1px_rgba(0,0,0,0.04)]'
                      style={{ marginLeft: index === 0 ? 0 : -5 }}
                    >
                      <SkillIcon
                        iconDark={skill.iconDark}
                        iconLight={skill.iconLight}
                        previewSkillName={skill.name}
                        className='size-4 rounded-[3px]'
                      />
                    </span>
                  ))}
                </span>
                <span>
                  {showMoreLabel} <Trans>Skills</Trans>
                </span>
                <IconButton
                  as='span'
                  tabIndex={-1}
                  aria-hidden='true'
                  icon={<ArrowRightIcon />}
                  size={20}
                  className='pointer-events-none -ml-1 shrink-0 opacity-0 text-black-clear-45-v2 transition-opacity duration-150 group-hover/more:opacity-100 group-focus-visible/more:opacity-100 data-[hover=true]:bg-transparent'
                />
              </button>
            ) : null}
          </section>
        );
      })}
    </div>
  );
};
