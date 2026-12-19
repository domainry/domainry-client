import { t } from '@lingui/core/macro';
import { useLingui } from '@lingui/react';
import { Trans } from '@lingui/react/macro';
import { cn, Tooltip } from '@verdent/design';
import {
  ArrowRightIcon,
  CheckIcon,
  ConnectorsIcon,
  DeleteIcon,
} from '@verdent/design/icons';
import { Button, IconButton } from '@verdent/design/v2';
import type { ComposioIntegrationItem } from '@verdent/shared';
import { Loader2 } from 'lucide-react';
import type React from 'react';
import { useEffect, useRef, useState } from 'react';
import { useTheme } from '../ThemeContext';
import { getPluginDisplayName, getPluginIcon } from './pluginConstants';

const VIRTUAL_GRID_THRESHOLD = 80;
const VIRTUAL_GRID_COLUMN_COUNT = 2;
const VIRTUAL_GRID_ROW_HEIGHT = 94;
const VIRTUAL_GRID_FALLBACK_VIEWPORT_HEIGHT = 704;
const VIRTUAL_GRID_OVERSCAN_ROWS = 3;
const VIRTUAL_GRID_SINGLE_COLUMN_MAX_WIDTH = 480;
const CATEGORY_PREVIEW_LIMIT = 6;

export type IntegrationCatalogTab = 'installed' | 'recommended';
export type IntegrationLoadingAction = 'add' | 'delete' | null;

export interface LocalizedIntegrationItem {
  item: ComposioIntegrationItem;
  description: string;
}

export interface IntegrationOverviewGroup {
  id: string;
  label: string;
  items: LocalizedIntegrationItem[];
}

interface IntegrationCardProps {
  item: ComposioIntegrationItem;
  description: string;
  isAdding: boolean;
  isDeleting: boolean;
  isDisabled: boolean;
  onAdd: () => void;
  onDelete: () => void;
  renderAction?: (item: ComposioIntegrationItem) => React.ReactNode;
}

function canDisconnectIntegration(item: ComposioIntegrationItem): boolean {
  return Boolean(item.enabled && item.connectedAccountId);
}

