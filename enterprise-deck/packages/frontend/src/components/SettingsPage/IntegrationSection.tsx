import { t } from '@lingui/core/macro';
import { useLingui } from '@lingui/react';
import { Trans } from '@lingui/react/macro';
import { cn } from '@verdent/design';
import { SearchIcon } from '@verdent/design/icons';
import { Input } from '@verdent/design/v2';
import type { ComposioIntegrationItem } from '@verdent/shared';
import { observer } from 'mobx-react-lite';
import type React from 'react';
import { CatalogTabs } from '../Sidebar/CatalogTabs';
import { getCatalogTopContentMaskStyle } from './CatalogTopContentMask';
import { ConfirmDialog } from './ConfirmDialog';
import { HorizontalFadeScroll } from './HorizontalFadeScroll';
import { IntegrationCatalogContent } from './IntegrationCatalogContent';
import {
  settingsCatalogTabsClassName,
  settingsSearchInputClassNames,
} from './SettingsComponents';
import {
  ALL_INTEGRATIONS_CATEGORY_ID,
  getIntegrationCategoryDisplayName,
  type IntegrationSectionControllerOptions,
  useIntegrationSectionController,
} from './useIntegrationSectionController';
import './SkillSectionBase.css';

const LOAD_MORE_THRESHOLD_PX = 160;

function isNearScrollBottom(element: HTMLElement): boolean {
  return (
    element.scrollHeight - element.scrollTop - element.clientHeight <=
    LOAD_MORE_THRESHOLD_PX
  );
}

export interface IntegrationSectionProps
  extends Partial<IntegrationSectionControllerOptions> {
  showSearch?: boolean;
  contentClassName?: string;
  emptyStateVariant?: 'card' | 'centered';
  onSearchFocus?: () => void;
  onPluginInstalled?: (item: ComposioIntegrationItem) => void | Promise<void>;
  renderInstalledAction?: (item: ComposioIntegrationItem) => React.ReactNode;
}

