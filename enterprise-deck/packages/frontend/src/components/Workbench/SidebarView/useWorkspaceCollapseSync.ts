import { type Dispatch, type SetStateAction, useEffect, useRef } from 'react';
import type { ListView } from './ProjectsSectionModel';

export function useWorkspaceCollapseSync(
  globalCollapsed: boolean,
  listView: ListView,
  setCollapsed: Dispatch<SetStateAction<boolean>>,
) {
  const prevGlobalCollapsedRef = useRef(globalCollapsed);
  useEffect(() => {
    if (prevGlobalCollapsedRef.current === globalCollapsed) return;
    prevGlobalCollapsedRef.current = globalCollapsed;
    setCollapsed(globalCollapsed);
  }, [globalCollapsed, setCollapsed]);

  const prevListViewRef = useRef(listView);
  useEffect(() => {
    if (prevListViewRef.current === listView) return;
    prevListViewRef.current = listView;
    setCollapsed(listView === 'collapse');
  }, [listView, setCollapsed]);

}
