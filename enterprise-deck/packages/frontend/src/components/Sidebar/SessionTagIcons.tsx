import { TagsIcon } from '@verdent/design/icons';
import { observer } from 'mobx-react-lite';
import { useMemo } from 'react';
import { ProjectModel } from '../../models/ProjectModel';
import { SessionModel } from '../../models/SessionModel';

export interface SessionTagIconsProps {
  session: SessionModel;
  project: ProjectModel;
}

/**
 * Display stacked tag icons for a session (max 3).
 * Tags follow the order from project.tagModel.tags (respects drag-and-drop orderIndex).
 * Reactivity: auto-updates when tag order changes or session tag bindings change (both are MobX observables).
 */
export const SessionTagIcons = observer(({ session, project }: SessionTagIconsProps) => {
  const tags = useMemo(() => {
    const sessionTagIdSet = new Set(session.tagIds);
    // Use project.tagModel.tags order (sorted by orderIndex from backend)
    return project.tagModel.tags.filter(t => sessionTagIdSet.has(t.id)).slice(0, 3);
  }, [session.tagIds, project.tagModel.tags]);

  if (tags.length === 0) {
    return null;
  }

  return (
    <div className='flex shrink-0 items-center justify-center size-[18px]'>
      <TagsIcon size='s' colors={tags.map(t => t.color)} />
    </div>
  );
});
