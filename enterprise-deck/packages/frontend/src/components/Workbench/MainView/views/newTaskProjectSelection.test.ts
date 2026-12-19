import { describe, expect, it, vi } from 'vitest';

import { clearNewTaskProjectPreservingClosedDetail } from './newTaskProjectSelection';

function createModel({
  initiallyOpen,
  openAfterRouteChange,
}: {
  initiallyOpen: boolean;
  openAfterRouteChange: boolean;
}) {
  let detailOpen = initiallyOpen;
  const openMain = vi.fn(() => {
    detailOpen = openAfterRouteChange;
  });
  const toggleDetail = vi.fn(() => {
    detailOpen = !detailOpen;
  });

  return {
    model: {
      get isDetailOpen() {
        return detailOpen;
      },
      openMain,
      toggleDetail,
    },
    openMain,
    toggleDetail,
    isDetailOpen: () => detailOpen,
  };
}

describe('clearNewTaskProjectPreservingClosedDetail', () => {
  it('keeps the detail panel closed when the default route bucket restores it as open', () => {
    const { model, openMain, toggleDetail, isDetailOpen } = createModel({
      initiallyOpen: false,
      openAfterRouteChange: true,
    });

    clearNewTaskProjectPreservingClosedDetail(model);

    expect(openMain).toHaveBeenCalledWith('new-task', {});
    expect(toggleDetail).toHaveBeenCalledOnce();
    expect(isDetailOpen()).toBe(false);
  });

  it('does not close a detail panel that was already open', () => {
    const { model, toggleDetail, isDetailOpen } = createModel({
      initiallyOpen: true,
      openAfterRouteChange: true,
    });

    clearNewTaskProjectPreservingClosedDetail(model);

    expect(toggleDetail).not.toHaveBeenCalled();
    expect(isDetailOpen()).toBe(true);
  });

  it('does not toggle when the detail panel stays closed after the route change', () => {
    const { model, toggleDetail, isDetailOpen } = createModel({
      initiallyOpen: false,
      openAfterRouteChange: false,
    });

    clearNewTaskProjectPreservingClosedDetail(model);

    expect(toggleDetail).not.toHaveBeenCalled();
    expect(isDetailOpen()).toBe(false);
  });
});
