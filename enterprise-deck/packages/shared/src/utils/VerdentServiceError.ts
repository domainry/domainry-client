export type LineConnectErrorCode =
  | 'LINE_CONNECT_INVALID_REQUEST'
  | 'LINE_CHANNEL_ACCESS_TOKEN_INVALID'
  | 'LINE_CHANNEL_ACCESS_DENIED'
  | 'LINE_BOT_ALREADY_CONNECTED'
  | 'LINE_API_UNAVAILABLE'
  | 'LINE_CONNECT_FAILED';

export type VerdentErrorCode =
  | 'unauthorized'
  | 'featureDisabled'
  | 'requestFailed'
  | 'unknown'
  | 'notFound'
  | 'agentBusy'
  | 'projectNotFound'
  | 'gitConflict'
  | 'gitDiverged'
  | 'gitUncommittedChanges'
  | 'gitUnknownError'
  | LineConnectErrorCode;

export class VerdentServiceError extends Error {
  public errorCode: VerdentErrorCode;

  static isVerdentServiceError(error: unknown): error is VerdentServiceError {
    return (error as VerdentServiceError)?.name === 'VerdentServiceError';
  }

  constructor(errorCode: VerdentErrorCode, message?: string) {
    super(message || errorCode);
    this.name = 'VerdentServiceError';
    this.errorCode = errorCode;
  }
}
