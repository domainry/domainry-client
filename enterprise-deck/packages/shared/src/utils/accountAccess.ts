const INTERNAL_EMAIL_SUFFIX = '@codeck.ai';

export function isInternalEmail(email: string | null | undefined): boolean {
  return !!email && email.trim().toLowerCase().endsWith(INTERNAL_EMAIL_SUFFIX);
}
