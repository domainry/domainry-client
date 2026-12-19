import { t } from '@lingui/core/macro';
import clsx from 'clsx';
import { X } from 'lucide-react';
import { observer } from 'mobx-react-lite';
import { useCallback, useMemo, useState } from 'react';
import { ProjectModel } from '../../models/ProjectModel';
import { SessionModel } from '../../models/SessionModel';
import { ipcService } from '../../services/IPCService';
import { TextEllipsis } from '../TextEllipsis';
import { toastController } from '../Toast';
import { SessionTagIcons } from './SessionTagIcons';

export interface SessionTagBadgeProps {
  session: SessionModel;
  project: ProjectModel;
  className?: string;
}

/**
 * Badge showing stacked tag icons + tag names joined by "/".
 * Hover reveals an X button to remove all tags from the session.
 * Reuses SessionTagIcons for the icon display.
 * Returns null when the session has no tags.
 */
export const SessionTagBadge = observer(({ session, project, className }: SessionTagBadgeProps) => {
  const [isHovered, setIsHovered] = useState(false);

  const tags = useMemo(() => {
    const sessionTagIdSet = new Set(session.tagIds);
    return project.tagModel.tags.filter(t => sessionTagIdSet.has(t.id));
  }, [session.tagIds, project.tagModel.tags]);

  const handleRemoveAllTags = useCallback(
    async (e: React.MouseEvent) => {
      e.stopPropagation();
      const tagIds = session.tagIds;
      if (tagIds.length === 0) return;
      await ipcService.sessions.removeTags(session.id, tagIds);
      toastController.success({ title: t`Removed all tags` });
    },
    [session],
  );

  if (tags.length === 0) {
    return null;
  }

  const tagNamesText = tags.map(t => t.name).join('/');

  return (
    <div
      className={clsx(
        'flex items-center gap-1 px-1.5 py-0.5 rounded bg-clear-50 max-w-[100px] cursor-pointer',
        className,
      )}
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
    >
      <SessionTagIcons session={session} project={project} />
      <TextEllipsis className='text-[12px] leading-[18px] text-clear-600'>
        {tagNamesText}
      </TextEllipsis>
      {isHovered && (
        <button
          className='flex-shrink-0 flex items-center justify-center rounded hover:bg-clear-100 text-clear-500 hover:text-clear-800'
          onClick={handleRemoveAllTags}
        >
          <X size={12} />
        </button>
      )}
    </div>
  );
});
