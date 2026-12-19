import type { MessageDescriptor } from '@lingui/core';
import { msg } from '@lingui/core/macro';

type SkillDescriptionSource = {
  name: string;
  description: string;
};

export const SKILL_DESCRIPTION_I18N: Readonly<Record<string, MessageDescriptor>> = {
  'agent-browser': msg({
    id: 'skill.description.agent-browser',
    message:
      'Browser automation CLI for websites, Electron apps, Slack, QA, cloud browsers, screenshots, extraction, and interaction.',
  }),
  'algorithmic-art': msg({
    id: 'skill.description.algorithmic-art',
    message: 'Create generative art with p5.js and seeded randomness',
  }),
  'aspnet-core': msg({
    id: 'skill.description.aspnet-core',
    message: 'Build and architect ASP.NET Core web applications',
  }),
  'better-auth-best-practices': msg({
    id: 'skill.description.better-auth-best-practices',
    message: 'Set up TypeScript authentication with Better Auth.',
  }),
  'building-native-ui': msg({
    id: 'skill.description.building-native-ui',
    message: 'Build beautiful native apps with Expo Router.',
  }),
  'canvas-design': msg({
    id: 'skill.description.canvas-design',
    message: 'Create posters, art, and visual designs as PNG/PDF',
  }),
  cloudflare: msg({
    id: 'skill.description.cloudflare',
    message: 'Build and deploy on the Cloudflare platform.',
  }),
  'code-simplifier': msg({
    id: 'skill.description.code-simplifier',
    message: 'Simplify and clean up code while preserving functionality.',
  }),
  'create-design-system-rules': msg({
    id: 'skill.description.create-design-system-rules',
    message: 'Generate project-specific design system rules from Figma designs.',
  }),
  'database-blueprints': msg({
    id: 'skill.description.database-blueprints',
    message: 'Design and document database schemas, tables, and relationships.',
  }),
  'delivery-acceptance': msg({
    id: 'skill.description.delivery-acceptance',
    message: 'Verify deliverables against acceptance criteria and quality gates.',
  }),
  'deploy-diagnosis': msg({
    id: 'skill.description.deploy-diagnosis',
    message: 'Diagnose deployment failures and infrastructure issues.',
  }),
  'design-then-build': msg({
    id: 'skill.description.design-then-build',
    message:
      'Turn a product idea into visual direction, page designs, spec, and faithful code restoration before building.',
  }),
  'develop-web-game': msg({
    id: 'skill.description.develop-web-game',
    message: 'Build and test HTML/JS web games with Playwright',
  }),
  'dignified-python': msg({
    id: 'skill.description.dignified-python',
    message: 'Write production-grade Python with modern standards.',
  }),
  'doc-coauthoring': msg({
    id: 'skill.description.doc-coauthoring',
    message: 'Structured workflow for co-authoring documentation',
  }),
  'documentation-writer': msg({
    id: 'skill.description.documentation-writer',
    message: 'Write structured technical docs using the Diátaxis framework.',
  }),
  'excalidraw-diagram-generator': msg({
    id: 'skill.description.excalidraw-diagram-generator',
    message: 'Generate diagrams and flowcharts from natural language.',
  }),
  figma: msg({
    id: 'skill.description.figma',
    message: 'Use Figma MCP for design-to-code work',
  }),
  'figma-implement-design': msg({
    id: 'skill.description.figma-implement-design',
    message: 'Turn Figma designs into production-ready code',
  }),
  'find-docs': msg({
    id: 'skill.description.find-docs',
    message: 'Look up latest docs and code examples for any library.',
  }),
  'find-skills': msg({
    id: 'skill.description.find-skills',
    message: 'Discover and install skills from the open agent skills ecosystem.',
  }),
  firecrawl: msg({
    id: 'skill.description.firecrawl',
    message: 'Search the web, scrape pages, and crawl sites.',
  }),
  'flutter-architecting-apps': msg({
    id: 'skill.description.flutter-architecting-apps',
    message: 'Architect Flutter apps with a layered approach.',
  }),
  'frontend-design': msg({
    id: 'skill.description.frontend-design',
    message: 'Visually polish or restyle an existing UI element when explicitly asked.',
  }),
  'frontend-slides': msg({
    id: 'skill.description.frontend-slides',
    message: 'Create animation-rich HTML presentations or convert PowerPoint files.',
  }),
  'gh-address-comments': msg({
    id: 'skill.description.gh-address-comments',
    message: 'Help respond to review comments and issues on the current GitHub pull request.',
  }),
  'gh-cli': msg({
    id: 'skill.description.gh-cli',
    message: 'Comprehensive GitHub CLI (gh) command reference.',
  }),
  'gh-fix-ci': msg({
    id: 'skill.description.gh-fix-ci',
    message: 'Helps you understand and fix failed checks on GitHub pull requests.',
  }),
  'git-commit': msg({
    id: 'skill.description.git-commit',
    message: 'Generate smart conventional commit messages from diffs.',
  }),
  'graphql-operations': msg({
    id: 'skill.description.graphql-operations',
    message: 'Write optimized GraphQL queries, mutations, and fragments.',
  }),
  'graphql-schema': msg({
    id: 'skill.description.graphql-schema',
    message: 'Design robust GraphQL schemas with best practices.',
  }),
  'hugging-face-model-trainer': msg({
    id: 'skill.description.hugging-face-model-trainer',
    message: 'Fine-tune LLMs on HuggingFace cloud GPUs.',
  }),
  imagegen: msg({
    id: 'skill.description.imagegen',
    message: 'Generate and edit images via OpenAI Image API',
  }),
  'jupyter-notebook': msg({
    id: 'skill.description.jupyter-notebook',
    message:
      'Create, scaffold, or edit clean, well-structured Jupyter notebooks for experiments and tutorials.',
  }),
  'langchain-rag': msg({
    id: 'skill.description.langchain-rag',
    message: 'Build RAG pipelines with LangChain.',
  }),
  linear: msg({
    id: 'skill.description.linear',
    message: 'Manage Linear issues in Verdent',
  }),
  'mcp-builder': msg({
    id: 'skill.description.mcp-builder',
    message:
      'Guidance for building high-quality MCP servers that let LLMs safely and effectively interact with external services.',
  }),
  'netlify-deploy': msg({
    id: 'skill.description.netlify-deploy',
    message: 'Deploy web projects to Netlify with the Netlify CLI',
  }),
  'notion-knowledge-capture': msg({
    id: 'skill.description.notion-knowledge-capture',
    message: 'Capture conversations into structured Notion pages',
  }),
  'notion-meeting-intelligence': msg({
    id: 'skill.description.notion-meeting-intelligence',
    message: 'Prepare meeting materials with Notion context',
  }),
  'notion-research-documentation': msg({
    id: 'skill.description.notion-research-documentation',
    message: 'Research Notion content and produce briefs/reports',
  }),
  'notion-spec-to-implementation': msg({
    id: 'skill.description.notion-spec-to-implementation',
    message: 'Turn Notion specs into implementation plans, tasks, and progress tracking',
  }),
  nuxt: msg({
    id: 'skill.description.nuxt',
    message: 'Build full-stack Vue apps with Nuxt.',
  }),
  playwright: msg({
    id: 'skill.description.playwright',
    message: 'Automate real browsers from the terminal',
  }),
  playwriter: msg({
    id: 'skill.description.playwriter',
    message: 'Control your Chrome browser via Playwriter extension.',
  }),
  'pr-creator': msg({
    id: 'skill.description.pr-creator',
    message: 'Create high-quality Pull Requests following repo standards.',
  }),
  prd: msg({
    id: 'skill.description.prd',
    message: 'Generate production-grade Product Requirements Documents.',
  }),
  'prisma-database-setup': msg({
    id: 'skill.description.prisma-database-setup',
    message: 'Set up and configure Prisma ORM with any database.',
  }),
  'pulumi-best-practices': msg({
    id: 'skill.description.pulumi-best-practices',
    message: 'Write reliable infrastructure-as-code with Pulumi.',
  }),
  'react-native-best-practices': msg({
    id: 'skill.description.react-native-best-practices',
    message: 'Optimize React Native app performance and bundle size.',
  }),
  'redis-development': msg({
    id: 'skill.description.redis-development',
    message: 'Optimize Redis data structures, queries, and caching.',
  }),
  refactor: msg({
    id: 'skill.description.refactor',
    message: 'Improve code structure without changing behavior.',
  }),
  'render-deploy': msg({
    id: 'skill.description.render-deploy',
    message: 'Deploy applications to Render with Blueprint generation',
  }),
  'runtime-error-triage': msg({
    id: 'skill.description.runtime-error-triage',
    message: 'Triage and prioritize runtime errors from logs and stack traces.',
  }),
  'rust-best-practices': msg({
    id: 'skill.description.rust-best-practices',
    message: 'Write idiomatic and performant Rust code.',
  }),
  screenshot: msg({
    id: 'skill.description.screenshot',
    message: 'Capture screenshots',
  }),
  'security-best-practices': msg({
    id: 'skill.description.security-best-practices',
    message: 'Security reviews and secure-by-default guidance',
  }),
  'security-ownership-map': msg({
    id: 'skill.description.security-ownership-map',
    message: 'Analyze git repos for security ownership and bus factor',
  }),
  'security-threat-model': msg({
    id: 'skill.description.security-threat-model',
    message: 'Repo-grounded threat modeling and abuse-path analysis',
  }),
  semgrep: msg({
    id: 'skill.description.semgrep',
    message: 'Run static analysis security scans with Semgrep.',
  }),
  'sentry-fix-issues': msg({
    id: 'skill.description.sentry-fix-issues',
    message: 'Debug and fix production issues from Sentry.',
  }),
  'shadcn-ui': msg({
    id: 'skill.description.shadcn-ui',
    message: 'Integrate and customize shadcn/ui components.',
  }),
  'skill-creator': msg({
    id: 'skill.description.skill-creator',
    message: 'Create skills simply by chatting with Verdent.',
  }),
  'slack-gif-creator': msg({
    id: 'skill.description.slack-gif-creator',
    message: 'Create animated GIFs optimized for Slack',
  }),
  speech: msg({
    id: 'skill.description.speech',
    message: 'Convert text to speech via OpenAI Audio API',
  }),
  'supabase-postgres-best-practices': msg({
    id: 'skill.description.supabase-postgres-best-practices',
    message: 'Optimize Postgres queries and schema with Supabase best practices.',
  }),
  'terraform-style-guide': msg({
    id: 'skill.description.terraform-style-guide',
    message: 'Write Terraform HCL following HashiCorp conventions.',
  }),
  'theme-factory': msg({
    id: 'skill.description.theme-factory',
    message: 'Apply pre-set or custom themes to slides, docs, and pages',
  }),
  transcribe: msg({
    id: 'skill.description.transcribe',
    message: 'Transcribe audio with optional speaker diarization',
  }),
  'vercel-composition-patterns': msg({
    id: 'skill.description.vercel-composition-patterns',
    message: 'Scalable React component architecture and composition patterns.',
  }),
  'vercel-deploy': msg({
    id: 'skill.description.vercel-deploy',
    message: 'Deploy apps and agents with zero configuration on Vercel. No account required.',
  }),
  'vercel-react-best-practices': msg({
    id: 'skill.description.vercel-react-best-practices',
    message: "Optimize React and Next.js performance with Vercel's guidelines.",
  }),
  'web-perf': msg({
    id: 'skill.description.web-perf',
    message: 'Audit and optimize web performance with Core Web Vitals.',
  }),
  'webapp-testing': msg({
    id: 'skill.description.webapp-testing',
    message: 'Automatically tests web apps and helps AI find and fix bugs faster.',
  }),
  'whatsapp-bot-scaffold': msg({
    id: 'skill.description.whatsapp-bot-scaffold',
    message: 'Scaffold a WhatsApp bot using Meta Cloud API for Brazilian market.',
  }),
  'whatsapp-brazil-knowledge': msg({
    id: 'skill.description.whatsapp-brazil-knowledge',
    message: 'Reference for WhatsApp Business API best practices in Brazil.',
  }),
  'workers-best-practices': msg({
    id: 'skill.description.workers-best-practices',
    message: 'Write production-grade Cloudflare Workers code.',
  }),
};

export interface SkillDescriptionFormatter {
  _(descriptor: MessageDescriptor): string;
}

export function getSkillDescription(
  skill: SkillDescriptionSource,
  i18n: SkillDescriptionFormatter,
): string {
  const descriptor = SKILL_DESCRIPTION_I18N[skill.name];
  return descriptor ? i18n._(descriptor) : skill.description;
}
