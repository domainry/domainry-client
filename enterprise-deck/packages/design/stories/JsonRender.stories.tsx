import type { Spec } from '@json-render/core';
import { JSONUIProvider, Renderer } from '@json-render/react';
import { taskflowRegistry } from '@json-render/taskflow/registry';
import type { Meta, StoryObj } from '@storybook/react';
import { useCallback, useState, type ChangeEvent } from 'react';

// ---------------------------------------------------------------------------
// Wrapper: renders a single Spec via the real json-render pipeline
// ---------------------------------------------------------------------------

function JsonRenderPreview({ spec }: { spec: Spec }) {
  return (
    <div style={{ maxWidth: 480 }}>
      <JSONUIProvider registry={taskflowRegistry} initialState={spec.state}>
        <Renderer spec={spec} registry={taskflowRegistry} />
      </JSONUIProvider>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Playground: editable JSON + live preview
// ---------------------------------------------------------------------------

function Playground({ defaultSpec }: { defaultSpec: Spec }) {
  const [jsonText, setJsonText] = useState(() => JSON.stringify(defaultSpec, null, 2));
  const [spec, setSpec] = useState<Spec | null>(defaultSpec);
  const [error, setError] = useState<string | null>(null);

  const handleChange = useCallback((e: ChangeEvent<HTMLTextAreaElement>) => {
    const text = e.target.value;
    setJsonText(text);
    try {
      const parsed = JSON.parse(text) as Spec;
      if (parsed.root && parsed.elements) {
        setSpec(parsed);
        setError(null);
      } else {
        setError('Missing required fields: root, elements');
      }
    } catch (err) {
      setError((err as Error).message);
    }
  }, []);

  return (
    <div style={{ display: 'flex', gap: 16, minHeight: '60vh' }}>
      <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 8, minWidth: 0 }}>
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            padding: '0 4px',
          }}
        >
          <span style={{ fontWeight: 600, fontSize: 13, color: '#666' }}>JSON Spec</span>
          {error && (
            <span style={{ color: '#e53e3e', fontSize: 11, maxWidth: 300, textAlign: 'right' }}>
              {error}
            </span>
          )}
        </div>
        <textarea
          value={jsonText}
          onChange={handleChange}
          spellCheck={false}
          style={{
            flex: 1,
            fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace',
            fontSize: 12,
            lineHeight: '18px',
            padding: 12,
            border: `1px solid ${error ? '#e53e3e' : '#e2e8f0'}`,
            borderRadius: 8,
            resize: 'none',
            outline: 'none',
            backgroundColor: '#fafafa',
            color: '#1a202c',
            tabSize: 2,
          }}
        />
      </div>
      <div
        style={{
          flex: 1,
          overflow: 'auto',
          padding: 20,
          border: '1px solid #e2e8f0',
          borderRadius: 8,
          backgroundColor: '#fff',
          minWidth: 0,
        }}
      >
        {spec ? (
          <JsonRenderPreview spec={spec} />
        ) : (
          <div style={{ color: '#a0aec0', textAlign: 'center', padding: 40 }}>
            Enter a valid JSON spec
          </div>
        )}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Helper: wrap a single element into a minimal Spec
// ---------------------------------------------------------------------------

function single(type: string, props: Record<string, unknown>, children?: string[]): Spec {
  return { root: 'main', elements: { main: { type, props, children: children ?? [] } } };
}

function withChildren(
  rootType: string,
  rootProps: Record<string, unknown>,
  kids: Record<string, { type: string; props: Record<string, unknown>; children?: string[] }>,
): Spec {
  const childIds = Object.keys(kids);
  const elements: Spec['elements'] = {
    main: { type: rootType, props: rootProps, children: childIds },
  };
  for (const [id, def] of Object.entries(kids)) {
    elements[id] = { type: def.type, props: def.props, children: def.children ?? [] };
  }
  return { root: 'main', elements };
}

// ---------------------------------------------------------------------------
// Story setup
// ---------------------------------------------------------------------------

const meta: Meta<typeof JsonRenderPreview> = {
  title: 'JSON Render/Atoms',
  component: JsonRenderPreview,
  parameters: { layout: 'padded' },
};

