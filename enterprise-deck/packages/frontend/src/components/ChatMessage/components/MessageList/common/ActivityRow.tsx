import styled from '@emotion/styled';
import { cn } from '@verdent/design/v2';
import React from 'react';

interface ActivityRowProps extends React.HTMLAttributes<HTMLDivElement> {
  normalizeChildPadding?: boolean;
}

const ActivityRowContainer = styled.div<{ $normalizeChildPadding: boolean }>`
  ${({ $normalizeChildPadding }) =>
    $normalizeChildPadding
      ? `
        > * {
          --tool-row-block-padding: 0px;
        }

        > [data-tool-id] {
          --tool-row-block-padding: 0px;
        }
      `
      : ''}

  &:has(> [data-tool-id]:empty) {
    display: none;
  }
`;

export const ActivityRow = React.forwardRef<HTMLDivElement, ActivityRowProps>(
  ({ className, normalizeChildPadding = false, style, ...props }, ref) => (
    <ActivityRowContainer
      {...props}
      ref={ref}
      data-activity-row
      $normalizeChildPadding={normalizeChildPadding}
      className={cn('activity-row empty:hidden', className)}
      style={{
        paddingBlock: 'var(--tool-row-block-padding, 4px)',
        ...style,
      }}
    />
  ),
);

ActivityRow.displayName = 'ActivityRow';
