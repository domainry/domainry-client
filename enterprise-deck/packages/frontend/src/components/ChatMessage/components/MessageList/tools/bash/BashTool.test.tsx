import { i18n } from '@lingui/core';
import { I18nProvider } from '@lingui/react';
import type { AgentWorkingTreeToolCallMessage } from '@verdent/shared';
import React, { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import BashTool from './BashTool';

const { openFile } = vi.hoisted(() => ({
  openFile: vi.fn(async () => {}),
}));

vi.mock('../../common/ExpandableWithHeader', () => ({
  ExpandableWithHeader: ({
    children,
    defaultIcon,
    disabled,
    expanded,
    onExpandChange,
    renderLabel,
  }: {
    children?: React.ReactNode;
    defaultIcon: React.ReactNode;
    disabled?: boolean;
    expanded: boolean;
    onExpandChange: (expanded: boolean) => void;
    renderLabel: (expanded: boolean) => React.ReactNode;
  }) => (
    <div data-testid='activity-container' data-disabled={String(Boolean(disabled))}>
      <span data-testid='activity-icon'>{defaultIcon}</span>
      <button type='button' disabled={disabled} onClick={() => onExpandChange(!expanded)}>
        <span data-testid='activity-label'>{renderLabel(expanded)}</span>
      </button>
      {!disabled && expanded ? children : null}
    </div>
  ),
}));

vi.mock('../../hooks/useOpenToolFile', () => ({
  useOpenToolFile: () => ({
    canOpenFile: true,
    openFile,
  }),
}));

vi.mock('../../hooks/useRelativeFilePath', () => ({
  useRelativeFilePath: (filePath: string | undefined) => filePath ?? '',
}));

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

function bashTool(
  command: string,
  toolStatus: AgentWorkingTreeToolCallMessage<'bash'>['toolStatus'] = 'success',
): AgentWorkingTreeToolCallMessage<'bash'> {
  return {
    id: 'bash',
    type: 'toolCall',
    toolName: 'bash',
    toolInput: { command },
    toolStatus,
  };
}

describe('BashTool semantic activity label', () => {
  let container: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    openFile.mockClear();
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(() => {
    act(() => root.unmount());
    container.remove();
  });

  it('shows every parsed file on its own clickable row for a chained read command', () => {
    act(() => {
      root.render(
        <I18nProvider i18n={i18n}>
          <BashTool tool={bashTool('cat package.json && cat index.html')} />
        </I18nProvider>,
      );
    });

    const activityContainers = container.querySelectorAll('[data-testid="activity-container"]');
    const labels = container.querySelectorAll('[data-testid="activity-label"]');
    const links = container.querySelectorAll('[data-testid="activity-label"] [title]');
    expect(activityContainers).toHaveLength(2);
    expect([...labels].map(label => label.textContent)).toEqual(['package.json', 'index.html']);
    expect([...links].map(link => link.textContent)).toEqual(['package.json', 'index.html']);
    expect(container.querySelectorAll('[data-testid="activity-icon"] .lucide-eye')).toHaveLength(2);
    expect(container.textContent).not.toContain('Bash completed');
    expect(container.textContent).not.toContain('Read');
    expect(container.textContent).not.toContain('cat package.json');
    expect(
      container.querySelector('[data-testid="activity-container"]')?.getAttribute('data-disabled'),
    ).toBe('true');

    act(() => {
      links[1]?.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });
    expect(openFile).toHaveBeenCalledOnce();
  });

  it('reveals the command body when a run action is clicked', () => {
    const command = 'rg foo src && custom-cli check';
    act(() => {
      root.render(
        <I18nProvider i18n={i18n}>
          <BashTool tool={bashTool(command)} />
        </I18nProvider>,
      );
    });

    expect(container.querySelector('[data-testid="activity-label"]')?.textContent).toBe(
      'Ran a command',
    );
    expect(container.textContent).not.toContain('custom-cli check');
    expect(
      container.querySelector('[data-testid="activity-container"]')?.getAttribute('data-disabled'),
    ).toBe('false');

    act(() => {
      container.querySelector('button')?.click();
    });
    expect(container.textContent).toContain(command);
  });

  it('keeps failure visible alongside the semantic action', () => {
    act(() => {
      root.render(
        <I18nProvider i18n={i18n}>
          <BashTool tool={bashTool('cat package.json', 'error')} />
        </I18nProvider>,
      );
    });

    expect(container.querySelector('[data-testid="activity-label"]')?.textContent).toBe(
      'package.json· Failed',
    );
  });

  it('maps printf plus perl output to a clickable Read file action', () => {
    act(() => {
      root.render(
        <I18nProvider i18n={i18n}>
          <BashTool
            tool={bashTool(
              "printf '%s\\n' '--- notes/bitter_lessons.md ---' && perl -ne 'print' notes/bitter_lessons.md",
            )}
          />
        </I18nProvider>,
      );
    });

    expect(container.querySelector('[data-testid="activity-label"]')?.textContent).toBe(
      'notes/bitter_lessons.md',
    );
    const link = container.querySelector('[title="notes/bitter_lessons.md"]');
    expect(link).not.toBeNull();

    act(() => {
      link?.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });
    expect(openFile).toHaveBeenCalledOnce();
  });

  it('keeps rg file exploration visible after pwd and output formatting helpers', () => {
    act(() => {
      root.render(
        <I18nProvider i18n={i18n}>
          <BashTool
            tool={bashTool("pwd && rg --files packages | awk -F/ 'NF>=2 {print $2}' | sort -u")}
          />
        </I18nProvider>,
      );
    });

    expect(container.querySelector('[data-testid="activity-label"]')?.textContent).toBe(
      'Listed files in packages',
    );
    expect(
      container.querySelector('[data-testid="activity-container"]')?.getAttribute('data-disabled'),
    ).toBe('true');
  });

  it('shows the parsed directory on a non-openable file-list row', () => {
    act(() => {
      root.render(
        <I18nProvider i18n={i18n}>
          <BashTool tool={bashTool('ls -la packages/frontend')} />
        </I18nProvider>,
      );
    });

    expect(container.querySelector('[data-testid="activity-label"]')?.textContent).toBe(
      'Listed files in frontend',
    );
    expect(
      container.querySelector('[data-testid="activity-container"]')?.getAttribute('data-disabled'),
    ).toBe('true');
    expect(container.querySelector('[data-testid="activity-label"] [title]')).toBeNull();

    act(() => {
      container
        .querySelector('[data-testid="activity-label"]')
        ?.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });
    expect(openFile).not.toHaveBeenCalled();
  });

  it('shows only the last directory segment for Windows paths', () => {
    act(() => {
      root.render(
        <I18nProvider i18n={i18n}>
          <BashTool tool={bashTool('cmd /c dir /s /b C:\\work\\services')} />
        </I18nProvider>,
      );
    });

    expect(container.querySelector('[data-testid="activity-label"]')?.textContent).toBe(
      'Listed files in services',
    );
  });

  it('falls back to a generic non-openable file-list row without a directory', () => {
    act(() => {
      root.render(
        <I18nProvider i18n={i18n}>
          <BashTool tool={bashTool('ls -la')} />
        </I18nProvider>,
      );
    });

    expect(container.querySelector('[data-testid="activity-label"]')?.textContent).toBe(
      'Listed files',
    );
    expect(
      container.querySelector('[data-testid="activity-container"]')?.getAttribute('data-disabled'),
    ).toBe('true');
    expect(container.querySelector('[data-testid="activity-label"] [title]')).toBeNull();
  });

  it('renders search and file-list actions as separate feed rows', () => {
    act(() => {
      root.render(
        <I18nProvider i18n={i18n}>
          <BashTool tool={bashTool('rg git . && rg --files')} />
        </I18nProvider>,
      );
    });

    const activityContainers = container.querySelectorAll('[data-testid="activity-container"]');
    const labels = container.querySelectorAll('[data-testid="activity-label"]');
    expect(activityContainers).toHaveLength(2);
    expect([...labels].map(label => label.textContent)).toEqual([
      'Searched for content containing “git”',
      'Listed files',
    ]);
    expect(
      container
        .querySelector<HTMLElement>('[data-testid="bash-activity-list"]')
        ?.style.getPropertyValue('gap'),
    ).toBe('var(--tool-row-item-gap, 8px)');
  });

  it('falls back for multiline scripts containing loops and variables', () => {
    const command = `printf '%s\\n' '--- index structure ---' && /bin/cat index.html &&
printf '%s\\n' '--- stock list ---' && /bin/cat '股票清单/截图中的股票.md' &&
printf '%s\\n' '--- scratch files ---' && for f in hello.py hello.js hello_world.py; do echo "--- $f ---"; /bin/cat "$f"; done`;

    act(() => {
      root.render(
        <I18nProvider i18n={i18n}>
          <BashTool tool={bashTool(command)} />
        </I18nProvider>,
      );
    });

    expect(container.querySelector('[data-testid="activity-label"]')?.textContent).toBe(
      'Ran a command',
    );
    expect(container.textContent).not.toContain("printf '%s");
    expect(
      container.querySelector('[data-testid="activity-container"]')?.getAttribute('data-disabled'),
    ).toBe('false');
  });

  it('shows only a generic label for run actions', () => {
    const command = 'for item in a b; do custom-cli "$item"; then another-cli; fi; done';
    act(() => {
      root.render(
        <I18nProvider i18n={i18n}>
          <BashTool tool={bashTool(command)} />
        </I18nProvider>,
      );
    });

    expect(container.querySelector('[data-testid="activity-label"]')?.textContent).toBe(
      'Ran a command',
    );
    expect(container.textContent).not.toContain(command);
    expect(
      container.querySelector('[data-testid="activity-container"]')?.getAttribute('data-disabled'),
    ).toBe('false');
  });

  it.each([
    ['git status --short', 'Checked repository status'],
    ['git diff --stat', 'Viewed code changes'],
    ['git log --oneline -10', 'Viewed commit history'],
    ['git branch', 'Listed branches'],
    ['git switch -c feature', 'Created and switched branches'],
    ['git add src', 'Staged changes'],
    ['git commit -m "Update UI"', 'Created a commit'],
    ['git pull --rebase', 'Pulled changes'],
    ['git push origin main', 'Pushed commits'],
    ['git stash pop', 'Restored saved changes'],
    ['git worktree add ../feature feature', 'Added a linked work folder'],
    ['git submodule update --init', 'Updated linked repositories'],
  ])('maps %s to the friendly Git label', (command, expectedLabel) => {
    act(() => {
      root.render(
        <I18nProvider i18n={i18n}>
          <BashTool tool={bashTool(command)} />
        </I18nProvider>,
      );
    });

    expect(container.querySelector('[data-testid="activity-label"]')?.textContent).toBe(
      expectedLabel,
    );
    expect(container.textContent).not.toContain(command);
    expect(container.querySelector('[data-testid="activity-icon"] svg')).not.toBeNull();
  });

  it('renders chained Git actions as separate feed rows', () => {
    act(() => {
      root.render(
        <I18nProvider i18n={i18n}>
          <BashTool tool={bashTool('git status --short && git diff --stat')} />
        </I18nProvider>,
      );
    });

    expect(
      [...container.querySelectorAll('[data-testid="activity-label"]')].map(
        label => label.textContent,
      ),
    ).toEqual(['Checked repository status', 'Viewed code changes']);
  });

  it('falls back to Ran a command for unknown Git subcommands', () => {
    const command = 'git unknown-extension --sensitive-value';
    act(() => {
      root.render(
        <I18nProvider i18n={i18n}>
          <BashTool tool={bashTool(command)} />
        </I18nProvider>,
      );
    });

    expect(container.querySelector('[data-testid="activity-label"]')?.textContent).toBe(
      'Ran a command',
    );
    expect(container.textContent).not.toContain(command);
  });
});
