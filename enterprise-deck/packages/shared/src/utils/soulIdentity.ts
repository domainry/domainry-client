const IDENTITY_HEADING = '## Identity';
const LEGACY_IDENTITY_HEADING = 'SOUL.md - Who You Are';
const NAME_PREFIX = '- Name:';

function splitLines(content: string): string[] {
  return content.split(/\r?\n/);
}

function findIdentitySectionRange(lines: string[]): { start: number; end: number } | null {
  let start = lines.findIndex(line => line.trim() === IDENTITY_HEADING);
  if (start === -1) {
    start = lines.findIndex(line => line.trim() === LEGACY_IDENTITY_HEADING);
  }
  if (start === -1) {
    return null;
  }

  let end = lines.length;
  for (let i = start + 1; i < lines.length; i += 1) {
    const line = lines[i].trim();
    if (/^##\s+/.test(line) || line === LEGACY_IDENTITY_HEADING) {
      end = i;
      break;
    }
  }

  return { start, end };
}

export function parseRoleNameFromSoul(content: string): string | undefined {
  const lines = splitLines(content);
  const range = findIdentitySectionRange(lines);
  if (!range) {
    return undefined;
  }

  for (let i = range.start + 1; i < range.end; i += 1) {
    const line = lines[i].trim();
    if (!line.startsWith(NAME_PREFIX)) {
      continue;
    }

    const name = line.slice(NAME_PREFIX.length).trim();
    return name || undefined;
  }

  return undefined;
}

export function upsertRoleNameInSoul(content: string, roleName: string): string {
  const normalizedRoleName = roleName.trim();
  const lines = splitLines(content);
  const range = findIdentitySectionRange(lines);

  if (!range) {
    const prefix = content.trim().length > 0 ? `${content.replace(/\s*$/, '')}\n\n` : '';
    return `${prefix}${IDENTITY_HEADING}\n\n${NAME_PREFIX} ${normalizedRoleName}\n`;
  }

  const nextLines = [...lines];
  for (let i = range.start + 1; i < range.end; i += 1) {
    if (nextLines[i].trim().startsWith(NAME_PREFIX)) {
      nextLines[i] = `${NAME_PREFIX} ${normalizedRoleName}`;
      return nextLines.join('\n');
    }
  }

  nextLines.splice(range.start + 1, 0, '', `${NAME_PREFIX} ${normalizedRoleName}`);
  return nextLines.join('\n');
}

export function removeRoleNameFromSoul(content: string): string {
  const lines = splitLines(content);
  const range = findIdentitySectionRange(lines);
  if (!range) {
    return content;
  }

  const nextLines = [...lines];
  for (let i = range.start + 1; i < range.end; i += 1) {
    if (!nextLines[i].trim().startsWith(NAME_PREFIX)) {
      continue;
    }

    nextLines.splice(i, 1);
    if (nextLines[i] === '' && nextLines[i - 1] === '') {
      nextLines.splice(i, 1);
    }
    return nextLines.join('\n');
  }

  return content;
}
