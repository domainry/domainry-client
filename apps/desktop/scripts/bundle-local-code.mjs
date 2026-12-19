import { execFileSync, spawn } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { chmodSync, copyFileSync, mkdirSync, renameSync, rmSync } from 'node:fs';
import { isAbsolute, join } from 'node:path';
import { createInterface } from 'node:readline';
import { fileURLToPath } from 'node:url';

const host = execFileSync('rustc', ['-vV'], { encoding: 'utf8' }).match(/^host: (\S+)/m)?.[1];
if (!host) throw Error('Cannot determine the native Rust target');

async function buildCode() {
  const cargo = spawn('cargo', [
    'build', '--locked', '--release', '-p', 'goose-cli', '--bin', 'goose',
    '--no-default-features', '--features', 'rustls-tls,otel,acp-http',
    '--message-format=json-render-diagnostics',
  ], { cwd: new URL('../../../../praxis-code/', import.meta.url), stdio: ['ignore', 'pipe', 'inherit'] });
  let executable;
  const lines = createInterface({ input: cargo.stdout });
  lines.on('line', line => {
    const message = JSON.parse(line);
    if (message.reason === 'compiler-artifact' && message.target.name === 'goose' && message.executable)
      executable = message.executable;
  });
  const status = await new Promise((resolve, reject) => {
    cargo.once('error', reject);
    cargo.once('close', resolve);
  });
  if (status !== 0 || !executable) throw Error('Praxis Code build failed');
  return executable;
}

const source = process.env.PRAXIS_LOCAL_CODE_BIN ?? await buildCode();
if (!isAbsolute(source)) throw Error('PRAXIS_LOCAL_CODE_BIN must be absolute');
const help = execFileSync(source, ['local-serve', '--help'], { encoding: 'utf8', timeout: 15000, windowsHide: true });
for (const flag of ['--port', '--token-file', '--data-dir', '--tenant-id', '--user-id', '--device-id']) {
  if (!help.includes(flag + ' ')) throw Error('Incompatible Praxis Code, missing local-serve ' + flag);
}

const directory = fileURLToPath(new URL('../src-tauri/binaries/', import.meta.url));
mkdirSync(directory, { recursive: true });
const destination = join(directory, 'praxis-code-' + host + (process.platform === 'win32' ? '.exe' : ''));
const temp = destination + '.' + randomUUID();
try {
  copyFileSync(source, temp);
  chmodSync(temp, 0o755);
  renameSync(temp, destination);
  console.log('Staged Praxis Code at', destination);
} finally {
  rmSync(temp, { force: true });
}
