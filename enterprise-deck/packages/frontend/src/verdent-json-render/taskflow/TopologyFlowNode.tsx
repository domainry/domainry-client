import { Handle, Position, type NodeProps } from '@xyflow/react';
import type { ReactNode } from 'react';
import { memo } from 'react';

import type { ReactFlowTopologyNode } from './reactflow-topology';

export const TopologyFlowNode = memo(function TopologyFlowNode({
  data,
}: NodeProps<ReactFlowTopologyNode>) {
  return (
    <div
      className='relative pointer-events-auto'
      style={data.nodeWidth !== undefined ? { width: data.nodeWidth } : undefined}
    >
      <Handle type='target' position={Position.Top} className='!opacity-0 !pointer-events-none' />
      <div className='pointer-events-auto'>{data.content as ReactNode}</div>
      <Handle
        type='source'
        position={Position.Bottom}
        className='!opacity-0 !pointer-events-none'
      />
    </div>
  );
});
