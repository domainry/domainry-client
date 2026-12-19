// Blur and modal teardown can overlap. A completed write only acknowledges
// the exact text it sent, even when the user has already edited it again.
export class ProjectRuleDraft {
  private pending = Promise.resolve();
  private saved: string;
  constructor(
    public text: string,
    private write: (text: string, previous: string) => Promise<void>,
  ) {
    this.saved = text;
  }

  save() {
    const snapshot = this.text;
    const attempt = this.pending.then(async () => {
      if (snapshot === this.saved) return;
      await this.write(snapshot, this.saved);
      this.saved = snapshot;
    });
    this.pending = attempt.catch(() => {});
    return attempt;
  }
}