export const IntegrationSection = observer(({
  dataSource,
  showStatusTabs = false,
  showSearch = false,
  showCategory = false,
  contentClassName,
  emptyStateVariant = 'card',
  excludedToolkitSlugs = [],
  pinnedIntegration,
  pinnedIntegrationTab,
  onSearchFocus,
  onPluginInstall,
  onPluginAuthorize,
  onPluginDelete,
  installedItemFilter,
  renderInstalledAction,
  initialCatalogTab = 'recommended',
}: IntegrationSectionProps = {}) => {
  const { i18n } = useLingui();
  const controller = useIntegrationSectionController({
    dataSource,
    showStatusTabs,
    showCategory,
    excludedToolkitSlugs,
    pinnedIntegration,
    pinnedIntegrationTab,
    onPluginInstall,
    onPluginAuthorize,
    onPluginDelete,
    installedItemFilter,
    initialCatalogTab,
  });

  return (
    <div
      data-testid='integration-section'
      role='region'
      aria-label={t`Connectors`}
      className='relative flex h-full min-h-0 flex-col gap-1 overflow-hidden'
    >
      {showStatusTabs || showSearch || showCategory ? (
        <div
          data-testid='integration-toolbar'
          className={cn('flex shrink-0 flex-col gap-3', contentClassName)}
        >
          {showStatusTabs ? (
            <CatalogTabs
              tabs={['recommended', 'installed'] as const}
              active={controller.activeCatalogTab}
              onChange={controller.handleCatalogTabChange}
              labels={{
                installed: <Trans>Connected</Trans>,
                recommended: <Trans>Recommended</Trans>,
              }}
              className={settingsCatalogTabsClassName}
            />
          ) : null}

          {showSearch ? (
            <Input
              placeholder={t`Search connectors`}
              value={controller.rawSearch}
              onValueChange={controller.setRawSearch}
              onFocus={onSearchFocus}
              startContent={<SearchIcon className='size-4 text-black-clear-45-v2' />}
              className='skill-toolbar-actions w-full max-w-none'
              classNames={settingsSearchInputClassNames}
            />
          ) : null}

          {controller.categoryFilteringEnabled && controller.categories.length > 0 ? (
            <div
              data-testid='integration-category-navigation'
              className='flex w-full min-w-0 items-center gap-2'
            >
              <button
                type='button'
                ref={element => {
                  if (element) {
                    controller.categoryTabRefs.current.set(
                      ALL_INTEGRATIONS_CATEGORY_ID,
                      element,
                    );
                  } else {
                    controller.categoryTabRefs.current.delete(
                      ALL_INTEGRATIONS_CATEGORY_ID,
                    );
                  }
                }}
                aria-pressed={
                  controller.selectedCategory === ALL_INTEGRATIONS_CATEGORY_ID
                }
                className={cn(
                  'shrink-0 px-3 py-1 text-[12px] leading-[18px] text-black-clear-85-v2',
                  controller.selectedCategory === ALL_INTEGRATIONS_CATEGORY_ID
                    ? 'rounded-[6px] bg-black-clear-4-v2 font-semibold'
                    : 'rounded-[30px] font-normal',
                )}
                onClick={() =>
                  controller.handleCategorySelect(ALL_INTEGRATIONS_CATEGORY_ID)
                }
              >
                <Trans>All</Trans>
              </button>
              <span
                data-testid='integration-category-divider'
                aria-hidden='true'
                className='h-4 w-px shrink-0 bg-border-clear-10-6-v2'
              />
              <HorizontalFadeScroll
                data-testid='integration-category-scroll'
                className='flex min-w-0 flex-1 items-center gap-2'
              >
                <button
                  type='button'
                  ref={element => {
                    if (element) controller.categoryTabRefs.current.set('', element);
                    else controller.categoryTabRefs.current.delete('');
                  }}
                  aria-pressed={controller.selectedCategory === ''}
                  className={cn(
                    'shrink-0 px-3 py-1 text-[12px] leading-[18px] text-black-clear-85-v2',
                    controller.selectedCategory === ''
                      ? 'rounded-[6px] bg-black-clear-4-v2 font-semibold'
                      : 'rounded-[30px] font-normal',
                  )}
                  onClick={() => controller.handleCategorySelect('')}
                >
                  <Trans>Featured</Trans>
                </button>
                {controller.categories.map(category => (
                  <button
                    key={category.id}
                    type='button'
                    ref={element => {
                      if (element) {
                        controller.categoryTabRefs.current.set(category.id, element);
                      } else {
                        controller.categoryTabRefs.current.delete(category.id);
                      }
                    }}
                    aria-pressed={controller.selectedCategory === category.id}
                    className={cn(
                      'shrink-0 px-3 py-1 text-[12px] leading-[18px] text-black-clear-85-v2',
                      controller.selectedCategory === category.id
                        ? 'rounded-[6px] bg-black-clear-4-v2 font-semibold'
                        : 'rounded-[30px] font-normal',
                    )}
                    onClick={() => controller.handleCategorySelect(category.id)}
                  >
                    {getIntegrationCategoryDisplayName(category, i18n)}
                  </button>
                ))}
              </HorizontalFadeScroll>
            </div>
          ) : null}
        </div>
      ) : null}

      <div data-testid='integration-scroll-frame' className='relative min-h-0 flex-1'>
        <div
          ref={controller.catalogScrollRef}
          data-testid='integration-section-scroll'
          className='h-full overflow-y-auto'
          style={getCatalogTopContentMaskStyle(controller.showCatalogTopMask)}
          onScroll={event => {
            controller.setShowCatalogTopMask(event.currentTarget.scrollTop > 1);
            if (
              controller.hasMore &&
              !controller.isLoadingMore &&
              isNearScrollBottom(event.currentTarget)
            ) {
              controller.handleLoadMore();
            }
          }}
        >
          <div
            data-testid='integration-scroll-content'
            className={cn(
              'flex min-h-full flex-col gap-3 pt-2 pb-3',
              contentClassName,
            )}
          >
            {controller.showPinnedIntegration ? (
              <div className='shrink-0'>{pinnedIntegration}</div>
            ) : null}

            <IntegrationCatalogContent
              state={controller.catalogContentState}
              emptyStateVariant={emptyStateVariant}
              loadingToolkitSlug={controller.loadingToolkitSlug}
              loadingAction={controller.loadingAction}
              scrollContainerRef={controller.catalogScrollRef}
              onAdd={item => void controller.handleAdd(item)}
              onDelete={item => controller.setDeleteTarget(item)}
              onViewMore={categoryId =>
                controller.handleCategorySelect(categoryId, true)
              }
              onRetryFirstPage={controller.retryFirstPage}
              onRetryLoadMore={controller.handleLoadMore}
              renderAction={
                controller.activeCatalogTab === 'installed'
                  ? renderInstalledAction
                  : undefined
              }
            />
          </div>
        </div>
      </div>

      <ConfirmDialog
        isOpen={controller.deleteTarget !== null}
        onClose={() => {
          if (controller.loadingAction !== 'delete') {
            controller.setDeleteTarget(null);
          }
        }}
        title={t`Delete ${controller.deleteTargetName}?`}
        description={t`After deletion, Verdent will no longer be able to use this connector.`}
        confirmLabel={t({
          id: 'integration.deleteConfirmation.confirm',
          message: 'Delete',
        })}
        cancelLabel={t({
          id: 'integration.deleteConfirmation.cancel',
          message: 'Cancel',
        })}
        onConfirm={controller.handleConfirmDelete}
        isLoading={controller.loadingAction === 'delete'}
        closeOnConfirm={false}
      />
    </div>
  );
});