export default meta;
type Story = StoryObj<typeof JsonRenderPreview>;

// ---------------------------------------------------------------------------
// 1. Board
// ---------------------------------------------------------------------------
export const Board: Story = {
  args: {
    spec: withChildren(
      'Board',
      { title: 'Board Example', layout: 'masonry' },
      {
        a: { type: 'Text', props: { content: 'Child A', variant: 'body' } },
        b: { type: 'Text', props: { content: 'Child B', variant: 'body' } },
      },
    ),
  },
};

// ---------------------------------------------------------------------------
// 2. Column
// ---------------------------------------------------------------------------
export const Column: Story = {
  args: {
    spec: withChildren(
      'Column',
      { title: 'Column Title' },
      {
        a: { type: 'Badge', props: { label: 'Item 1', variant: 'info' } },
        b: { type: 'Badge', props: { label: 'Item 2', variant: 'success' } },
        c: { type: 'Badge', props: { label: 'Item 3', variant: 'warning' } },
      },
    ),
  },
};

// ---------------------------------------------------------------------------
// 3. Card
// ---------------------------------------------------------------------------
export const Card: Story = {
  args: {
    spec: single('Card', {
      id: '1',
      title: 'Implement auth flow',
      status: 'in_progress',
      subtitle: 'OAuth2 + PKCE',
      icon: '\uD83D\uDD10',
    }),
  },
};

// ---------------------------------------------------------------------------
// 4. Badge
// ---------------------------------------------------------------------------
export const BadgeInfo: Story = {
  name: 'Badge (info)',
  args: { spec: single('Badge', { label: 'Info', variant: 'info' }) },
};
export const BadgeSuccess: Story = {
  name: 'Badge (success)',
  args: { spec: single('Badge', { label: 'Success', variant: 'success' }) },
};
export const BadgeWarning: Story = {
  name: 'Badge (warning)',
  args: { spec: single('Badge', { label: 'Warning', variant: 'warning' }) },
};
export const BadgeError: Story = {
  name: 'Badge (error)',
  args: { spec: single('Badge', { label: 'Error', variant: 'error' }) },
};
export const BadgeNeutral: Story = {
  name: 'Badge (neutral)',
  args: { spec: single('Badge', { label: 'Neutral', variant: 'neutral' }) },
};

// ---------------------------------------------------------------------------
// 5. TagList
// ---------------------------------------------------------------------------
export const TagList: Story = {
  args: {
    spec: single('TagList', {
      tags: [
        { key: 'project', label: 'Snake game', icon: 'folder' },
        { key: 'branch', label: 'fenji-17.8', icon: 'branch' },
        { key: 'tag', label: 'high-priority', icon: 'tag' },
        'frontend',
        'auth',
      ],
    }),
  },
};

// ---------------------------------------------------------------------------
// 6. ActionBar
// ---------------------------------------------------------------------------
export const ActionBar: Story = {
  args: {
    spec: single('ActionBar', {
      actions: [
        { label: 'Run', actionType: 'execute' },
        { label: 'View Details', actionType: 'view' },
        { label: 'Disabled', disabled: true },
      ],
    }),
  },
};

// ---------------------------------------------------------------------------
// 7. Text (heading)
// ---------------------------------------------------------------------------
export const TextHeading: Story = {
  name: 'Text (heading)',
  args: { spec: single('Text', { content: 'Heading Level 3', variant: 'heading', level: 3 }) },
};

// ---------------------------------------------------------------------------
// 8. Text (body)
// ---------------------------------------------------------------------------
export const TextBody: Story = {
  name: 'Text (body)',
  args: {
    spec: single('Text', {
      content: 'This is body text with the default variant.',
      variant: 'body',
    }),
  },
};

// ---------------------------------------------------------------------------
// 9. Text (caption)
// ---------------------------------------------------------------------------
export const TextCaption: Story = {
  name: 'Text (caption)',
  args: {
    spec: single('Text', {
      content: 'This is a caption — smaller and italic.',
      variant: 'caption',
    }),
  },
};

