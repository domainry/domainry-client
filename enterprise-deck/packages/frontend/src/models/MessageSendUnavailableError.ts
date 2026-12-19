/**
 * A message send was blocked by a recoverable Cloud connection interruption.
 * UI owners should keep the composer draft and avoid presenting the underlying
 * transport operation as a hard failure.
 */
export class MessageSendUnavailableError extends Error {
  constructor() {
    super('Cloud is reconnecting');
    this.name = 'MessageSendUnavailableError';
  }
}
