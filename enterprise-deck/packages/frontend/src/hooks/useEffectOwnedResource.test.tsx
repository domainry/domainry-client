import { Activity, act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { useEffectOwnedResource } from './useEffectOwnedResource';

interface TestResource {
  dispose: ReturnType<typeof vi.fn>;
}

describe('useEffectOwnedResource', () => {
  let container: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    globalThis.IS_REACT_ACT_ENVIRONMENT = true;
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(() => {
    act(() => root.unmount());
    container.remove();
  });

  function createResourceHarness() {
    const resources: TestResource[] = [];
    let renderedDisposedResource = false;

    function ResourceOwner({ dependency }: { dependency: string }) {
      const resource = useEffectOwnedResource(
        () => {
          const nextResource = { dispose: vi.fn() };
          resources.push(nextResource);
          return nextResource;
        },
        currentResource => currentResource.dispose(),
        [dependency],
      );

      const resourceIndex = resource ? resources.indexOf(resource) : -1;
      if (resource?.dispose.mock.calls.length) {
        renderedDisposedResource = true;
      }

      return <div data-resource-index={resourceIndex} />;
    }

    return {
      ResourceOwner,
      resources,
      renderedDisposedResource: () => renderedDisposedResource,
    };
  }

  it('reuses the resource until its ownership dependencies change', async () => {
    const harness = createResourceHarness();

    await act(async () => root.render(<harness.ResourceOwner dependency='first' />));
    expect(harness.resources).toHaveLength(1);
    expect(container.querySelector('[data-resource-index="0"]')).not.toBeNull();

    await act(async () => root.render(<harness.ResourceOwner dependency='first' />));
    expect(harness.resources).toHaveLength(1);
    expect(harness.resources[0].dispose).not.toHaveBeenCalled();

    await act(async () => root.render(<harness.ResourceOwner dependency='second' />));
    expect(harness.resources).toHaveLength(2);
    expect(harness.resources[0].dispose).toHaveBeenCalledOnce();
    expect(container.querySelector('[data-resource-index="1"]')).not.toBeNull();
    expect(harness.renderedDisposedResource()).toBe(false);
  });

  it('replaces a disposed resource when an Activity becomes visible again', async () => {
    const harness = createResourceHarness();

    function ActivityHarness({ mode }: { mode: 'visible' | 'hidden' }) {
      return (
        <Activity mode={mode}>
          <harness.ResourceOwner dependency='stable' />
        </Activity>
      );
    }

    await act(async () => root.render(<ActivityHarness mode='visible' />));
    expect(harness.resources).toHaveLength(1);

    await act(async () => root.render(<ActivityHarness mode='hidden' />));
    await act(async () => root.render(<ActivityHarness mode='visible' />));
    expect(harness.resources).toHaveLength(2);
    expect(harness.resources[0].dispose).toHaveBeenCalledOnce();
    expect(container.querySelector('[data-resource-index="1"]')).not.toBeNull();
    expect(harness.renderedDisposedResource()).toBe(false);

    await act(async () => root.render(<ActivityHarness mode='hidden' />));
    await act(async () => root.render(<ActivityHarness mode='hidden' />));
    expect(harness.resources[1].dispose).toHaveBeenCalledOnce();
  });
});