// ---------------------------------------------------------------------------
// 10. Text (code)
// ---------------------------------------------------------------------------
export const TextCode: Story = {
  name: 'Text (code)',
  args: { spec: single('Text', { content: 'const x = 42;', variant: 'code' }) },
};

// ---------------------------------------------------------------------------
// 11. List
// ---------------------------------------------------------------------------
export const List: Story = {
  args: {
    spec: single('List', {
      items: [
        { label: 'Setup project', status: 'done' },
        {
          label: 'Implement core logic',
          description: 'State management and rendering',
          status: 'in_progress',
        },
        { label: 'Write tests', status: 'todo' },
        { label: 'Deploy', status: 'todo' },
      ],
    }),
  },
};

// ---------------------------------------------------------------------------
// 12. EmptyState
// ---------------------------------------------------------------------------
export const EmptyStateDefault: Story = {
  name: 'EmptyState (default)',
  args: {
    spec: single('EmptyState', {
      message: 'No activity yet',
      description: `Set Up Your View
        See live progress and results in the format that works best for you.
        Customize Your View`,
    }),
  },
};
export const EmptyStateSearch: Story = {
  name: 'EmptyState (search)',
  args: { spec: single('EmptyState', { message: 'No results found', icon: 'search' }) },
};
export const EmptyStateFilter: Story = {
  name: 'EmptyState (filter)',
  args: {
    spec: single('EmptyState', { message: 'No matches for current filter', icon: 'filter' }),
  },
};

// ---------------------------------------------------------------------------
// 13. DataTable
// ---------------------------------------------------------------------------
export const DataTable: Story = {
  args: {
    spec: single('DataTable', {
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
      ],
    }),
  },
};

// ---------------------------------------------------------------------------
// 14. BarChart
// ---------------------------------------------------------------------------
export const BarChart: Story = {
  args: {
    spec: single('BarChart', {
      title: 'Tasks by Module',
      items: [
        { label: 'Frontend', value: 42, color: 'info' },
        { label: 'Backend', value: 35, color: 'success' },
        { label: 'DevOps', value: 28, color: 'warning' },
        { label: 'Testing', value: 18, color: 'error' },
        { label: 'Docs', value: 5, color: 'neutral' },
      ],
    }),
  },
};

// ---------------------------------------------------------------------------
// 15. DonutChart
// ---------------------------------------------------------------------------
export const DonutChart: Story = {
  args: {
    spec: single('DonutChart', {
      title: 'Status Distribution',
      segments: [
        { label: 'Done', value: 96, color: 'success' },
        { label: 'In Progress', value: 24, color: 'info' },
        { label: 'Blocked', value: 8, color: 'error' },
      ],
    }),
  },
};

// ---------------------------------------------------------------------------
// 16. ProgressBar
// ---------------------------------------------------------------------------
export const ProgressBar: Story = {
  args: {
    spec: single('ProgressBar', {
      value: 72,
      max: 100,
      label: 'Upload Progress',
      color: 'info',
      showValue: true,
    }),
  },
};

// ---------------------------------------------------------------------------
// 17. TabGroup + TabPanel
// ---------------------------------------------------------------------------
export const TabGroup: Story = {
  args: {
    spec: {
      root: 'tabs',
      elements: {
        tabs: { type: 'TabGroup', props: {}, children: ['tab1', 'tab2', 'tab3'] },
        tab1: { type: 'TabPanel', props: { label: 'Overview' }, children: ['tab1-content'] },
        'tab1-content': {
          type: 'Text',
          props: { content: 'Overview panel content.', variant: 'body' },
          children: [],
        },
        tab2: { type: 'TabPanel', props: { label: 'Details' }, children: ['tab2-content'] },
        'tab2-content': {
          type: 'Text',
          props: { content: 'Details panel content.', variant: 'body' },
          children: [],
        },
        tab3: { type: 'TabPanel', props: { label: 'Logs' }, children: ['tab3-content'] },
        'tab3-content': {
          type: 'Text',
          props: { content: 'Logs panel content.', variant: 'body' },
          children: [],
        },
      },
    },
  },
};

