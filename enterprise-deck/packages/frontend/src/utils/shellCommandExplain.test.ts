import type { MessageDescriptor } from '@lingui/core';
import { describe, expect, it } from 'vitest';

import { classifyShellActions } from './shellCommandExplain/core/actions';
import {
  explainShellCommand,
  explainShellCommandActivity,
} from './shellCommandExplain/core/explain';
import { tokenizeShellCommand } from './shellCommandExplain/core/tokenize';
import { formatShellCommandExplanation, toShellCommandMessage } from './shellCommandExplain/i18n/messages';

function expectExplanation(command: string, key: ReturnType<typeof explainShellCommand>['key']) {
  const result = explainShellCommand(command);
  expect(result.key).toBe(key);
  expect(result.fallbackCommand).toBe(command.trim());
  return result;
}

const testI18n = {
  _(descriptor: MessageDescriptor) {
    let text = descriptor.message ?? '';
    const values = descriptor.values as Record<string, string | number> | undefined;
    for (const [key, value] of Object.entries(values ?? {})) {
      text = text.replaceAll(`{${key}}`, String(value));
    }
    return text;
  },
};

describe('explainShellCommand', () => {
  it('explains package manager scripts without rendering localized text', () => {
    const result = expectExplanation('pnpm run typecheck', 'packageManager.runScript');

    expect(result.values).toEqual({ manager: 'pnpm', script: 'typecheck' });
    expect(result.confidence).toBeGreaterThan(0.9);
  });

  it('explains package manager dependency operations', () => {
    expect(expectExplanation('pnpm add react', 'packageManager.addPackage').values).toEqual({ manager: 'pnpm', packageName: 'react' });
    expect(expectExplanation('npm uninstall lodash', 'packageManager.removePackage').values).toEqual({ manager: 'npm', packageName: 'lodash' });
    expect(expectExplanation('yarn outdated', 'packageManager.outdated').values).toEqual({ manager: 'yarn' });
    expect(expectExplanation('bun why react', 'packageManager.checkWhy').values).toEqual({ manager: 'bun', packageName: 'react' });
  });

  it('explains package manager shorthand scripts', () => {
    const result = expectExplanation('yarn build', 'packageManager.runScript');

    expect(result.values).toEqual({ manager: 'yarn', script: 'build' });
  });

  it('recognizes package manager commands after global options', () => {
    expectExplanation('pnpm --filter frontend typecheck', 'packageManager.runScript');
    const execResult = expectExplanation('pnpm --dir packages/frontend exec vitest run src/utils/tools.test.ts', 'packageManager.exec');

    expect(execResult.values).toEqual({ manager: 'pnpm', command: 'vitest' });
  });

  it('explains git commands', () => {
    const result = expectExplanation('git status --short', 'git.status');

    expect(result.values).toEqual({});
    expectExplanation('git reset --hard HEAD', 'git.reset');
    expectExplanation('git restore src/index.ts', 'git.restore');
    expectExplanation('git clean -fd', 'git.clean');
    expectExplanation('git push origin main', 'git.push');
    expectExplanation('git pull --rebase', 'git.pull');
    expectExplanation('git fetch origin', 'git.fetch');
    expectExplanation('git rebase main', 'git.rebase');
    expectExplanation('git merge feature', 'git.merge');
    expectExplanation('git cherry-pick abc123', 'git.cherryPick');
  });

  it('explains destructive commands explicitly', () => {
    expect(expectExplanation('rm -rf dist', 'filesystem.remove').values).toEqual({ target: 'dist' });
    expectExplanation('kill -9 1234', 'process.terminate');
    expectExplanation('pkill node', 'process.terminate');
    expectExplanation('docker rm container-id', 'devCli.dockerRemove');
    expectExplanation('docker system prune -f', 'devCli.dockerPrune');
  });

  it('explains filesystem commands with quoted targets', () => {
    const result = expectExplanation('mkdir "folder with space"', 'filesystem.createDirectory');

    expect(result.values).toEqual({ target: 'folder with space' });
  });

  it('explains ls detail and hidden-file flags', () => {
    const listResult = expectExplanation('ls', 'filesystem.list');
    const detailedResult = expectExplanation('ls -al /workspace/verdent', 'filesystem.listHiddenDetailed');

    expect(listResult.values).toEqual({ target: 'the current directory' });
    expect(formatShellCommandExplanation(listResult, testI18n)).toBe('View all files and directories inside the current directory.');
    expect(detailedResult.values).toEqual({ target: '/workspace/verdent' });
    expect(formatShellCommandExplanation(detailedResult, testI18n)).toBe('View all files inside /workspace/verdent, including hidden files, and display detailed information.');
  });

  it('explains cat grep wc pipeline combinations', () => {
    const result = expectExplanation('cat access.log | grep 500 | wc -l', 'pipeline.catGrepCountLines');

    expect(result.values).toEqual({ file: 'access.log', pattern: '500' });
  });

  it('explains find xargs pipeline combinations', () => {
    const result = expectExplanation('find . -name "*.ts" | xargs wc -l', 'pipeline.findXargs');

    expect(result.values).toEqual({ root: '.', pattern: '*.ts', targetCommand: 'wc -l' });
  });

  it('explains generic pipelines by composing each command', () => {
    const result = expectExplanation('npm install 2>&1 | tail -5', 'chain.sequence');

    expect(result.values).toEqual({ commandCount: 2 });
    expect(formatShellCommandExplanation(result, testI18n)).toBe('Install dependencies with npm, then show the end of output.');
  });

  it('explains search patterns and targets', () => {
    expect(expectExplanation('grep -r TODO src', 'search.grepInTarget').values).toEqual({ pattern: 'TODO', target: 'src' });
    expect(expectExplanation('rg -n "foo" packages/frontend', 'search.grepInTarget').values).toEqual({ pattern: 'foo', target: 'packages/frontend' });
    expect(expectExplanation('rg TODO', 'search.grep').values).toEqual({ pattern: 'TODO' });
  });

  it('explains project file discovery without exposing shell syntax', () => {
    const result = expectExplanation(
      "rg --files -g 'AGENTS.md' -g 'package.json'",
      'search.listProjectFiles',
    );

    expect(result.values).toEqual({});
    expect(formatShellCommandExplanation(result, testI18n)).toBe('Find project files.');
  });

  it('omits directory setup from activity summaries', () => {
    const gitStatus = explainShellCommandActivity(
      "cd '/Users/yz/Desktop/产品化/plan' && git status --short",
    );
    const projectFiles = explainShellCommandActivity(
      "cd '/Users/yz/Desktop/产品化/plan' && pwd && rg --files -g 'AGENTS.md' -g 'package.json'",
    );

    expect(formatShellCommandExplanation(gitStatus, testI18n)).toBe(
      'Show the current Git status.',
    );
    expect(formatShellCommandExplanation(projectFiles, testI18n)).toBe(
      'Find project files.',
    );
  });

  it('explains command chains by composing each segment', () => {
    const result = expectExplanation('pnpm install && pnpm test', 'chain.sequence');

    expect(result.values).toEqual({ commandCount: 2 });
    expect(formatShellCommandExplanation(result, testI18n)).toBe('Install dependencies with pnpm, then run tests with pnpm.');
  });

  it('explains chained commands instead of only counting separators', () => {
    const result = expectExplanation('cd /tmp && verdent-manager project list', 'chain.sequence');

    expect(result.values).toEqual({ commandCount: 2 });
    expect(formatShellCommandExplanation(result, testI18n)).toBe('Change directory to /tmp, then list Verdent projects.');
  });

  it('preserves fallback branch semantics in command chain summaries', () => {
    const result = expectExplanation('verdent-manager task recent --limit 5 2>/dev/null || echo NO_TASKS', 'chain.sequence');

    expect(result.values).toEqual({ commandCount: 2 });
    expect(formatShellCommandExplanation(result, testI18n)).toBe('List Verdent tasks using recent, or if that fails, run echo.');
  });

  it('explains cd install tail chains segment by segment', () => {
    const result = expectExplanation(
      'cd /Users/freya/.verdent/verdent-projects/fivem-pcfivem-discord-oauth2-5 && npm install 2>&1 | tail -5',
      'chain.sequence',
    );

    expect(result.values).toEqual({ commandCount: 3 });
    expect(formatShellCommandExplanation(result, testI18n)).toBe(
      'Change directory to /Users/freya/.verdent/verdent-projects/fivem-pcfivem-discord-oauth2-5, then install dependencies with npm, then show the end of output.',
    );
  });

  it('summarizes multi-line scripts without exposing the script body', () => {
    const result = expectExplanation('cd /tmp\necho hello', 'generic.runMultiLineScript');

    expect(result.values).toEqual({});
  });

  it('explains Windows directory commands', () => {
    const result = expectExplanation('dir /s /b "C:\\node.exe" 2>nul', 'windows.listDirectory');

    expect(result.values).toEqual({ target: '/s, /b, C:\\node.exe' });
  });

  it('explains PowerShell commands case-insensitively', () => {
    const childItemResult = expectExplanation('get-childitem C:\\temp', 'windows.powershell');

    expect(tokenizeShellCommand('get-childitem C:\\temp').map((token) => token.value)).toEqual(['get-childitem', 'C:\\temp']);
    expect(childItemResult.fallbackCommand).toBe('get-childitem C:\\temp');
    expectExplanation('select-string pattern file.txt', 'windows.powershell');
  });

  it('explains interpreter and infra commands coarsely', () => {
    expectExplanation('python3 -c "print(1)"', 'devCli.interpreter');
    expectExplanation('docker ps', 'devCli.docker');
    expectExplanation('kubectl get pods', 'devCli.kubernetes');
  });

  it('explains download and non-download network commands separately', () => {
    const fallbackResult = expectExplanation('curl https://example.com/file.zip', 'network.request');
    const outputDownloadResult = expectExplanation('curl -O https://example.com/file.zip', 'network.download');
    const wgetDownloadResult = expectExplanation('wget https://example.com/file.zip', 'network.download');
    const postResult = expectExplanation('curl -X POST -d "name=test" https://api.example.com/items', 'network.sendRequest');
    const headResult = expectExplanation('curl -I https://example.com/status', 'network.fetchHeaders');

    expect(fallbackResult.values).toEqual({ url: 'https://example.com/file.zip' });
    expect(outputDownloadResult.values).toEqual({ url: 'https://example.com/file.zip' });
    expect(wgetDownloadResult.values).toEqual({ url: 'https://example.com/file.zip' });
    expect(postResult.values).toEqual({ url: 'https://api.example.com/items' });
    expect(headResult.values).toEqual({ url: 'https://example.com/status' });
  });

  it('does not expose Verdent manager message text in summaries', () => {
    const result = expectExplanation(
      'verdent-manager message send --task-id task-1 --message "please keep this message short enough for the tool header layout"',
      'verdentManager.messageSend',
    );
    const message = toShellCommandMessage(result);

    expect(result.values).toEqual({});
    expect(message).toEqual({
      id: 'shell.commandExplain.verdentManager.messageSend',
      message: 'Send message to a Verdent task.',
      values: {},
    });
  });

  it('detects tar extract mode flags without treating --exclude as extract', () => {
    expectExplanation('tar -xzf app.tar.gz', 'archive.extract');
    expectExplanation('tar --exclude node_modules -czf app.tar.gz .', 'archive.compress');
  });

  it('explains verdent-manager project list commands', () => {
    const result = expectExplanation('verdent-manager project list', 'verdentManager.projectList');

    expect(result.values).toEqual({});
  });

  it('explains verdent-manager task create commands', () => {
    const result = expectExplanation(
      'verdent-manager task create --name "Fix login" --project-id 1 --prompt "Investigate login failure"',
      'verdentManager.taskCreate',
    );

    expect(result.values).toEqual({ name: 'Fix login' });
  });

  it('explains verdent-manager message send commands', () => {
    const result = expectExplanation(
      'verdent-manager message send --task-id task-1 --message "continue"',
      'verdentManager.messageSend',
    );

    expect(result.values).toEqual({});
  });

  it('does not render verdent-manager task create prompt in the summary message', () => {
    const explanation = explainShellCommand(
      'verdent-manager task create --name "Sleep 20" --project-id 1 --prompt "请执行 sleep 20，然后回复完成。不要修改任何文件。"',
    );
    const message = toShellCommandMessage(explanation);

    expect(message).toEqual({
      id: 'shell.commandExplain.verdentManager.taskCreate',
      message: 'Create Verdent task {name}.',
      values: { name: 'Sleep 20' },
    });
  });

  it('uses terse fallback messages without rendering arguments', () => {
    const explanation = explainShellCommand('unknown-command --very-long-sensitive-argument');
    const message = toShellCommandMessage(explanation);

    expect(explanation.key).toBe('command.runWithArgs');
    expect(message).toEqual({
      id: 'shell.commandExplain.command.runWithArgs',
      message: 'Run {command}.',
      values: { command: 'unknown-command' },
    });
  });

  it('keeps i18n mapping separate from static explanation keys', () => {
    const explanation = explainShellCommand('pnpm run typecheck');
    const message = toShellCommandMessage(explanation);

    expect(message).toEqual({
      id: 'shell.commandExplain.packageManager.runScript',
      message: 'Run {manager} script {script}.',
      values: { manager: 'pnpm', script: 'typecheck' },
    });
  });
});

