export type { MessageDescriptor as ShellCommandMessageDescriptor } from '@lingui/core';
export type { ShellActivityAction } from './core/actions';
export { classifyShellActions } from './core/actions';
export { explainShellCommand, explainShellCommandActivity } from './core/explain';
export type {
  ShellCommandExplanationDescriptor,
  ShellCommandExplanationKey,
} from './core/types';
export { formatShellCommandExplanation, toShellCommandMessage } from './i18n/messages';
