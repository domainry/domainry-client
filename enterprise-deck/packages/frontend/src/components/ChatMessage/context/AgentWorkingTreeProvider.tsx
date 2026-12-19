import type { AgentWorkingTreeData } from '@verdent/shared';
import React, { useMemo } from 'react';
import { AgentWorkingTreeContext, type AgentWorkingTreeScene } from './AgentWorkingTreeContext';

export const AgentWorkingTreeProvider = ({
  scene,
  tree,
  children,
}: {
  scene: AgentWorkingTreeScene;
  tree?: AgentWorkingTreeData | null;
  children: React.ReactNode;
}) => {
  // Stabilize context value to prevent propagateContextChange_eager on every parent render.
  // `tree` is a MobX observable with a stable reference; consumers that are `observer` will
  // still track fine. Only recreate the value when `scene` or `tree` reference changes.
  const value = useMemo(() => ({ scene, tree: tree ?? null }), [scene, tree]);
  return (
    <AgentWorkingTreeContext.Provider value={value}>{children}</AgentWorkingTreeContext.Provider>
  );
};
