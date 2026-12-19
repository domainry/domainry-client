let activeTeamId = '0';

export function getActiveTeamId(): string {
  return activeTeamId;
}

export function setActiveTeamId(teamId: string | undefined): void {
  activeTeamId = teamId || '0';
}
