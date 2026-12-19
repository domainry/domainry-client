import { Folder2Icon, } from '@verdent/design/icons';
import clsx from 'clsx';

import type { ProjectRuntimeLocation } from './projectTaskTitleContext';

interface ProjectRuntimeIconProps {
  location: ProjectRuntimeLocation;
  className?: string;
}

export function ProjectRuntimeIcon({ location, className }: ProjectRuntimeIconProps) {
  const Icon =
    Folder2Icon;

  return <Icon className={clsx('size-4 shrink-0 text-black-clear-45-v2', className)} />;
}
