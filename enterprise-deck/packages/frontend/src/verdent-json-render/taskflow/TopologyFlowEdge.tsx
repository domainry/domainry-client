import { memo } from 'react';
import { BaseEdge, getSmoothStepPath, type EdgeProps } from '@xyflow/react';

import type { ReactFlowTopologyEdge } from './reactflow-topology';

export const TopologyFlowEdge = memo(function TopologyFlowEdge({
  id,
  sourceX,
  sourceY,
  targetX,
  targetY,
  sourcePosition,
  targetPosition,
  markerEnd,
  data,
}: EdgeProps<ReactFlowTopologyEdge>) {
  const [path] = getSmoothStepPath({
    sourceX,
    sourceY,
    targetX,
    targetY,
    sourcePosition,
    targetPosition,
    borderRadius: 18,
    offset: 20,
  });

  const isPrimary = data?.priority === 'primary';
  const stroke = data?.isActive
    ? 'var(--color-black-clear-45-v2)'
    : 'var(--color-black-clear-25-v2)';

  return (
    <>
      <BaseEdge
        id={`${id}-shadow`}
        path={path}
        style={{
          stroke,
          strokeWidth: isPrimary ? 3 : 2,
          opacity: isPrimary ? 0.05 : 0.02,
          strokeLinecap: 'round',
          strokeLinejoin: 'round',
        }}
      />
      <BaseEdge
        id={id}
        path={path}
        markerEnd={markerEnd}
        style={{
          stroke,
          strokeWidth: data?.isActive ? 1.6 : isPrimary ? 1.35 : 1.05,
          opacity: data?.isActive ? 0.58 : isPrimary ? 0.5 : 0.18,
          strokeLinecap: 'round',
          strokeLinejoin: 'round',
          strokeDasharray: data?.isActive ? '7 4' : isPrimary ? undefined : '4 6',
          animation: data?.isActive ? 'tf-topology-dash-flow 0.6s linear infinite' : undefined,
        }}
      />
    </>
  );
});
