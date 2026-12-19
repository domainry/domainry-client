import { describe, expect, it } from 'vitest';

import { shouldPersistTopologyLayout } from './TaskFlowTopologyRenderer';

describe('shouldPersistTopologyLayout', () => {
  it('allows flushing to the same mounted template', () => {
    expect(shouldPersistTopologyLayout('template:tpl-a', 'template:tpl-a')).toBe(true);
  });

  it('rejects flushing from an unmounted template into a newly active template', () => {
    expect(shouldPersistTopologyLayout('template:tpl-a', 'template:tpl-b')).toBe(false);
  });

  it('rejects flushing from one live render session into another', () => {
    expect(shouldPersistTopologyLayout('live:board:a:Topology', 'live:board:a:Topology')).toBe(
      true,
    );
    expect(shouldPersistTopologyLayout('live:board:a:Topology', 'live:board:b:Topology')).toBe(
      false,
    );
  });
});