function IntegrationIcon({ src, displayName }: { src: string; displayName: string }) {
  const [loadFailed, setLoadFailed] = useState(false);

  if (!src || loadFailed) {
    return (
      <div className='flex h-6 w-6 items-center justify-center text-[12px] font-semibold text-black-clear-85-v2'>
        {displayName.charAt(0).toUpperCase()}
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={displayName}
      className='h-6 w-6 object-contain'
      onError={() => setLoadFailed(true)}
    />
  );
}

const IntegrationCard = ({
  item,
  description,
  isAdding,
  isDeleting,
  isDisabled,
  onAdd,
  onDelete,
  renderAction,
}: IntegrationCardProps) => {
  const { theme } = useTheme();
  const displayName = getPluginDisplayName(item);
  const icon = getPluginIcon(item, theme);
  const installed = item.enabled;
  const canDelete = canDisconnectIntegration(item);

  return (
    <div
      data-testid={`integration-card-${item.toolkitSlug}`}
      className='group/integration-card relative h-[86px] select-none'
    >
      <div className='integration-card flex h-[86px] items-center gap-3.5 rounded-[12px] border border-black-clear-4-v2 bg-background-feed-AI-background-v2 py-3 pr-4 pl-3 transition-[box-shadow,transform] duration-150 ease-out group-hover/integration-card:shadow-[0px_4px_16px_0px_rgba(0,0,0,0.03)] motion-safe:group-hover/integration-card:-translate-y-0.5'>
        <div className='integration-card-icon flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-[9px] bg-transparent'>
          <IntegrationIcon key={icon} src={icon} displayName={displayName} />
        </div>

        <div className='flex min-w-0 flex-1 flex-col justify-center'>
          <p className='integration-card-title truncate text-[14px] font-semibold leading-[22px] text-black-clear-85-v2'>
            {displayName}
          </p>
          <Tooltip content={description} placement='top' triggerClassName='block min-w-0'>
            <p className='integration-card-description line-clamp-2 text-[12px] leading-[18px] text-black-clear-55-v2'>
              {description}
            </p>
          </Tooltip>
        </div>

        <div className='flex shrink-0 items-center gap-1'>
          {renderAction ? (
            renderAction(item)
          ) : (
            <>
              {canDelete ? (
                <IconButton
                  icon={isDeleting ? <Loader2 className='animate-spin' /> : <DeleteIcon />}
                  size={28}
                  tooltip={t`Delete`}
                  placement='top'
                  isDisabled={isDisabled}
                  onPress={onDelete}
                  className={cn(
                    'shrink-0 text-black-clear-55-v2 transition-[color,opacity] duration-150 data-[hover=true]:text-status-error-error-v2',
                    isDeleting
                      ? 'opacity-100'
                      : 'opacity-0 group-hover/integration-card:opacity-100 group-focus-within/integration-card:opacity-100',
                  )}
                />
              ) : null}
              {installed ? (
                <IconButton
                  icon={<CheckIcon />}
                  size={28}
                  tooltip={t`Added`}
                  placement='top'
                  isDisabled
                  className='shrink-0 text-black-clear-55-v2 disabled:!opacity-100'
                />
              ) : (
                <Button
                  size={28}
                  variant='ghost'
                  isLoading={isAdding}
                  isDisabled={isDisabled}
                  onPress={onAdd}
                  className='!min-w-0 shrink-0 px-2 text-black-clear-65-v2'
                >
                  <Trans>Connect</Trans>
                </Button>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
};

interface IntegrationGridProps {
  items: LocalizedIntegrationItem[];
  loadingToolkitSlug: string | null;
  loadingAction: IntegrationLoadingAction;
  scrollContainerRef: React.RefObject<HTMLDivElement | null>;
  scrollResetKey: string;
  onAdd: (item: ComposioIntegrationItem) => void;
  onDelete: (item: ComposioIntegrationItem) => void;
  renderAction?: (item: ComposioIntegrationItem) => React.ReactNode;
}

export function shouldVirtualizeIntegrationGrid(itemCount: number): boolean {
  return itemCount >= VIRTUAL_GRID_THRESHOLD;
}

const IntegrationGrid = ({
  items,
  loadingToolkitSlug,
  loadingAction,
  scrollContainerRef,
  scrollResetKey,
  onAdd,
  onDelete,
  renderAction,
}: IntegrationGridProps) => {
  const [virtualViewport, setVirtualViewport] = useState({
    scrollTop: 0,
    height: VIRTUAL_GRID_FALLBACK_VIEWPORT_HEIGHT,
  });
  const [columnCount, setColumnCount] = useState(VIRTUAL_GRID_COLUMN_COUNT);
  const gridRef = useRef<HTMLDivElement>(null);
  const shouldVirtualize = shouldVirtualizeIntegrationGrid(items.length);

  useEffect(() => {
    setVirtualViewport(current =>
      current.scrollTop === 0 ? current : { ...current, scrollTop: 0 },
    );
  }, [scrollResetKey]);

  useEffect(() => {
    if (!shouldVirtualize) return;
    const scrollContainer = scrollContainerRef.current;
    const grid = gridRef.current;
    if (!scrollContainer || !grid) return;

    const updateVirtualViewport = () => {
      const width = grid.clientWidth;
      const nextColumnCount =
        width > 0 && width <= VIRTUAL_GRID_SINGLE_COLUMN_MAX_WIDTH
          ? 1
          : VIRTUAL_GRID_COLUMN_COUNT;
      setColumnCount(current =>
        current === nextColumnCount ? current : nextColumnCount,
      );

      const scrollRect = scrollContainer.getBoundingClientRect();
      const gridRect = grid.getBoundingClientRect();
      const nextScrollTop = Math.max(0, scrollRect.top - gridRect.top);
      const nextHeight =
        scrollContainer.clientHeight || VIRTUAL_GRID_FALLBACK_VIEWPORT_HEIGHT;
      setVirtualViewport(current =>
        current.scrollTop === nextScrollTop && current.height === nextHeight
          ? current
          : { scrollTop: nextScrollTop, height: nextHeight },
      );
    };
    updateVirtualViewport();
    scrollContainer.addEventListener('scroll', updateVirtualViewport, {
      passive: true,
    });

    const resizeObserver =
      typeof ResizeObserver === 'undefined'
        ? null
        : new ResizeObserver(updateVirtualViewport);
    resizeObserver?.observe(scrollContainer);
    resizeObserver?.observe(grid);
    window.addEventListener('resize', updateVirtualViewport);

    return () => {
      scrollContainer.removeEventListener('scroll', updateVirtualViewport);
      resizeObserver?.disconnect();
      window.removeEventListener('resize', updateVirtualViewport);
    };
  }, [scrollContainerRef, shouldVirtualize]);

  if (!shouldVirtualize) {
    return (
      <div className='skill-grid' data-testid='integration-grid'>
        {items.map(({ item, description }) => (
          <IntegrationCard
            key={item.toolkitSlug}
            item={item}
            description={description}
            isAdding={
              loadingToolkitSlug === item.toolkitSlug && loadingAction === 'add'
            }
            isDeleting={
              loadingToolkitSlug === item.toolkitSlug && loadingAction === 'delete'
            }
            isDisabled={loadingToolkitSlug !== null}
            onAdd={() => onAdd(item)}
            onDelete={() => onDelete(item)}
            renderAction={renderAction}
          />
        ))}
      </div>
    );
  }

  const rowCount = Math.ceil(items.length / columnCount);
  const firstVisibleRow = Math.max(
    0,
    Math.floor(virtualViewport.scrollTop / VIRTUAL_GRID_ROW_HEIGHT) -
      VIRTUAL_GRID_OVERSCAN_ROWS,
  );
  const visibleRowCount =
    Math.ceil(virtualViewport.height / VIRTUAL_GRID_ROW_HEIGHT) +
    VIRTUAL_GRID_OVERSCAN_ROWS * 2;
  const lastVisibleRow = Math.min(rowCount, firstVisibleRow + visibleRowCount);
  const visibleItems = items.slice(
    firstVisibleRow * columnCount,
    lastVisibleRow * columnCount,
  );

  return (
    <div
      ref={gridRef}
      data-testid='integration-virtual-grid'
      className='relative'
      style={{ height: rowCount * VIRTUAL_GRID_ROW_HEIGHT }}
    >
      <div
        className='skill-grid absolute inset-x-0'
        style={{ top: firstVisibleRow * VIRTUAL_GRID_ROW_HEIGHT }}
      >
        {visibleItems.map(({ item, description }) => (
          <IntegrationCard
            key={item.toolkitSlug}
            item={item}
            description={description}
            isAdding={
              loadingToolkitSlug === item.toolkitSlug && loadingAction === 'add'
            }
            isDeleting={
              loadingToolkitSlug === item.toolkitSlug && loadingAction === 'delete'
            }
            isDisabled={loadingToolkitSlug !== null}
            onAdd={() => onAdd(item)}
            onDelete={() => onDelete(item)}
            renderAction={renderAction}
          />
        ))}
      </div>
    </div>
  );
};

const IntegrationLoadMoreFooter = ({
  isLoading,
  error,
  onRetry,
}: {
  isLoading: boolean;
  error: unknown | null;
  onRetry: () => void;
}) => {
  if (isLoading) {
    return (
      <div className='flex justify-center py-3'>
        <Loader2 className='h-4 w-4 animate-spin text-black-clear-35-v2' />
      </div>
    );
  }
  if (!error) return null;
  return (
    <div className='flex justify-center py-3'>
      <button
        type='button'
        className='rounded-[4px] bg-black-clear-6-v2 px-2.5 py-1 text-[12px] text-black-clear-85-v2 hover:bg-black-clear-10-v2'
        onClick={onRetry}
      >
        <Trans>Retry</Trans>
      </button>
    </div>
  );
};

const IntegrationCategoryOverview = ({
  groups,
  loadingToolkitSlug,
  loadingAction,
  scrollContainerRef,
  onAdd,
  onDelete,
  onViewMore,
  renderAction,
}: {
  groups: IntegrationOverviewGroup[];
  loadingToolkitSlug: string | null;
  loadingAction: IntegrationLoadingAction;
  scrollContainerRef: React.RefObject<HTMLDivElement | null>;
  onAdd: (item: ComposioIntegrationItem) => void;
  onDelete: (item: ComposioIntegrationItem) => void;
  onViewMore: (categoryId: string) => void;
  renderAction?: (item: ComposioIntegrationItem) => React.ReactNode;
}) => {
  useLingui();
  const { theme } = useTheme();

  return (
    <div data-testid='integration-category-overview' className='flex flex-col gap-5'>
      {groups.map(group => {
        const previewItems = group.items.slice(0, CATEGORY_PREVIEW_LIMIT);
        const hiddenItems = group.items.slice(CATEGORY_PREVIEW_LIMIT);
        const hiddenCount = hiddenItems.length;
        const showMoreLabel = t`Show ${hiddenCount} more connectors`;

        return (
          <section
            key={group.id || 'featured'}
            data-testid={`integration-overview-group-${group.id || 'featured'}`}
            className='flex flex-col gap-2'
          >
            <h2 className='text-[14px] leading-[22px] font-medium text-black-clear-85-v2'>
              {group.label}
            </h2>
            <IntegrationGrid
              items={previewItems}
              loadingToolkitSlug={loadingToolkitSlug}
              loadingAction={loadingAction}
              scrollContainerRef={scrollContainerRef}
              scrollResetKey={`overview:${group.id}`}
              onAdd={onAdd}
              onDelete={onDelete}
              renderAction={renderAction}
            />
            {hiddenCount > 0 ? (
              <button
                type='button'
                className='group/more flex min-h-8 w-fit items-center gap-2 rounded-[6px] text-[12px] leading-[18px] text-black-clear-55-v2 transition-colors hover:text-black-clear-85-v2 focus-visible:text-black-clear-85-v2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-black-clear-25-v2'
                aria-label={`${showMoreLabel}: ${group.label}`}
                onClick={() => onViewMore(group.id)}
              >
                <span className='flex items-center' aria-hidden='true'>
                  {hiddenItems.slice(0, 3).map(({ item }, index) => {
                    const displayName = getPluginDisplayName(item);
                    const icon = getPluginIcon(item, theme);
                    return (
                      <span
                        key={item.toolkitSlug}
                        className='relative flex size-6 items-center justify-center overflow-hidden rounded-[7px] border border-background-feed-AI-background-v2 bg-background-feed-AI-background-v2 shadow-[0_0_0_1px_rgba(0,0,0,0.04)]'
                        style={{ marginLeft: index === 0 ? 0 : -5 }}
                      >
                        {icon ? (
                          <img src={icon} alt='' className='size-4 object-contain' />
                        ) : (
                          <span className='text-[10px] font-semibold text-black-clear-65-v2'>
                            {displayName.charAt(0).toUpperCase()}
                          </span>
                        )}
                      </span>
                    );
                  })}
                </span>
                <span>{showMoreLabel}</span>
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

export type IntegrationCatalogContentState =
  | { kind: 'search-too-short' }
  | { kind: 'loading' }
  | { kind: 'error' }
  | { kind: 'overview'; groups: IntegrationOverviewGroup[] }
  | { kind: 'empty'; installed: boolean }
  | {
      kind: 'grid';
      items: LocalizedIntegrationItem[];
      scrollResetKey: string;
      isLoadingMore: boolean;
      loadMoreError: unknown | null;
    };

export function resolveIntegrationCatalogContentState({
  searchTooShort,
  firstPageLoading,
  firstPageError,
  showOverview,
  overviewGroups,
  visibleItems,
  showStatusTabs,
  activeCatalogTab,
  scrollResetKey,
  isLoadingMore,
  loadMoreError,
}: {
  searchTooShort: boolean;
  firstPageLoading: boolean;
  firstPageError: unknown | null;
  showOverview: boolean;
  overviewGroups: IntegrationOverviewGroup[];
  visibleItems: LocalizedIntegrationItem[];
  showStatusTabs: boolean;
  activeCatalogTab: IntegrationCatalogTab;
  scrollResetKey: string;
  isLoadingMore: boolean;
  loadMoreError: unknown | null;
}): IntegrationCatalogContentState {
  if (searchTooShort) return { kind: 'search-too-short' };
  if (firstPageLoading) return { kind: 'loading' };
  if (firstPageError) return { kind: 'error' };
  if (showOverview) return { kind: 'overview', groups: overviewGroups };
  if (visibleItems.length === 0) {
    return {
      kind: 'empty',
      installed: showStatusTabs && activeCatalogTab === 'installed',
    };
  }
  return {
    kind: 'grid',
    items: visibleItems,
    scrollResetKey,
    isLoadingMore,
    loadMoreError,
  };
}

export function IntegrationCatalogContent({
  state,
  emptyStateVariant = 'card',
  loadingToolkitSlug,
  loadingAction,
  scrollContainerRef,
  onAdd,
  onDelete,
  onViewMore,
  onRetryFirstPage,
  onRetryLoadMore,
  renderAction,
}: {
  state: IntegrationCatalogContentState;
  emptyStateVariant?: 'card' | 'centered';
  loadingToolkitSlug: string | null;
  loadingAction: IntegrationLoadingAction;
  scrollContainerRef: React.RefObject<HTMLDivElement | null>;
  onAdd: (item: ComposioIntegrationItem) => void;
  onDelete: (item: ComposioIntegrationItem) => void;
  onViewMore: (categoryId: string) => void;
  onRetryFirstPage: () => void;
  onRetryLoadMore: () => void;
  renderAction?: (item: ComposioIntegrationItem) => React.ReactNode;
}) {
  if (state.kind === 'search-too-short') {
    return (
      <div className='rounded-[4px] border border-dashed border-black-clear-15-v2 py-12 text-center'>
        <p className='text-[13px] text-black-clear-45-v2'>
          <Trans>Please enter at least 3 characters</Trans>
        </p>
      </div>
    );
  }

  if (state.kind === 'loading') {
    return (
      <div className='flex flex-col items-center justify-center gap-2 py-16'>
        <Loader2 className='h-5 w-5 animate-spin text-black-clear-35-v2' />
        <p className='text-[12px] text-black-clear-35-v2'>
          <Trans>Loading connectors…</Trans>
        </p>
      </div>
    );
  }

  if (state.kind === 'error') {
    return (
      <div className='flex flex-col items-center justify-center gap-2 rounded-[4px] border border-dashed border-black-clear-15-v2 py-12 text-center'>
        <p className='text-[13px] text-black-clear-45-v2'>
          <Trans>Connectors are unavailable</Trans>
        </p>
        <p className='text-[12px] text-black-clear-35-v2'>
          <Trans>Check your connection and try again.</Trans>
        </p>
        <button
          type='button'
          className='rounded-[4px] bg-black-clear-6-v2 px-2.5 py-1 text-[12px] text-black-clear-85-v2 hover:bg-black-clear-10-v2'
          onClick={onRetryFirstPage}
        >
          <Trans>Retry</Trans>
        </button>
      </div>
    );
  }

  if (state.kind === 'overview') {
    return (
      <div className='skill-grid-container'>
        <IntegrationCategoryOverview
          groups={state.groups}
          loadingToolkitSlug={loadingToolkitSlug}
          loadingAction={loadingAction}
          scrollContainerRef={scrollContainerRef}
          onAdd={onAdd}
          onDelete={onDelete}
          onViewMore={onViewMore}
          renderAction={renderAction}
        />
      </div>
    );
  }

  if (state.kind === 'empty') {
    if (emptyStateVariant === 'centered') {
      return (
        <div className='flex min-h-[240px] flex-1 flex-col items-center justify-center px-4 py-8 text-center'>
          <ConnectorsIcon size={24} className='mb-3 text-black-clear-25-v2' />
          <p className='text-[13px] leading-5 text-black-clear-45-v2'>
            {state.installed ? (
              <Trans>No connectors connected</Trans>
            ) : (
              <Trans>No connectors found</Trans>
            )}
          </p>
          <p className='mt-1 text-[12px] leading-[18px] text-black-clear-35-v2'>
            {state.installed ? (
              <Trans>Connect connectors from Recommended to use them with this manager</Trans>
            ) : (
              <Trans>Try adjusting your search or category filters</Trans>
            )}
          </p>
        </div>
      );
    }

    return (
      <div className='rounded-[4px] border border-dashed border-black-clear-15-v2 py-12 text-center'>
        <p className='text-[13px] text-black-clear-45-v2'>
          {state.installed ? (
            <Trans>No connectors connected</Trans>
          ) : (
            <Trans>No connectors found</Trans>
          )}
        </p>
      </div>
    );
  }

  return (
    <div className='skill-grid-container'>
      <IntegrationGrid
        items={state.items}
        loadingToolkitSlug={loadingToolkitSlug}
        loadingAction={loadingAction}
        scrollContainerRef={scrollContainerRef}
        scrollResetKey={state.scrollResetKey}
        onAdd={onAdd}
        onDelete={onDelete}
        renderAction={renderAction}
      />
      <IntegrationLoadMoreFooter
        isLoading={state.isLoadingMore}
        error={state.loadMoreError}
        onRetry={onRetryLoadMore}
      />
    </div>
  );
}
