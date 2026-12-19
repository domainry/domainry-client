import { ipcService } from '../../services/IPCService';
import { SettingsPageViewModel } from './SettingsPageViewModel';

vi.mock('@/components/Toast', () => ({
  toastController: {
    show: vi.fn(),
  },
}));

vi.mock('../../models/AppController', () => ({
  appController: {
    settings: {},
    updateSettings: vi.fn(),
  },
}));

vi.mock('../../services/IPCService', () => ({
  ipcEvent: {
    on: vi.fn(() => vi.fn()),
  },
  ipcService: { file: { writeVerdentFile: vi.fn() } },
}));

vi.mock('../../services/MCPCacheService', () => ({
  mcpCacheService: {},
}));

vi.mock('../../themes', () => ({
  themeRegistry: {},
}));

vi.mock('../../utils/mcpConfigLoader', () => ({
  getEnabledServersSet: vi.fn(() => new Set()),
  loadMCPConfig: vi.fn(async () => ({})),
}));

describe('SettingsPageViewModel target normalization', () => {
  it('redirects legacy integration target to general', () => {
    const viewModel = new SettingsPageViewModel();

    viewModel.navigateToTargetIfNeeded('integration');

    expect(viewModel.activeSection).toBe('general');
  });

  it('redirects removed channels target to general', () => {
    const viewModel = new SettingsPageViewModel();
    viewModel.activeSection = 'models';

    viewModel.navigateToTargetIfNeeded('channels');

    expect(viewModel.activeSection).toBe('general');
  });

  it('opens the skill section', () => {
    const viewModel = new SettingsPageViewModel();
    viewModel.activeSection = 'models';

    viewModel.navigateToTargetIfNeeded('skill');

    expect(viewModel.activeSection).toBe('skill');
  });

  it('falls back unknown targets to general', () => {
    const viewModel = new SettingsPageViewModel();
    viewModel.activeSection = 'models';

    viewModel.navigateToTargetIfNeeded('unknown-section');

    expect(viewModel.activeSection).toBe('general');
  });
});

describe('SettingsPageViewModel MCP servers', () => {
  it('keeps all standalone MCP servers visible', () => {
    const viewModel = new SettingsPageViewModel();
    viewModel.mcpConfig = {
      mcpServers: {
        linear: { url: 'https://user.linear.example/mcp' },
        github: { url: 'https://user.github.example/mcp' },
      },
    };

    expect(viewModel.getVisibleUserMCPServers().map(([name]) => name)).toEqual([
      'linear',
      'github',
    ]);
  });
});

describe('local settings', () => {
  beforeEach(() => vi.clearAllMocks());

  it('does not create a command when toggling a removed MCP server', async () => {
    const vm = new SettingsPageViewModel();
    await vm.toggleMCPServer('removed', true);
    expect(vm.mcpConfig).toEqual({});
    expect(ipcService.file.writeVerdentFile).not.toHaveBeenCalled();
  });

  it.each(['close', 'switch'])('flushes pending user rules once on %s', async (action) => {
    const vm = new SettingsPageViewModel();
    vm.setActiveSection('user-rules');
    vm.isLoadingVerdentMd = false;
    vm.setVerdentMdContentWithAutoSave('one');
    vm.setVerdentMdContentWithAutoSave('two');
    if (action === 'switch') vm.setActiveSection('general');
    else vm.destroy();
    expect(ipcService.file.writeVerdentFile).toHaveBeenCalledWith('AGENTS.md', 'two');
    vm.destroy();
    await Promise.resolve();
    expect(ipcService.file.writeVerdentFile).toHaveBeenCalledTimes(1);
    expect(vm.originalVerdentMdContent).toBe('two');
  });
});
