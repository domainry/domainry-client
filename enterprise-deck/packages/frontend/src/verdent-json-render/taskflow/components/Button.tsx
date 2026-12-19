import type { ComponentRenderProps } from '../../react';
import React from 'react';

import type { ButtonProps } from '../catalog';

import { Button as DesignButton } from '@verdent/design/v2';
import { getTaskFlowScriptIssue } from '../../../components/HomePage/taskFlowScripts';
import { useTaskflowScriptClickHandler, wrapWithTaskflowTooltip } from './taskflowScript';

const VARIANT_MAP: Record<string, 'brand' | 'primary' | 'secondary' | 'danger'> = {
  primary: 'primary',
  secondary: 'secondary',
  ghost: 'secondary',
  danger: 'danger',
};

export function Button({ element }: ComponentRenderProps<ButtonProps>) {
  const {
    label,
    metadata,
    disabled,
    variant = 'secondary',
    size = 'sm',
    style: customStyle,
    className: customClassName,
  } = element.props ?? { label: '' };
  const handleClick = useTaskflowScriptClickHandler();
  const scriptIssue = metadata ? getTaskFlowScriptIssue(metadata) : null;
  const isDisabled = disabled || !!scriptIssue;
  const isInteractive = !!metadata && !isDisabled;
  const designVariant = VARIANT_MAP[variant] ?? 'secondary';

  const buttonElement = (
    <DesignButton
      variant={designVariant}
      size='xs'
      isDisabled={isDisabled}
      onPress={isInteractive ? () => handleClick(metadata) : undefined}
      className={customClassName}
      style={customStyle as React.CSSProperties | undefined}
    >
      {label}
    </DesignButton>
  );

  return wrapWithTaskflowTooltip(buttonElement, metadata);
}
