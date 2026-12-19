import { execFile } from 'node:child_process';
import { promisify } from 'node:util';

const execFileAsync = promisify(execFile);
const COMMAND_MAX_BUFFER_BYTES = 1024 * 1024;
const COMMAND_TIMEOUT_MS = 1_000;

export async function findListeningPortsForProcessTree(
  rootPid: number,
  platform: NodeJS.Platform = process.platform,
): Promise<number[]> {
  if (!Number.isSafeInteger(rootPid) || rootPid <= 0) return [];
  if (platform === 'win32') return findWindowsListeningPorts(rootPid);
  if (platform !== 'darwin' && platform !== 'linux') return [];

  const processOutput = await runCommand('ps', ['-A', '-o', 'pid=,ppid=']);
  if (processOutput === null) return [];

  const processIds = collectProcessTreeIds(processOutput, rootPid);
  const lsofOutput = await runCommand('lsof', [
    '-nP',
    '-a',
    `-p${[...processIds].join(',')}`,
    '-iTCP',
    '-sTCP:LISTEN',
    '-Fn',
  ]);
  if (lsofOutput !== null) return parseLsofPorts(lsofOutput);
  if (platform !== 'linux') return [];

  const ssOutput = await runCommand('ss', ['-ltnpH']);
  return ssOutput === null ? [] : parseSsPorts(ssOutput, processIds);
}

async function findWindowsListeningPorts(rootPid: number): Promise<number[]> {
  const script = `
$rootPid = ${rootPid}
$processes = Get-CimInstance Win32_Process | Select-Object ProcessId, ParentProcessId
$ids = [System.Collections.Generic.HashSet[uint32]]::new()
[void]$ids.Add([uint32]$rootPid)
do {
  $changed = $false
  foreach ($process in $processes) {
    if ($ids.Contains([uint32]$process.ParentProcessId) -and $ids.Add([uint32]$process.ProcessId)) {
      $changed = $true
    }
  }
} while ($changed)
Get-NetTCPConnection -State Listen -ErrorAction SilentlyContinue |
  Where-Object { $ids.Contains([uint32]$_.OwningProcess) } |
  Select-Object -ExpandProperty LocalPort -Unique
`.trim();
  const output = await runCommand('powershell.exe', [
    '-NoProfile',
    '-NonInteractive',
    '-Command',
    script,
  ]);
  return output === null ? [] : parseNumericPorts(output);
}

async function runCommand(command: string, args: string[]): Promise<string | null> {
  try {
    const result = await execFileAsync(command, args, {
      encoding: 'utf8',
      maxBuffer: COMMAND_MAX_BUFFER_BYTES,
      timeout: COMMAND_TIMEOUT_MS,
      windowsHide: true,
    });
    return result.stdout;
  } catch {
    return null;
  }
}

function collectProcessTreeIds(processOutput: string, rootPid: number): Set<number> {
  const childIdsByParent = new Map<number, number[]>();
  for (const line of processOutput.split('\n')) {
    const match = line.match(/^\s*(\d+)\s+(\d+)\s*$/);
    if (!match) continue;
    const pid = Number(match[1]);
    const parentPid = Number(match[2]);
    const children = childIdsByParent.get(parentPid) ?? [];
    children.push(pid);
    childIdsByParent.set(parentPid, children);
  }

  const processIds = new Set<number>([rootPid]);
  const pending = [rootPid];
  while (pending.length > 0) {
    const parentPid = pending.pop();
    if (parentPid === undefined) break;
    for (const childPid of childIdsByParent.get(parentPid) ?? []) {
      if (processIds.has(childPid)) continue;
      processIds.add(childPid);
      pending.push(childPid);
    }
  }
  return processIds;
}

function parseLsofPorts(output: string): number[] {
  return uniquePorts(
    output
      .split('\n')
      .filter(line => line.startsWith('n'))
      .map(line => extractEndpointPort(line.slice(1))),
  );
}

function parseSsPorts(output: string, processIds: ReadonlySet<number>): number[] {
  const ports: Array<number | null> = [];
  for (const line of output.split('\n')) {
    if (![...processIds].some(pid => line.includes(`pid=${pid},`) || line.includes(`pid=${pid})`))) {
      continue;
    }
    const columns = line.trim().split(/\s+/);
    ports.push(extractEndpointPort(columns[3] ?? ''));
  }
  return uniquePorts(ports);
}

function parseNumericPorts(output: string): number[] {
  return uniquePorts(output.split(/\s+/).map(value => Number(value)));
}

function extractEndpointPort(endpoint: string): number | null {
  const match = endpoint.match(/:(\d+)$/);
  return match ? Number(match[1]) : null;
}

function uniquePorts(values: Iterable<number | null>): number[] {
  return [
    ...new Set(
      [...values].filter(
        (value): value is number =>
          value !== null && Number.isInteger(value) && value > 0 && value <= 65535,
      ),
    ),
  ];
}
