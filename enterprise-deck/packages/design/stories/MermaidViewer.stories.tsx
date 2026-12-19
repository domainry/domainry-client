import type { Meta, StoryObj } from '@storybook/react';
import React, { useRef, useState } from 'react';
import { MermaidViewer } from '../src/components/MermaidViewer';
import type { MermaidViewerRef } from '../src/components/MermaidViewer';

const meta: Meta<typeof MermaidViewer> = {
  title: 'Components/MermaidViewer',
  component: MermaidViewer,
  tags: ['autodocs'],
  parameters: {
    layout: 'padded',
  },
};

export default meta;
type Story = StoryObj<typeof MermaidViewer>;

// Sample mermaid diagrams
const flowchartCode = `graph TD
    A[开始] --> B{判断}
    B -->|是| C[处理]
    B -->|否| D[跳过]
    C --> E[结束]
    D --> E`;

const sequenceCode = `sequenceDiagram
    participant Alice
    participant Bob
    Alice->>Bob: Hello Bob, how are you?
    Bob-->>Alice: Great!
    Alice-)Bob: See you later!`;

const gitGraphCode = `gitGraph
    commit
    commit
    branch develop
    checkout develop
    commit
    commit
    checkout main
    merge develop
    commit
    commit`;

const mindmapCode = `mindmap
  root((mindmap))
    Origins
      Long history
      ::icon(fa fa-book)
      Popularisation
        British popular psychology author Tony Buzan
    Research
      On effectiveness<br/>and features
      On Automatic creation
        Uses
            Creative techniques
            Strategic planning
            Argument mapping
    Tools
      Pen and paper
      Mermaid`;

/**
 * Basic flowchart example
 */
export const Basic: Story = {
  args: {
    code: flowchartCode,
    height: 400,
  },
};

/**
 * Sequence diagram
 */
export const SequenceDiagram: Story = {
  args: {
    code: sequenceCode,
    height: 400,
  },
};

/**
 * Git graph
 */
export const GitGraph: Story = {
  args: {
    code: gitGraphCode,
    height: 400,
  },
};

/**
 * Mindmap
 */
export const Mindmap: Story = {
  args: {
    code: mindmapCode,
    height: 400,
  },
};

/**
 * With custom controls - demonstrates how to use exposed ref methods
 */
const WithControlsComponent = () => {
  const mermaidRef = useRef<MermaidViewerRef>(null);
  const [zoom, setZoom] = useState(1);

  const handleZoomIn = () => {
    mermaidRef.current?.zoomIn();
    setZoom(mermaidRef.current?.getZoom() || 1);
  };

  const handleZoomOut = () => {
    mermaidRef.current?.zoomOut();
    setZoom(mermaidRef.current?.getZoom() || 1);
  };

  const handleResetZoom = () => {
    mermaidRef.current?.resetZoom();
    setZoom(mermaidRef.current?.getZoom() || 1);
  };

  const handleDownload = async () => {
    const svg = mermaidRef.current?.getSvg();
    if (!svg) return;

    const blob = new Blob([svg], { type: 'image/svg+xml' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'mermaid-diagram.svg';
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div>
      <div style={{ marginBottom: 16, display: 'flex', gap: 8, alignItems: 'center' }}>
        <button onClick={handleZoomIn}>Zoom In</button>
        <button onClick={handleZoomOut}>Zoom Out</button>
        <button onClick={handleResetZoom}>Reset Zoom</button>
        <button onClick={handleDownload}>Download SVG</button>
        <span>Zoom: {(zoom * 100).toFixed(0)}%</span>
      </div>
      <div style={{ border: '1px solid #ddd', borderRadius: 4 }}>
        <MermaidViewer ref={mermaidRef} code={flowchartCode} height={400} />
      </div>
    </div>
  );
};

export const WithControls: Story = {
  render: () => <WithControlsComponent />,
};

/**
 * Error handling example - shows built-in error UI when rendering fails
 */
export const ErrorHandling: Story = {
  args: {
    code: 'graph TD\n    A[Invalid Syntax',
    height: 400,
    errorMessage: 'The chart failed to display and will be presented in code',
  },
};

/**
 * Error with callback - demonstrates using onError callback alongside error UI
 */
const ErrorWithCallbackComponent = () => {
  const [errorLog, setErrorLog] = useState<string[]>([]);

  return (
    <div>
      <MermaidViewer
        code='graph TD\n    A[Start] --> B{Missing bracket'
        height={300}
        errorMessage='Mermaid syntax error detected'
        onError={error => {
          setErrorLog(prev => [...prev, `[${new Date().toLocaleTimeString()}] ${error.message}`]);
        }}
      />
      {errorLog.length > 0 && (
        <div style={{ marginTop: 16, padding: 12, backgroundColor: '#f5f5f5', borderRadius: 4 }}>
          <strong>Error Log:</strong>
          <ul style={{ margin: '8px 0 0 0', paddingLeft: 20 }}>
            {errorLog.map((log, i) => (
              <li key={i} style={{ fontSize: 12, fontFamily: 'monospace' }}>
                {log}
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
};

export const ErrorWithCallback: Story = {
  render: () => <ErrorWithCallbackComponent />,
};

/**
 * Invalid syntax example - demonstrates rendering failure with built-in error UI
 */
export const InvalidSyntax: Story = {
  args: {
    code: 'graph TD\n    A[Start] --> B{Invalid\n    C --> D',
    height: 300,
    errorMessage: 'The chart failed to display and will be presented in code',
  },
};

/**
 * Empty code example
 */
export const EmptyCode: Story = {
  args: {
    code: '',
    height: 300,
    errorMessage: 'No diagram code provided',
  },
};

/**
 * Interactive editor
 */
const InteractiveEditorComponent = () => {
  const [code, setCode] = useState(flowchartCode);
  const mermaidRef = useRef<MermaidViewerRef>(null);

  return (
    <div style={{ display: 'flex', gap: 16, height: 500 }}>
      <div style={{ flex: 1 }}>
        <textarea
          value={code}
          onChange={e => setCode(e.target.value)}
          style={{
            width: '100%',
            height: '100%',
            fontFamily: 'monospace',
            fontSize: 14,
            padding: 12,
            border: '1px solid #ddd',
            borderRadius: 4,
          }}
        />
      </div>
      <div style={{ flex: 1 }}>
        <MermaidViewer ref={mermaidRef} code={code} height='100%' />
      </div>
    </div>
  );
};

export const InteractiveEditor: Story = {
  render: () => <InteractiveEditorComponent />,
};
