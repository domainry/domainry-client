const path = require('path');

const rootDir = __dirname;
const localesDir = path.join(
  path.dirname(require.resolve('@verdent/i18n-locales-deck/package.json')),
  'locales',
);

/** @type {import('@lingui/conf').LinguiConfig} */
module.exports = {
  orderBy: 'message',
  locales: [
    'en',      // English
    'zh-CN',   // Simplified Chinese
    'zh-TW',   // Traditional Chinese
    'ja',      // Japanese
    'ko',      // Korean
    'es',      // Spanish
    'pt',      // Portuguese
    'fr',      // French
    'de',      // German
    'it',      // Italian
    'tr',      // Turkish
    'ar',      // Arabic
  ],
  sourceLocale: 'en',
  format: 'po',
  formatOptions: {
    lineNumbers: false,
  },
  compileNamespace: 'json',
  extractorParserOptions: {
    tsExperimentalDecorators: true,
  },
  catalogs: [
    {
      path: path.join(localesDir, '{locale}/messages'),
      include: [
        path.join(rootDir, 'packages/frontend/src'),
        path.join(rootDir, 'packages/app-shared-ui/src'),
        path.join(rootDir, 'packages/core/src'),
        path.join(rootDir, 'packages/markdown/src'),
        path.join(rootDir, 'packages/main/src'),
        path.join(rootDir, 'packages/gateway/src'),
      ],
      exclude: ['**/node_modules/**'],
    },
    {
      path: path.join(
        rootDir,
        'packages/frontend/src/services/i18n/enterprise-locales/{locale}/messages',
      ),
      include: [
        path.join(rootDir, 'packages/frontend/src/components/KnowledgeCitationPreviewCard.tsx'),
        path.join(
          rootDir,
          'packages/frontend/src/components/RichTextEditor/MentionCommand/KnowledgeChildrenButton.tsx',
        ),
        path.join(
          rootDir,
          'packages/frontend/src/components/ChatMessage/components/error/enterpriseCreditMessages.ts',
        ),
        path.join(
          rootDir,
          'packages/frontend/src/components/ChatMessage/components/error/EnterpriseCreditRequestModal.tsx',
        ),
        path.join(
          rootDir,
          'packages/frontend/src/components/Workbench/SidebarView/SidebarFooter.tsx',
        ),
        path.join(
          rootDir,
          'packages/frontend/src/components/SettingsPage/EnterpriseSkillCatalog.tsx',
        ),
        path.join(
          rootDir,
          'packages/frontend/src/components/SettingsPage/ModelsSection/EnterpriseModelsSection.tsx',
        ),
        path.join(
          rootDir,
          'packages/frontend/src/components/SettingsPage/ModelsSection/ModelsSection.tsx',
        ),
        path.join(
          rootDir,
          'packages/frontend/src/components/SettingsPage/EnterpriseSection.tsx',
        ),
        path.join(
          rootDir,
          'packages/frontend/src/components/Workbench/SidebarView/CapabilitiesSection.tsx',
        ),
        path.join(
          rootDir,
          'packages/frontend/src/components/SettingsPage/SettingsPage.tsx',
        ),
        path.join(
          rootDir,
          'packages/frontend/src/services/i18n/enterpriseSkillUpdateMessages.ts',
        ),
      ],
    },
  ],
};
