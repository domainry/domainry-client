import type { FC } from 'react';
import { SubtleBadge } from '../common/SubtleBadge';

export const BuiltinSubagentBadge: FC<{ className?: string }> = ({ className }) => {
  return <SubtleBadge className={className}>Verdent</SubtleBadge>;
};
