export type ManagerCurrentViewLoadOwnerToken =
  | { kind: 'ordinary'; token: number }
  | { kind: 'locate'; key: number };

export class ManagerCurrentViewLoadOwner {
  private owner: { kind: 'none' } | ManagerCurrentViewLoadOwnerToken = { kind: 'none' };
  private nextOrdinaryToken = 0;

  claimOrdinary(): ManagerCurrentViewLoadOwnerToken | null {
    if (this.owner.kind === 'locate') return null;
    this.nextOrdinaryToken += 1;
    this.owner = { kind: 'ordinary', token: this.nextOrdinaryToken };
    return this.owner;
  }

  claimLocate(key: number): ManagerCurrentViewLoadOwnerToken {
    this.owner = { kind: 'locate', key };
    return this.owner;
  }

  currentLocate(): ManagerCurrentViewLoadOwnerToken | null {
    return this.owner.kind === 'locate' ? this.owner : null;
  }

  releaseLocate(key?: number): void {
    if (
      this.owner.kind === 'locate' &&
      (key === undefined || this.owner.key === key)
    ) {
      this.owner = { kind: 'none' };
    }
  }

  isCurrent(owner: ManagerCurrentViewLoadOwnerToken): boolean {
    if (owner.kind === 'ordinary') {
      return this.owner.kind === 'ordinary' && this.owner.token === owner.token;
    }
    return this.owner.kind === 'locate' && this.owner.key === owner.key;
  }
}
