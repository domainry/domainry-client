import type { DomCommitPayload } from '../../types';
import type { BuildDomCommitPayloadInput, BuildWindowShiftPayloadInput } from './types';

export function buildDomCommitPayload(input: BuildDomCommitPayloadInput): DomCommitPayload {
  const { command } = input.intent;
  const offsetTop = input.computeOffsetTop(input.renderWindow.start);

  const payload: DomCommitPayload = {
    kind: 'scroll',
    offsetTop,
    guardFrames: command.guardFrames,
    reason: command.reason,
  };

  if (command.kind === 'absolute') {
    payload.scrollTop = command.scrollTop;
  } else {
    payload.deltaScrollTop = command.deltaScrollTop;
  }

  return payload;
}

export function buildWindowShiftPayload(input: BuildWindowShiftPayloadInput): DomCommitPayload {
  return {
    kind: 'window-shift',
    offsetTop: input.computeOffsetTop(input.renderWindow.start),
  };
}