describe('classifyShellActions', () => {
  it.each([
    ['rg foo src', [{ kind: 'search', query: 'foo', target: 'src' }]],
    ['rg -e foo src', [{ kind: 'search', query: 'foo', target: 'src' }]],
    ['rg -f patterns.txt src', [{ kind: 'search', target: 'src' }]],
    ['rg --files', [{ kind: 'listFiles' }]],
    ["rg --files -g '*.ts'", [{ kind: 'listFiles' }]],
    ['git grep foo src', [{ kind: 'search', query: 'foo', target: 'src' }]],
    ['git grep -e foo src', [{ kind: 'search', query: 'foo', target: 'src' }]],
    ['git status --short', [{ kind: 'git', operation: 'status' }]],
    ['git -C packages/frontend diff --stat', [{ kind: 'git', operation: 'diff' }]],
    ['git log --oneline -10', [{ kind: 'git', operation: 'history' }]],
    ['git show HEAD', [{ kind: 'git', operation: 'show' }]],
    ['git blame src/index.ts', [{ kind: 'git', operation: 'blame' }]],
    ['git branch', [{ kind: 'git', operation: 'listBranches' }]],
    ['git branch --contains HEAD', [{ kind: 'git', operation: 'listBranches' }]],
    ['git branch feature', [{ kind: 'git', operation: 'createBranch' }]],
    ['git branch -D old-feature', [{ kind: 'git', operation: 'deleteBranch' }]],
    ['git branch -m new-name', [{ kind: 'git', operation: 'renameBranch' }]],
    ['git switch main', [{ kind: 'git', operation: 'switchBranch' }]],
    ['git switch -c feature', [{ kind: 'git', operation: 'createAndSwitchBranch' }]],
    ['git checkout -- src/index.ts', [{ kind: 'git', operation: 'restore' }]],
    ['git add src', [{ kind: 'git', operation: 'stageChanges' }]],
    ['git commit -m "Update UI"', [{ kind: 'git', operation: 'commit' }]],
    ['git push origin main', [{ kind: 'git', operation: 'push' }]],
    ['git pull --rebase', [{ kind: 'git', operation: 'pull' }]],
    ['git fetch --all', [{ kind: 'git', operation: 'fetch' }]],
    ['git clone https://example.com/repo.git', [{ kind: 'git', operation: 'clone' }]],
    ['git init', [{ kind: 'git', operation: 'init' }]],
    ['git merge feature', [{ kind: 'git', operation: 'merge' }]],
    ['git rebase main', [{ kind: 'git', operation: 'rebase' }]],
    ['git cherry-pick abc123', [{ kind: 'git', operation: 'cherryPick' }]],
    ['git revert abc123', [{ kind: 'git', operation: 'revert' }]],
    ['git restore src/index.ts', [{ kind: 'git', operation: 'restore' }]],
    ['git reset --soft HEAD~1', [{ kind: 'git', operation: 'reset' }]],
    ['git clean -fd', [{ kind: 'git', operation: 'clean' }]],
    ['git rm old.ts', [{ kind: 'git', operation: 'removeFiles' }]],
    ['git mv old.ts new.ts', [{ kind: 'git', operation: 'moveFiles' }]],
    ['git stash push', [{ kind: 'git', operation: 'stashSave' }]],
    ['git stash list', [{ kind: 'git', operation: 'stashList' }]],
    ['git stash pop', [{ kind: 'git', operation: 'stashRestore' }]],
    ['git stash clear', [{ kind: 'git', operation: 'stashDelete' }]],
    ['git tag', [{ kind: 'git', operation: 'tagList' }]],
    ['git tag --list "v1.*"', [{ kind: 'git', operation: 'tagList' }]],
    ['git tag v1.0.0', [{ kind: 'git', operation: 'tagCreate' }]],
    ['git tag -d v1.0.0', [{ kind: 'git', operation: 'tagDelete' }]],
    ['git remote -v', [{ kind: 'git', operation: 'remoteList' }]],
    ['git remote add origin url', [{ kind: 'git', operation: 'remoteAdd' }]],
    ['git remote remove origin', [{ kind: 'git', operation: 'remoteRemove' }]],
    ['git remote set-url origin url', [{ kind: 'git', operation: 'remoteUpdate' }]],
    ['git worktree list', [{ kind: 'git', operation: 'worktreeList' }]],
    ['git worktree add ../feature feature', [{ kind: 'git', operation: 'worktreeAdd' }]],
    ['git submodule status', [{ kind: 'git', operation: 'submoduleList' }]],
    ['git submodule update --init', [{ kind: 'git', operation: 'submoduleUpdate' }]],
    ['git config user.name', [{ kind: 'git', operation: 'configView' }]],
    ['git config get user.name', [{ kind: 'git', operation: 'configView' }]],
    ['git config user.name Verdent', [{ kind: 'git', operation: 'configUpdate' }]],
    ['git config set user.name Verdent', [{ kind: 'git', operation: 'configUpdate' }]],
    ['git bisect start', [{ kind: 'git', operation: 'bisect' }]],
    ['git archive HEAD', [{ kind: 'git', operation: 'archive' }]],
    ['git rev-parse --show-toplevel', [{ kind: 'git', operation: 'repositoryInfo' }]],
    ['git gc', [{ kind: 'git', operation: 'maintenance' }]],
    ['cat a.ts', [{ kind: 'read', target: 'a.ts' }]],
    ['/bin/cat a.ts', [{ kind: 'read', target: 'a.ts' }]],
    ['less a.ts', [{ kind: 'read', target: 'a.ts' }]],
    ['more a.ts', [{ kind: 'read', target: 'a.ts' }]],
    ['head -n 20 a.ts', [{ kind: 'read', target: 'a.ts' }]],
    ['tail -n 20 a.ts', [{ kind: 'read', target: 'a.ts' }]],
    ["sed -n '1,80p' a.ts", [{ kind: 'read', target: 'a.ts' }]],
    ["perl -ne 'print' a.ts", [{ kind: 'read', target: 'a.ts' }]],
    ['find src -name "*.ts"', [{ kind: 'search', query: '*.ts', target: 'src' }]],
    ['fd "*.ts" src', [{ kind: 'search', query: '*.ts', target: 'src' }]],
    ['bash -lc "rg foo src"', [{ kind: 'search', query: 'foo', target: 'src' }]],
    ['rg foo src;', [{ kind: 'search', query: 'foo', target: 'src' }]],
    ['cmd /c type a.txt', [{ kind: 'read', target: 'a.txt' }]],
    [
      'cmd /c "cd C:\\work && type notes.txt"',
      [{ kind: 'read', target: 'C:\\work\\notes.txt' }],
    ],
    ['Get-Content -LiteralPath C:\\work\\notes.txt', [{ kind: 'read', target: 'C:\\work\\notes.txt' }]],
    ['Get-ChildItem src', [{ kind: 'listFiles', target: 'src' }]],
    [
      'Select-String -Pattern foo -Path a.ts',
      [{ kind: 'search', query: 'foo', target: 'a.ts' }],
    ],
    ['findstr foo a.txt', [{ kind: 'search', query: 'foo', target: 'a.txt' }]],
    [
      'C:\\Windows\\System32\\findstr.exe /s /i /c:TODO C:\\work\\*.ts',
      [{ kind: 'search', query: 'TODO', target: 'C:\\work\\*.ts' }],
    ],
    [
      'cmd /c dir /s /b C:\\work',
      [{ kind: 'listFiles', target: 'C:\\work' }],
    ],
    [
      'where.exe /r C:\\work node.exe',
      [{ kind: 'search', query: 'node.exe', target: 'C:\\work' }],
    ],
  ])('classifies %s', (command, expected) => {
    expect(classifyShellActions(command)).toEqual(expected);
  });

  it('classifies safe known command fragments in chains and pipelines', () => {
    expect(classifyShellActions('rg foo src && cat a.ts')).toEqual([
      { kind: 'search', query: 'foo', target: 'src' },
      { kind: 'read', target: 'a.ts' },
    ]);
    expect(classifyShellActions('rg foo src && custom-cli check')).toEqual([
      { kind: 'command', command: 'rg foo src && custom-cli check' },
    ]);
    expect(classifyShellActions('rg foo src | head')).toEqual([
      { kind: 'search', query: 'foo', target: 'src' },
    ]);
    expect(classifyShellActions('rg foo src || true')).toEqual([
      { kind: 'search', query: 'foo', target: 'src' },
    ]);
    expect(classifyShellActions('cat a.ts | grep foo')).toEqual([
      { kind: 'read', target: 'a.ts' },
      { kind: 'search', query: 'foo' },
    ]);
    expect(classifyShellActions('cd src && rg foo .')).toEqual([
      { kind: 'search', query: 'foo', target: '.' },
    ]);
    expect(classifyShellActions('cat a.ts && echo "===" && cat b.ts')).toEqual([
      { kind: 'read', target: 'a.ts' },
      { kind: 'read', target: 'b.ts' },
    ]);
    expect(
      classifyShellActions(
        'cd /Users/yiteng/Desktop/verdent-deck && ls -la && echo "--- packages ---" && ls packages/ && echo "--- root pkg ---" && cat package.json',
      ),
    ).toEqual([
      { kind: 'listFiles', target: '/Users/yiteng/Desktop/verdent-deck' },
      { kind: 'listFiles', target: '/Users/yiteng/Desktop/verdent-deck/packages' },
      { kind: 'read', target: '/Users/yiteng/Desktop/verdent-deck/package.json' },
    ]);
    expect(
      classifyShellActions(
        'cd /Users/yiteng/Desktop/verdent-deck && ls docs/ && echo "--- README head ---" && head -120 README.md 2>/dev/null || echo "no README"',
      ),
    ).toEqual([
      { kind: 'listFiles', target: '/Users/yiteng/Desktop/verdent-deck/docs' },
      { kind: 'read', target: '/Users/yiteng/Desktop/verdent-deck/README.md' },
    ]);
    expect(
      classifyShellActions(
        "printf '%s\\n' '--- notes/bitter_lessons.md ---' && perl -ne 'print' notes/bitter_lessons.md",
      ),
    ).toEqual([{ kind: 'read', target: 'notes/bitter_lessons.md' }]);
    expect(
      classifyShellActions(
        "for file in a.ts; do if [ -f \"$file\" ]; then printf '%s\\n' '--- file ---'; perl -ne 'print' \"$file\"; fi; done",
      ),
    ).toEqual([
      {
        kind: 'command',
        command:
          "for file in a.ts; do if [ -f \"$file\" ]; then printf '%s\\n' '--- file ---'; perl -ne 'print' \"$file\"; fi; done",
      },
    ]);
    expect(
      classifyShellActions(
        `printf '%s\\n' '--- index structure ---' && /bin/cat index.html &&
printf '%s\\n' '--- stock list ---' && /bin/cat '股票清单/截图中的股票.md' &&
printf '%s\\n' '--- scratch files ---' && for f in hello.py hello.js hello_world.py; do echo "--- $f ---"; /bin/cat "$f"; done`,
      ),
    ).toEqual([
      {
        kind: 'command',
        command: `printf '%s\\n' '--- index structure ---' && /bin/cat index.html &&
printf '%s\\n' '--- stock list ---' && /bin/cat '股票清单/截图中的股票.md' &&
printf '%s\\n' '--- scratch files ---' && for f in hello.py hello.js hello_world.py; do echo "--- $f ---"; /bin/cat "$f"; done`,
      },
    ]);
    expect(classifyShellActions('echo important')).toEqual([
      { kind: 'command', command: 'echo important' },
    ]);
    expect(classifyShellActions('git status && git diff --stat')).toEqual([
      { kind: 'git', operation: 'status' },
      { kind: 'git', operation: 'diff' },
    ]);
    expect(classifyShellActions('git status && git unknown-extension')).toEqual([
      { kind: 'command', command: 'git status && git unknown-extension' },
    ]);
  });

  it.each([
    ['sed -i "s/a/b/" a.ts', 'sed -i "s/a/b/" a.ts'],
    ['cat a.ts > b.ts', 'cat a.ts > b.ts'],
    ['cat a.ts >/dev/null', 'cat a.ts >/dev/null'],
    ['find src -delete', 'find src -delete'],
    ['cat < a.ts', 'cat < a.ts'],
  ])('keeps side-effecting %s as a command', (command, normalizedCommand) => {
    expect(classifyShellActions(command)).toEqual([
      { kind: 'command', command: normalizedCommand },
    ]);
  });

  it.each([
    ['rg "unterminated', 'rg "unterminated'],
    ['rg foo |', 'rg foo |'],
    ['"$COMMAND" foo', '"$COMMAND" foo'],
    ['echo $(dynamic-command)', 'echo $(dynamic-command)'],
    ['FOO=bar rg foo src', 'FOO=bar rg foo src'],
    ['rg foo src &', 'rg foo src &'],
    [
      'powershell -Command "Select-String -Pattern foo -Path a.ts"',
      'powershell -Command "Select-String -Pattern foo -Path a.ts"',
    ],
    ['cmd /c "type %USERPROFILE%\\notes.txt"', 'cmd /c "type %USERPROFILE%\\notes.txt"'],
  ])('conservatively falls back for %s', (command, fallbackCommand) => {
    expect(classifyShellActions(command)).toEqual([
      { kind: 'command', command: fallbackCommand },
    ]);
  });

  it('matches Codex formatting-helper filtering and unknown collapse', () => {
    expect(classifyShellActions("printf '%s\\n' banner")).toEqual([
      { kind: 'command', command: "printf '%s\\n' banner" },
    ]);
    expect(classifyShellActions("printf '%s\\n' banner && cat a.ts")).toEqual([
      { kind: 'read', target: 'a.ts' },
    ]);
    expect(classifyShellActions('cat a.ts && cat b.ts')).toEqual([
      { kind: 'read', target: 'a.ts' },
      { kind: 'read', target: 'b.ts' },
    ]);
    expect(classifyShellActions('cat a.ts\ncat b.ts')).toEqual([
      { kind: 'read', target: 'a.ts' },
      { kind: 'read', target: 'b.ts' },
    ]);
    expect(classifyShellActions('bash -lc "cat a.ts\ncat b.ts"')).toEqual([
      { kind: 'read', target: 'a.ts' },
      { kind: 'read', target: 'b.ts' },
    ]);
    expect(classifyShellActions('cat a.ts | head -n 20')).toEqual([
      { kind: 'read', target: 'a.ts' },
    ]);
    expect(classifyShellActions('rg --files | xargs wc -l')).toEqual([
      { kind: 'listFiles' },
    ]);
    expect(
      classifyShellActions(
        "pwd && rg --files -g 'AGENTS.md' -g 'package.json' -g 'README*'",
      ),
    ).toEqual([{ kind: 'listFiles' }]);
    expect(
      classifyShellActions("rg --files packages | awk -F/ 'NF>=2 {print $2}' | sort -u"),
    ).toEqual([{ kind: 'listFiles', target: 'packages' }]);
    const mutating =
      "rg -l Old src | xargs perl -pi -e 's/Old/New/g'";
    expect(classifyShellActions(mutating)).toEqual([
      { kind: 'command', command: mutating },
    ]);
  });

  it('tracks cd only for read paths like Codex', () => {
    expect(classifyShellActions('cd src && cat a.ts')).toEqual([
      { kind: 'read', target: 'src/a.ts' },
    ]);
    expect(classifyShellActions('cd src && cd nested && cat a.ts')).toEqual([
      { kind: 'read', target: 'src/nested/a.ts' },
    ]);
    expect(classifyShellActions('cd src && rg foo .')).toEqual([
      { kind: 'search', query: 'foo', target: '.' },
    ]);
  });

  it('resolves a bare list command against a preceding static directory change', () => {
    expect(classifyShellActions('cd /workspace/project && ls -la')).toEqual([
      { kind: 'listFiles', target: '/workspace/project' },
    ]);
    expect(classifyShellActions('cd packages && ls frontend')).toEqual([
      { kind: 'listFiles', target: 'packages/frontend' },
    ]);
  });
});
