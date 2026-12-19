import type React from 'react';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

function formatMessage(strings: TemplateStringsArray, values: unknown[]): string {
  return strings.reduce(
    (result, part, index) => result + part + (index < values.length ? String(values[index]) : ''),
    '',
  );
}

vi.mock('@lingui/core/macro', () => ({
  t: (strings: TemplateStringsArray, ...values: unknown[]) => formatMessage(strings, values),
}));

vi.mock('@lingui/react', () => ({
  Trans: ({ children }: { children?: React.ReactNode }) => <>{children}</>,
  useLingui: () => ({}),
}));

vi.mock('@lingui/react/macro', () => ({
  Trans: ({ children }: { children?: React.ReactNode }) => <>{children}</>,
}));

vi.mock('@verdent/design/icons', () => ({
  CheckIcon: (props: React.SVGProps<SVGSVGElement>) => <svg {...props} />,
  LightBulbIndividualIcon: (props: React.SVGProps<SVGSVGElement>) => <svg {...props} />,
}));

vi.mock('@verdent/design/v2', () => ({
  cn: (...classes: Array<string | false | null | undefined>) => classes.filter(Boolean).join(' '),
  Popover: ({
    children,
    placement,
    shouldFlip,
  }: {
    children?: React.ReactNode;
    placement?: string;
    shouldFlip?: boolean;
  }) => (
    <div
      data-testid='popover'
      data-placement={placement}
      data-should-flip={String(shouldFlip)}
    >
      {children}
    </div>
  ),
  PopoverTrigger: ({ children }: { children?: React.ReactNode }) => <>{children}</>,
  PopoverContent: ({ children }: { children?: React.ReactNode }) => <>{children}</>,
  Tooltip: ({ children }: { children?: React.ReactNode }) => <>{children}</>,
}));

vi.mock('mobx-react-lite', () => ({
  observer: <T,>(component: T) => component,
}));

vi.mock('../../../models/AppController', () => ({
  appController: {
    agentModels: [],
    user: { isEcoMode: false },
    presetModel: { allPresets: [] },
  },
}));

vi.mock('../../../utils/modelCapabilityOptions', () => ({
  getLegacyReasoningBadgeLabel: () => 'High',
  getModelCapabilityBadgeLabel: () => undefined,
  isModelCapabilityEditable: () => false,
  resolveModelRequestOptions: () => undefined,
  withDefaultContextWindowSelection: () => ({}),
}));

vi.mock('../../../utils/modelLookup', () => ({
  findPreferredModelByKey: () => ({
    label: 'Test Model',
    icon: 'default',
    autoReasoningEffort: false,
  }),
}));

vi.mock('../../../utils/modelIconMapping', () => ({
  getModelIcon: () => (props: React.SVGProps<SVGSVGElement>) => <svg {...props} />,
  getModelIconByModelId: () => (props: React.SVGProps<SVGSVGElement>) => <svg {...props} />,
}));

vi.mock('../../../utils/motionVariants', () => ({
  motionVariants: { springScale: {} },
}));

vi.mock('../../../utils/modelCapabilitySelectionStorage', () => ({
  loadModelCapabilitySelection: () => ({}),
  saveModelCapabilitySelection: vi.fn(),
  subscribeModelCapabilitySelection: () => () => undefined,
}));

vi.mock('../../../utils/thinkLevel', () => ({
  getEffectiveReasoningLevels: () => [{ level: 1 }, { level: 2 }, { level: 3 }],
}));

vi.mock('../../../utils/thinkModeTelemetry', () => ({
  detectCapabilitySelectionChange: () => null,
  getThinkModeFieldsFromCapability: () => ({}),
  getThinkModeFieldsFromSelection: () => ({}),
}));

vi.mock('../logChatbox', () => ({
  logInputboxClick: vi.fn(),
  logInputboxDisplay: vi.fn(),
}));

import type { ChatboxData } from '../ChatboxData';
import { ThinkSwitcher } from './ThinkSwitcher';

describe('ThinkSwitcher', () => {
  let container: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(() => {
    act(() => root.unmount());
    container.remove();
  });

  it('prefers opening below and allows flipping above when space is limited', () => {
    const chatboxData = {
      mode: 'agent',
      thinkLevel: 3,
      agentModel: 'test-model',
      planModel: 'test-model',
      rawSelection: { type: 'single' },
      selection: { type: 'single' },
      getEffectiveModelCapabilitySelection: vi.fn(() => ({})),
      setUserConfiged: vi.fn(),
      setThinkLevel: vi.fn(),
    } as unknown as ChatboxData;

    act(() => {
      root.render(<ThinkSwitcher chatboxData={chatboxData} />);
    });

    const popover = container.querySelector('[data-testid="popover"]');
    expect(popover?.getAttribute('data-placement')).toBe('bottom-start');
    expect(popover?.getAttribute('data-should-flip')).toBe('true');
  });
});
