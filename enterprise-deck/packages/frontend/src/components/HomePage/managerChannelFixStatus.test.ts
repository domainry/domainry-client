import type { GatewayChannelRuntimeState } from '@verdent/shared';
import { describe, expect, it } from 'vitest';
import {
  getManagerChannelFixAction,
  getManagerChannelFixStatus,
} from './managerChannelFixStatus';

function runtimeState(
  status: GatewayChannelRuntimeState['status'],
  running: boolean,
): GatewayChannelRuntimeState {
  return {
    type: 'feishu',
    displayName: 'Feishu',
    status,
    running,
    accountId: 'manager-1',
    updatedAt: '2026-07-03T03:26:19.389Z',
    lastError: null,
  };
}

describe('getManagerChannelFixStatus', () => {
  it('does not show repair while a runtime channel is starting', () => {
    expect(getManagerChannelFixStatus(runtimeState('initial', true), 'initial')).toBeUndefined();
  });

  it('shows repair for runtime failure states', () => {
    expect(getManagerChannelFixStatus(runtimeState('disconnected', false), 'disconnected')).toBe(
      'disconnected',
    );
    expect(getManagerChannelFixStatus(runtimeState('needs_attention', false), 'needs_attention')).toBe(
      'needs_attention',
    );
  });

  it('does not fall back to bot health when runtime state is absent', () => {
    expect(getManagerChannelFixStatus(undefined, 'disconnected')).toBeUndefined();
  });

  it('routes needs-attention fixes through setup and transient disconnects through repair', () => {
    expect(getManagerChannelFixAction('needs_attention')).toBe('setup');
    expect(getManagerChannelFixAction('disconnected')).toBe('repair');
    expect(getManagerChannelFixAction('connected')).toBeUndefined();
    expect(getManagerChannelFixAction(undefined)).toBeUndefined();
  });
});
