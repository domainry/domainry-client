export interface UserScopedRequestSnapshot {
  generation: number;
  userId: string | null;
  isLoggedIn: boolean;
}

export function isCurrentUserScopedRequest(
  request: UserScopedRequestSnapshot,
  current: UserScopedRequestSnapshot,
): boolean {
  return (
    request.generation === current.generation &&
    request.userId === current.userId &&
    request.isLoggedIn === current.isLoggedIn
  );
}