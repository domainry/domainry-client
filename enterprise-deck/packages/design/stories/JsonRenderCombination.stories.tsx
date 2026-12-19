import type { Meta, StoryObj } from '@storybook/react';
import { Renderer, JSONUIProvider } from '@json-render/react';
import type { Spec } from '@json-render/core';
import { taskflowRegistry } from '@json-render/taskflow/registry';

// ---------------------------------------------------------------------------
// Wrapper
// ---------------------------------------------------------------------------

function JsonRenderPreview({ spec }: { spec: Spec }) {
  return (
    <div style={{ maxWidth: 640 }}>
      <JSONUIProvider registry={taskflowRegistry} initialState={spec.state}>
        <Renderer spec={spec} registry={taskflowRegistry} />
      </JSONUIProvider>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Story setup
// ---------------------------------------------------------------------------

const meta: Meta<typeof JsonRenderPreview> = {
  title: 'JSON Render/Combination',
  component: JsonRenderPreview,
  parameters: { layout: 'padded' },
};

export default meta;
type Story = StoryObj<typeof JsonRenderPreview>;

// ---------------------------------------------------------------------------
// 1. Dashboard — StatCards + Charts + Timeline
// ---------------------------------------------------------------------------

const dashboardSpec: Spec = {
  root: 'board',
  elements: {
    board: {
      type: 'Board',
      props: { layout: 'column' },
      children: ['heading', 'stats-row', 'divider-1', 'charts-row', 'divider-2', 'timeline'],
    },
    heading: {
      type: 'Text',
      props: { content: 'Project Dashboard', variant: 'heading', level: 3 },
      children: [],
    },
    'stats-row': {
      type: 'Board',
      props: { layout: 'masonry' },
      children: ['stat-1', 'stat-2', 'stat-3', 'stat-4'],
    },
    'stat-1': {
      type: 'StatCard',
      props: {
        label: 'Total Tasks',
        value: 128,
        icon: '\uD83D\uDCCB',
        trend: 'up',
        trendLabel: '+12%',
      },
      children: [],
    },
    'stat-2': {
      type: 'StatCard',
      props: { label: 'Completed', value: 96, icon: '\u2705', trend: 'up', trendLabel: '+8%' },
      children: [],
    },
    'stat-3': {
      type: 'StatCard',
      props: { label: 'In Progress', value: 24, icon: '\u23F3', trend: 'flat', trendLabel: 'same' },
      children: [],
    },
    'stat-4': {
      type: 'StatCard',
      props: { label: 'Blocked', value: 8, icon: '\uD83D\uDEA8', trend: 'down', trendLabel: '-3' },
      children: [],
    },
    'divider-1': { type: 'Divider', props: { label: 'Analytics' }, children: [] },
    'charts-row': {
      type: 'Board',
      props: { layout: 'masonry' },
      children: ['bar-chart', 'donut-chart'],
    },
    'bar-chart': {
      type: 'BarChart',
      props: {
        title: 'Tasks by Module',
        items: [
          { label: 'Frontend', value: 42, color: 'info' },
          { label: 'Backend', value: 35, color: 'success' },
          { label: 'DevOps', value: 28, color: 'warning' },
          { label: 'Testing', value: 18, color: 'error' },
          { label: 'Docs', value: 5, color: 'neutral' },
        ],
      },
      children: [],
    },
    'donut-chart': {
      type: 'DonutChart',
      props: {
        title: 'Status Distribution',
        segments: [
          { label: 'Done', value: 96, color: 'success' },
          { label: 'In Progress', value: 24, color: 'info' },
          { label: 'Blocked', value: 8, color: 'error' },
        ],
      },
      children: [],
    },
    'divider-2': { type: 'Divider', props: {}, children: [] },
    timeline: {
      type: 'Timeline',
      props: {
        events: [
          {
            title: 'v2.0 Released',
            description: 'Major release with new dashboard',
            timestamp: '2h ago',
            status: 'done',
          },
          {
            title: 'API Migration',
            description: 'Migrating to tRPC endpoints',
            timestamp: 'now',
            status: 'in_progress',
          },
          {
            title: 'Performance Audit',
            description: 'Bundle size and load time optimization',
            status: 'todo',
          },
        ],
      },
      children: [],
    },
  },
};

export const Dashboard: Story = { args: { spec: dashboardSpec } };

// ---------------------------------------------------------------------------
// 2. Task Board — Board > Columns > Cards with Tags & Badges
// ---------------------------------------------------------------------------

const taskBoardSpec: Spec = {
  root: 'board',
  elements: {
    board: {
      type: 'Board',
      props: { layout: 'masonry' },
      children: ['col-todo', 'col-progress', 'col-done'],
    },
    'col-todo': { type: 'Column', props: { title: 'To Do' }, children: ['card-1', 'card-2'] },
    'col-progress': { type: 'Column', props: { title: 'In Progress' }, children: ['card-3'] },
    'col-done': { type: 'Column', props: { title: 'Done' }, children: ['card-4', 'card-5'] },
    'card-1': {
      type: 'Card',
      props: { id: '1', title: 'Implement auth flow', status: 'todo', subtitle: 'OAuth2 + PKCE' },
      children: ['tags-1'],
    },
    'tags-1': {
      type: 'TagList',
      props: { tags: ['auth', 'frontend', 'high-priority'] },
      children: [],
    },
    'card-2': {
      type: 'Card',
      props: { id: '2', title: 'Add dark mode toggle', status: 'todo' },
      children: ['tags-2'],
    },
    'tags-2': { type: 'TagList', props: { tags: ['ui', 'theme'] }, children: [] },
    'card-3': {
      type: 'Card',
      props: {
        id: '3',
        title: 'Database migration',
        status: 'in_progress',
        subtitle: 'SQLite to Drizzle ORM',
      },
      children: ['tags-3', 'badge-3'],
    },
    'tags-3': { type: 'TagList', props: { tags: ['backend', 'database'] }, children: [] },
    'badge-3': { type: 'Badge', props: { label: 'In Progress', variant: 'info' }, children: [] },
    'card-4': {
      type: 'Card',
      props: { id: '4', title: 'Setup CI/CD pipeline', status: 'done' },
      children: ['badge-4'],
    },
    'badge-4': { type: 'Badge', props: { label: 'Completed', variant: 'success' }, children: [] },
    'card-5': {
      type: 'Card',
      props: { id: '5', title: 'Add rate limiting', status: 'done' },
      children: ['tags-5'],
    },
    'tags-5': { type: 'TagList', props: { tags: ['api', 'security'] }, children: [] },
  },
};

export const TaskBoard: Story = { args: { spec: taskBoardSpec } };

// ---------------------------------------------------------------------------
// 3. Data Visualization — Table + ProgressBars + LineChart + StackedBar
// ---------------------------------------------------------------------------

const dataVizSpec: Spec = {
  root: 'root',
  elements: {
    root: {
      type: 'Board',
      props: { layout: 'column' },
      children: [
        'table',
        'divider',
        'progress-section',
        'divider2',
        'line-chart',
        'divider3',
        'stacked',
      ],
    },
    table: {
      type: 'DataTable',
      props: {
        caption: 'Monthly Performance',
        columns: [
          { key: 'month', label: 'Month' },
          { key: 'tasks', label: 'Tasks', align: 'right' },
          { key: 'completed', label: 'Completed', align: 'right' },
          { key: 'rate', label: 'Rate', align: 'right' },
        ],
        rows: [
          { month: 'January', tasks: 45, completed: 38, rate: '84%' },
          { month: 'February', tasks: 52, completed: 48, rate: '92%' },
          { month: 'March', tasks: 61, completed: 55, rate: '90%' },
          { month: 'April', tasks: 48, completed: 42, rate: '88%' },
        ],
      },
      children: [],
    },
    divider: { type: 'Divider', props: { label: 'Progress' }, children: [] },
    'progress-section': {
      type: 'Board',
      props: { layout: 'column' },
      children: ['progress-1', 'progress-2', 'progress-3'],
    },
    'progress-1': {
      type: 'ProgressBar',
      props: { value: 85, label: 'Frontend', color: 'info', showValue: true },
      children: [],
    },
    'progress-2': {
      type: 'ProgressBar',
      props: { value: 65, label: 'Backend', color: 'success', showValue: true },
      children: [],
    },
    'progress-3': {
      type: 'ProgressBar',
      props: { value: 40, label: 'Testing', color: 'warning', showValue: true },
      children: [],
    },
    divider2: { type: 'Divider', props: {}, children: [] },
    'line-chart': {
      type: 'LineChart',
      props: {
        title: 'Weekly Trend',
        labels: ['W1', 'W2', 'W3', 'W4', 'W5', 'W6'],
        series: [
          { label: 'Created', data: [12, 18, 15, 22, 19, 25], color: 'info' },
          { label: 'Resolved', data: [8, 14, 16, 18, 20, 23], color: 'success' },
        ],
      },
      children: [],
    },
    divider3: { type: 'Divider', props: {}, children: [] },
    stacked: {
      type: 'StackedBar',
      props: {
        title: 'Task Types by Team',
        categories: ['Alpha', 'Beta', 'Gamma'],
        series: [
          { label: 'Bug', values: [5, 8, 3], color: 'error' },
          { label: 'Feature', values: [12, 6, 15], color: 'info' },
          { label: 'Chore', values: [4, 3, 2], color: 'neutral' },
        ],
      },
      children: [],
    },
  },
};

export const DataVisualization: Story = { args: { spec: dataVizSpec } };

// ---------------------------------------------------------------------------
// 4. Content Page — Text + Callout + List + Accordion + CodeBlock + KeyValue + Gauge
// ---------------------------------------------------------------------------

const contentSpec: Spec = {
  root: 'root',
  elements: {
    root: {
      type: 'Board',
      props: { layout: 'column' },
      children: [
        'heading',
        'callout-info',
        'callout-warn',
        'list',
        'divider',
        'accordion',
        'divider2',
        'code',
        'divider3',
        'kv',
        'divider4',
        'gauge-row',
      ],
    },
    heading: {
      type: 'Text',
      props: { content: 'Component Gallery', variant: 'heading', level: 3 },
      children: [],
    },
    'callout-info': {
      type: 'Callout',
      props: {
        title: 'Info',
        content: 'This is an informational callout with helpful context.',
        variant: 'info',
      },
      children: [],
    },
    'callout-warn': {
      type: 'Callout',
      props: {
        title: 'Warning',
        content: 'Be careful — this operation cannot be undone.',
        variant: 'warning',
      },
      children: [],
    },
    list: {
      type: 'List',
      props: {
        items: [
          { label: 'Setup project structure', status: 'done' },
          {
            label: 'Implement core logic',
            description: 'State management and rendering',
            status: 'in_progress',
          },
          { label: 'Write tests', status: 'todo' },
          { label: 'Deploy to production', status: 'todo' },
        ],
      },
      children: [],
    },
    divider: { type: 'Divider', props: { label: 'Accordion' }, children: [] },
    accordion: {
      type: 'Accordion',
      props: {
        items: [
          {
            title: 'What is json-render?',
            content:
              'A JSON-driven UI rendering engine that converts spec objects into React components.',
          },
          {
            title: 'How does the registry work?',
            content:
              'The registry maps component type strings to React components. Each component receives standardized props via ComponentRenderProps.',
          },
          {
            title: 'Can I create custom components?',
            content:
              'Yes! Simply add a new entry to the ComponentRegistry with your component type name and renderer function.',
          },
        ],
        defaultOpen: 0,
      },
      children: [],
    },
    divider2: { type: 'Divider', props: {}, children: [] },
    code: {
      type: 'CodeBlock',
      props: {
        title: 'example.ts',
        language: 'TypeScript',
        code: 'const spec: Spec = {\n  root: "main",\n  elements: {\n    main: {\n      type: "Text",\n      props: { content: "Hello World" },\n    },\n  },\n};',
      },
      children: [],
    },
    divider3: { type: 'Divider', props: {}, children: [] },
    kv: {
      type: 'KeyValue',
      props: {
        items: [
          { key: 'Version', value: '2.0.0' },
          { key: 'Framework', value: 'React 18' },
          { key: 'Renderer', value: 'json-render' },
          { key: 'Components', value: '26 types' },
        ],
      },
      children: [],
    },
    divider4: { type: 'Divider', props: {}, children: [] },
    'gauge-row': {
      type: 'Board',
      props: { layout: 'masonry' },
      children: ['gauge-1', 'gauge-2'],
    },
    'gauge-1': {
      type: 'Gauge',
      props: { value: 72, max: 100, target: 90, label: 'Performance', color: 'info' },
      children: [],
    },
    'gauge-2': {
      type: 'Gauge',
      props: { value: 45, max: 100, target: 80, label: 'Coverage', color: 'warning' },
      children: [],
    },
  },
};

export const ContentPage: Story = { args: { spec: contentSpec } };

// ---------------------------------------------------------------------------
// 5. Tabbed Layout — TabGroup wrapping different combinations
// ---------------------------------------------------------------------------

const tabbedSpec: Spec = {
  root: 'tabs',
  elements: {
    tabs: {
      type: 'TabGroup',
      props: {},
      children: ['tab-overview', 'tab-details', 'tab-logs'],
    },
    'tab-overview': {
      type: 'TabPanel',
      props: { label: 'Overview' },
      children: ['overview-board'],
    },
    'overview-board': {
      type: 'Board',
      props: { layout: 'column' },
      children: ['overview-text', 'overview-kv', 'overview-donut'],
    },
    'overview-text': {
      type: 'Text',
      props: {
        content: 'Project is running smoothly with 96% task completion rate.',
        variant: 'body',
      },
      children: [],
    },
    'overview-kv': {
      type: 'KeyValue',
      props: {
        layout: 'inline',
        items: [
          { key: 'Status', value: 'Active' },
          { key: 'Sprint', value: '#14' },
          { key: 'Team', value: '8 members' },
        ],
      },
      children: [],
    },
    'overview-donut': {
      type: 'DonutChart',
      props: {
        segments: [
          { label: 'Done', value: 96, color: 'success' },
          { label: 'In Progress', value: 24, color: 'info' },
          { label: 'Blocked', value: 8, color: 'error' },
        ],
      },
      children: [],
    },
    'tab-details': { type: 'TabPanel', props: { label: 'Details' }, children: ['details-board'] },
    'details-board': {
      type: 'Board',
      props: { layout: 'column' },
      children: ['details-list', 'details-table'],
    },
    'details-list': {
      type: 'List',
      props: {
        items: [
          { label: 'Authentication module', status: 'done' },
          { label: 'Data pipeline', status: 'in_progress' },
          { label: 'Analytics dashboard', status: 'todo' },
        ],
      },
      children: [],
    },
    'details-table': {
      type: 'DataTable',
      props: {
        columns: [
          { key: 'module', label: 'Module' },
          { key: 'owner', label: 'Owner' },
          { key: 'status', label: 'Status' },
        ],
        rows: [
          { module: 'Auth', owner: 'Alice', status: 'Done' },
          { module: 'Pipeline', owner: 'Bob', status: 'In Progress' },
          { module: 'Dashboard', owner: 'Charlie', status: 'Planned' },
        ],
        compact: true,
      },
      children: [],
    },
    'tab-logs': { type: 'TabPanel', props: { label: 'Logs' }, children: ['logs-board'] },
    'logs-board': {
      type: 'Board',
      props: { layout: 'column' },
      children: ['logs-callout', 'logs-timeline'],
    },
    'logs-callout': {
      type: 'Callout',
      props: {
        title: 'Latest Build',
        content: 'Build #142 passed all checks.',
        variant: 'success',
      },
      children: [],
    },
    'logs-timeline': {
      type: 'Timeline',
      props: {
        events: [
          { title: 'Build #142 passed', timestamp: '5m ago', status: 'done' },
          { title: 'Deploying to staging', timestamp: 'now', status: 'in_progress' },
          { title: 'Production deploy', status: 'todo' },
        ],
      },
      children: [],
    },
  },
};

export const TabbedLayout: Story = { args: { spec: tabbedSpec } };

// ---------------------------------------------------------------------------
// 6. Card Detail — Single rich card with nested components
// ---------------------------------------------------------------------------

const cardDetailSpec: Spec = {
  root: 'card',
  elements: {
    card: {
      type: 'Card',
      props: {
        id: 'detail',
        title: 'Database Migration Plan',
        status: 'in_progress',
        subtitle: 'Migrate from raw SQL to Drizzle ORM',
        icon: '\uD83D\uDDC4\uFE0F',
      },
      children: ['tags', 'divider', 'progress', 'divider2', 'steps', 'divider3', 'actions'],
    },
    tags: {
      type: 'TagList',
      props: { tags: ['backend', 'database', 'drizzle', 'migration'] },
      children: [],
    },
    divider: { type: 'Divider', props: {}, children: [] },
    progress: {
      type: 'ProgressBar',
      props: { value: 60, label: 'Migration Progress', color: 'info', showValue: true },
      children: [],
    },
    divider2: { type: 'Divider', props: {}, children: [] },
    steps: {
      type: 'List',
      props: {
        items: [
          { label: 'Schema definition', status: 'done' },
          { label: 'Migration scripts', status: 'done' },
          {
            label: 'Data validation',
            description: 'Verify data integrity after migration',
            status: 'in_progress',
          },
          { label: 'Production rollout', status: 'todo' },
        ],
      },
      children: [],
    },
    divider3: { type: 'Divider', props: {}, children: [] },
    actions: {
      type: 'ActionBar',
      props: {
        actions: [{ label: 'Run Migration' }, { label: 'View Diff' }],
      },
      children: [],
    },
  },
};

export const CardDetail: Story = { args: { spec: cardDetailSpec } };
