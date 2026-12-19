import { diffLines as diffLinesLib } from 'diff';

export function diffLines(oldStr: string, newStr: string) {
  const changes = diffLinesLib(oldStr, newStr);

  const added: string[] = [];
  const removed: string[] = [];

  for (const change of changes) {
    if (change.added) {
      const lines = change.value.replace(/\r\n/g, '\n').replace(/\r/g, '\n').split('\n');
      // diff lib includes trailing empty string from final newline
      if (lines.length > 0 && lines[lines.length - 1] === '') lines.pop();
      added.push(...lines);
    } else if (change.removed) {
      const lines = change.value.replace(/\r\n/g, '\n').replace(/\r/g, '\n').split('\n');
      if (lines.length > 0 && lines[lines.length - 1] === '') lines.pop();
      removed.push(...lines);
    }
  }

  return { added, removed };
}
