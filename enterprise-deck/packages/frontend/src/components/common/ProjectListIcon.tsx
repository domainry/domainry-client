import {
  Document3Icon,
  Folder2Icon,
  RepositoryIcon,
} from '@verdent/design/icons';
import clsx from 'clsx';
import type { ProjectSourceKind } from '@/models/projectSource';

interface ProjectListIconProps {
  sourceKind: ProjectSourceKind;
  projectType?: string;
  workspaceType?: string;
  className?: string;
}

export function ProjectListIcon({
  sourceKind,
  projectType,
  workspaceType,
  className,
}: ProjectListIconProps) {
  const sharedClassName = clsx(
    'size-4 shrink-0 text-black-clear-45-v2',
    className,
  );

  if (projectType === 'remote') {
    return <RepositoryIcon className={sharedClassName} />;
  }
  if (workspaceType === 'base') {
    return <Folder2Icon className={sharedClassName} />;
  }
  return <Document3Icon className={sharedClassName} />;
}