// ---------------------------------------------------------------------------
// 18. StatCard
// ---------------------------------------------------------------------------
export const StatCard: Story = {
  args: {
    spec: single('StatCard', {
      label: 'Total Tasks',
      value: 128,
      icon: '\uD83D\uDCCB',
      trend: 'up',
      trendLabel: '+12%',
    }),
  },
};

// ---------------------------------------------------------------------------
// 19. Timeline
// ---------------------------------------------------------------------------
export const Timeline: Story = {
  args: {
    spec: single('Timeline', {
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
        { title: 'Performance Audit', description: 'Bundle size optimization', status: 'todo' },
      ],
    }),
  },
};

// ---------------------------------------------------------------------------
// 20. Callout
// ---------------------------------------------------------------------------
export const CalloutInfo: Story = {
  name: 'Callout (info)',
  args: {
    spec: single('Callout', {
      title: 'Info',
      content: 'This is an informational callout.',
      variant: 'info',
    }),
  },
};
export const CalloutWarning: Story = {
  name: 'Callout (warning)',
  args: {
    spec: single('Callout', {
      title: 'Warning',
      content: 'Be careful with this operation.',
      variant: 'warning',
    }),
  },
};
export const CalloutError: Story = {
  name: 'Callout (error)',
  args: {
    spec: single('Callout', { title: 'Error', content: 'Something went wrong.', variant: 'error' }),
  },
};
export const CalloutSuccess: Story = {
  name: 'Callout (success)',
  args: {
    spec: single('Callout', {
      title: 'Success',
      content: 'Operation completed successfully.',
      variant: 'success',
    }),
  },
};

// ---------------------------------------------------------------------------
// 21. Accordion
// ---------------------------------------------------------------------------
export const Accordion: Story = {
  args: {
    spec: single('Accordion', {
      items: [
        {
          title: 'What is json-render?',
          content:
            'A JSON-driven UI rendering engine that converts spec objects into React components.',
        },
        {
          title: 'How does the registry work?',
          content: 'The registry maps component type strings to React components.',
        },
        {
          title: 'Can I create custom components?',
          content: 'Yes! Add a new entry to the ComponentRegistry.',
        },
      ],
      defaultOpen: 0,
    }),
  },
};

// ---------------------------------------------------------------------------
// 22. Divider
// ---------------------------------------------------------------------------
export const DividerPlain: Story = {
  name: 'Divider (plain)',
  args: { spec: single('Divider', {}) },
};
export const DividerWithLabel: Story = {
  name: 'Divider (with label)',
  args: { spec: single('Divider', { label: 'Section' }) },
};

// ---------------------------------------------------------------------------
// 23. CodeBlock
// ---------------------------------------------------------------------------
export const CodeBlock: Story = {
  args: {
    spec: single('CodeBlock', {
      title: 'example.ts',
      language: 'TypeScript',
      code: 'const spec: Spec = {\n  root: "main",\n  elements: {\n    main: {\n      type: "Text",\n      props: { content: "Hello" },\n    },\n  },\n};',
    }),
  },
};

// ---------------------------------------------------------------------------
// 24. LineChart
// ---------------------------------------------------------------------------
export const LineChart: Story = {
  args: {
    spec: single('LineChart', {
      title: 'Weekly Trend',
      labels: ['W1', 'W2', 'W3', 'W4', 'W5', 'W6'],
      series: [
        { label: 'Created', data: [12, 18, 15, 22, 19, 25], color: 'info' },
        { label: 'Resolved', data: [8, 14, 16, 18, 20, 23], color: 'success' },
      ],
    }),
  },
};

// ---------------------------------------------------------------------------
// 25. StackedBar
// ---------------------------------------------------------------------------
export const StackedBar: Story = {
  args: {
    spec: single('StackedBar', {
      title: 'Task Types by Team',
      categories: ['Alpha', 'Beta', 'Gamma'],
      series: [
        { label: 'Bug', values: [5, 8, 3], color: 'error' },
        { label: 'Feature', values: [12, 6, 15], color: 'info' },
        { label: 'Chore', values: [4, 3, 2], color: 'neutral' },
      ],
    }),
  },
};

