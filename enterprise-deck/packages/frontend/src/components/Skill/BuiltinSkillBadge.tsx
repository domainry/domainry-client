import type { FC } from 'react';
import { SubtleBadge } from '../common/SubtleBadge';

export const BuiltinSkillBadge: FC<{ className?: string }> = ({ className }) => {
  return <SubtleBadge className={className}>Verdent</SubtleBadge>;
};
