import { workspaceAttachments } from './zcode/workspaceAttachments.js';
import { WorkspaceConnectionNotice, WorkspaceRuntime } from './PraxisWorkspaceCapabilities.js';
import { PraxisInfo } from './PraxisInfo.js';
import { praxisBranding } from './branding.js';
import { LOCALE_MESSAGES } from '@/i18n/localeMessages.js';
import { AppErrorBoundary, Root, ZCodeIntlProvider } from '@zcode/ui';
import type { IServiceAccessor } from '@zcode/services';
import type { IPlatformService } from '@zcode/shared';
import { createGooseAgentService } from './zcode/zcodeAgentAdapter.js';
import { createPraxisPlatform } from './zcode/praxisPlatform.js';
import { createPraxisServices } from './zcode/praxisServices.js';
import { PraxisCodexAuthModal } from './zcode/PraxisCodexAuthModal.js';

import type { GooseAcpRuntime } from './zcode/praxisAcpRuntime.js';

LOCALE_MESSAGES['zh-CN']['chat.placeholder.newTask'] = '描述任务，使用 @ 添加上下文，使用 / 选择命令';
LOCALE_MESSAGES['zh-CN']['chat.placeholder.newTaskMobile'] = '描述任务…';

const projectMessages = {
  'zh-CN': ['位置', '云端工作区', '一个项目可以包含工作区内的多个文件夹。已有任务保留原工作目录。', '选择已有文件夹，或只填写项目名称，在工作区新建同名文件夹'],
  'en-US': ['Location', 'Cloud workspace', 'Group folders in one workspace. Existing tasks keep their working directories.', 'Choose an existing folder or enter just a project name to create a matching workspace folder.'],
  'ja-JP': ['場所', 'クラウドワークスペース', '同じワークスペースの複数のフォルダーをまとめられます。既存のタスクの作業ディレクトリは変わりません。', '既存のフォルダーを選択するか、プロジェクト名だけを入力して同名のフォルダーを作成します。'],
  'ko-KR': ['위치', '클라우드 작업 공간', '같은 작업 공간의 폴더를 묶을 수 있습니다. 기존 작업의 작업 디렉터리는 유지됩니다.', '기존 폴더를 선택하거나 프로젝트 이름만 입력해 같은 이름의 폴더를 만드세요.'],
  'ru-RU': ['Расположение', 'Облачная рабочая область', 'Объедините папки одной рабочей области. Рабочие каталоги существующих задач сохранятся.', 'Выберите папку или укажите только название проекта, чтобы создать одноимённую папку.'],
} as const;
for (const locale of Object.keys(projectMessages) as (keyof typeof projectMessages)[]) {
  const [location, workspace, description, hint] = projectMessages[locale];
  Object.assign(LOCALE_MESSAGES[locale], {
    'project.device': location, 'projectManagement.column.device': location,
    'project.thisComputer': workspace, 'project.local': workspace,
    'project.description': description, 'project.browseHint': hint,
  });
}

const scheduleNotice = '定时任务仅在本次登录且客户端打开时运行。刷新、退出或关闭会清除计划，已提交的任务可在工作区查看。';
for (const key of ['automations.description', 'automations.description.populated', 'automations.runs.awakeHint']) {
  LOCALE_MESSAGES['zh-CN'][key] = scheduleNotice;
  LOCALE_MESSAGES['en-US'][key] = 'Schedules run during this sign-in only. Reloading, signing out or closing the app clears schedules. Submitted tasks remain in the workspace.';
}

export interface MountedZCode {
  View: typeof Workbench;
  runtime: GooseAcpRuntime;
  services: IServiceAccessor;
  platform: IPlatformService;
  workspacePath: string;
}

export function mount(runtime: GooseAcpRuntime, onSignOut: () => void): MountedZCode {
  runtime.validateWorkspaceTarget();
  const workspacePath = runtime.primaryWorkspacePath();
  const attachments = workspaceAttachments(runtime);
  const agent = createGooseAgentService(runtime, workspacePath, attachments);
  return {
    View: Workbench,
    runtime,
    workspacePath,
    platform: createPraxisPlatform(attachments.paste),
    services: createPraxisServices(runtime, agent, onSignOut),
  };
}

function Workbench({ mounted, isDesktop, isMacDesktop, isWindowsDesktop }: {
  mounted: MountedZCode;
  isDesktop: boolean;
  isMacDesktop: boolean;
  isWindowsDesktop: boolean;
}) {
  return (
    <AppErrorBoundary
      isDesktop={isDesktop}
      isMacDesktop={isMacDesktop}
      isWindowsDesktop={isWindowsDesktop}
      onRestart={async () => location.reload()}
    >
      <ZCodeIntlProvider
        branding={praxisBranding}
        initialLocale="zh-CN"
        settingService={mounted.services.settingService}
        broadcastService={mounted.services.broadcastService}
      >
        <WorkspaceRuntime.Provider value={mounted.runtime}>
          <Root
            services={mounted.services}
            platform={mounted.platform}
            isDesktop={isDesktop}
            assistantCodeCommentCardsEnabled
            isMacDesktop={isMacDesktop}
            isWindowsDesktop={isWindowsDesktop}
            restoreSession={false}
            supportsSettings
            supportsEmbeddedBrowser={false}
            allowRemoteWorkspace={false}
            initialWorkspaceAbsPath={mounted.workspacePath}
            initialWorkspacePurpose="project"
          />
          <WorkspaceConnectionNotice />
          <PraxisInfo />
          <PraxisCodexAuthModal runtime={mounted.runtime} />
        </WorkspaceRuntime.Provider>
      </ZCodeIntlProvider>
    </AppErrorBoundary>
  );
}