// ---------------------------------------------------------------------------
// 26. KeyValue
// ---------------------------------------------------------------------------
export const KeyValueVertical: Story = {
  name: 'KeyValue (vertical)',
  args: {
    spec: single('KeyValue', {
      items: [
        { key: 'Version', value: '2.0.0' },
        { key: 'Framework', value: 'React 18' },
        { key: 'Renderer', value: 'json-render' },
        { key: 'Components', value: '26 types' },
      ],
    }),
  },
};
export const KeyValueInline: Story = {
  name: 'KeyValue (inline)',
  args: {
    spec: single('KeyValue', {
      layout: 'inline',
      items: [
        { key: 'Status', value: 'Active' },
        { key: 'Sprint', value: '#14' },
        { key: 'Team', value: '8 members' },
      ],
    }),
  },
};

// ---------------------------------------------------------------------------
// 27. Gauge
// ---------------------------------------------------------------------------
export const Gauge: Story = {
  args: {
    spec: single('Gauge', { value: 72, max: 100, target: 90, label: 'Performance', color: 'info' }),
  },
};

// ---------------------------------------------------------------------------
// 28. Topology (stub — no real topology renderer in storybook)
// ---------------------------------------------------------------------------
export const Topology: Story = {
  args: {
    spec: single('Topology', { visible: true }),
  },
};

// ---------------------------------------------------------------------------
// 29. Image
// ---------------------------------------------------------------------------
export const ImageContain: Story = {
  name: 'Image (contain)',
  args: {
    spec: single('Image', {
      src: 'https://picsum.photos/seed/storybook/600/400',
      alt: 'Sample landscape',
      caption: 'A random landscape from Picsum',
    }),
  },
};
export const ImageCover: Story = {
  name: 'Image (cover)',
  args: {
    spec: single('Image', {
      src: 'https://picsum.photos/seed/cover/600/400',
      alt: 'Cover image',
      objectFit: 'cover',
      maxHeight: 200,
      borderRadius: 12,
    }),
  },
};

// ---------------------------------------------------------------------------
// 30. Link
// ---------------------------------------------------------------------------
export const LinkExternal: Story = {
  name: 'Link (external)',
  args: {
    spec: single('Link', {
      href: 'https://github.com',
      text: 'Visit GitHub',
      target: '_blank',
    }),
  },
};
export const LinkInline: Story = {
  name: 'Link (inline text)',
  args: {
    spec: single('Link', {
      href: 'https://example.com/docs',
      text: 'Read the documentation',
    }),
  },
};

// ---------------------------------------------------------------------------
// 31. Row
// ---------------------------------------------------------------------------
export const RowBasic: Story = {
  name: 'Row (basic)',
  args: {
    spec: withChildren(
      'Row',
      { gap: 12, align: 'stretch' },
      {
        a: { type: 'Badge', props: { label: 'Left', variant: 'info' } },
        b: { type: 'Badge', props: { label: 'Center', variant: 'success' } },
        c: { type: 'Badge', props: { label: 'Right', variant: 'warning' } },
      },
    ),
  },
};
export const RowWithWidths: Story = {
  name: 'Row (custom widths)',
  args: {
    spec: withChildren(
      'Row',
      { gap: 16, align: 'stretch', widths: ['1fr', '2fr', '1fr'] },
      {
        a: { type: 'StatCard', props: { label: 'Left', value: 10 } },
        b: { type: 'StatCard', props: { label: 'Center (2fr)', value: 42 } },
        c: { type: 'StatCard', props: { label: 'Right', value: 7 } },
      },
    ),
  },
};

// ---------------------------------------------------------------------------
// Playground: free-form JSON editor
// ---------------------------------------------------------------------------
export const FreePlayground: StoryObj<typeof Playground> = {
  name: 'Playground (free edit)',
  render: () => (
    <Playground
      defaultSpec={single('Text', {
        content: 'Edit the JSON on the left to try any component!',
        variant: 'body',
      })}
    />
  ),
};
