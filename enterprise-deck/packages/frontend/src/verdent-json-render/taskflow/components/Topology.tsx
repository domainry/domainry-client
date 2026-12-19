import { lazy, Suspense } from 'react';

import type { ComponentRenderProps } from '../../react';

import type { TopologyProps } from '../catalog';

import { safeChildren } from './shared';

// Lazy-load the @xyflow/react + dagre + svg-pan-zoom stack only when a Topology
// element is actually rendered. Keeps the heavy `vendor-flow` chunk out of the
// first-paint bundle for users who never view a topology diagram.
const LazyTaskFlowTopologyRenderer = lazy(() =>
  import('../TaskFlowTopologyRenderer').then(m => ({ default: m.TaskFlowTopologyRenderer })),
);

export function Topology({
  element,
  elementKey,
  spec,
  children,
}: ComponentRenderProps<TopologyProps>) {
  return (
    <Suspense fallback={null}>
      <LazyTaskFlowTopologyRenderer element={element} elementKey={elementKey} spec={spec}>
        {safeChildren(children)}
      </LazyTaskFlowTopologyRenderer>
    </Suspense>
  );
}
