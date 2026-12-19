import { ExecOptions, exec, execFile, ExecFileOptions } from 'child_process';
import { promisify } from 'util';

const execAsync = promisify(exec);
const execFileAsync = promisify(execFile);

// Wrapper for execAsync that includes enhanced PATH
export async function execWithShellPath(
  command: string,
  options?: ExecOptions,
): Promise<{ stdout: string; stderr: string }> {
  const result = await execAsync(command, {
    ...options,
    env: {
      ...process.env,
      ...options?.env,
    },
  });

  return {
    stdout: result.stdout.toString(),
    stderr: result.stderr.toString(),
  };
}

export async function execFileWithShellPath(
  file: string,
  args: string[],
  options?: ExecFileOptions,
): Promise<{ stdout: string; stderr: string }> {
  const result = await execFileAsync(file, args, {
    ...options,
    env: {
      ...process.env,
      ...options?.env,
    },
  });

  return {
    stdout: result.stdout?.toString() ?? '',
    stderr: result.stderr?.toString() ?? '',
  };
}
