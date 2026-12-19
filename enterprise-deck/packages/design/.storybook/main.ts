import type { StorybookConfig } from '@storybook/react-vite';
import path from 'path';
import { fileURLToPath } from 'url';
import type { Plugin } from 'vite';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const frontendSrc = path.resolve(__dirname, '../../frontend/src');

/**
 * Vite plugin that mocks app-specific imports from the taskflow registry
 * so the Storybook can render json-render components without the full
 * Electron app runtime.
 */
function jsonRenderMocksPlugin(): Plugin {
  const mocks: Record<string, string> = {
    taskFlowScripts:
      'export function handleTaskFlowScript() {} export function getTaskFlowScriptIssue() { return null; }',
    AddToChat: 'export function useAddToChatOptional() { return null; }',
    TaskFlowStore: 'export const taskFlowStore = { removeItem() {} };',
    TaskFlowTopologyRenderer:
      'import React from "react"; export function TaskFlowTopologyRenderer({ children }) { return React.createElement("div", null, children); }',
    ImagePreviewModal:
      'import React from "react"; export function ImagePreviewModal() { return null; }',
    Toast: 'export const toastController = { error() {}, success() {}, info() {}, warning() {} };',
    IPCService:
      'export const ipcService = { file: { openExternal() { return Promise.resolve(); } } };',
    'verdent-main-types': 'export {};',
    'lingui-macro':
      'export function t(strings, ...values) { return String.raw(strings, ...values); }',
    'lingui-react': 'export function useLingui() { return { i18n: {} }; }',
  };

  /** Exact-match module IDs that cannot rely on substring matching. */
  const exactMocks: Record<string, string> = {
    '@verdent/main/types': 'verdent-main-types',
    '@lingui/core/macro': 'lingui-macro',
    '@lingui/react': 'lingui-react',
  };

  return {
    name: 'json-render-storybook-mocks',
    enforce: 'pre',
    resolveId(source: string, importer?: string) {
      if (!importer?.includes('verdent-json-render')) return null;
      if (exactMocks[source]) return `\0mock:${exactMocks[source]}`;
      for (const key of Object.keys(mocks)) {
        if (source.includes(key)) return `\0mock:${key}`;
      }
      return null;
    },
    load(id: string) {
      if (!id.startsWith('\0mock:')) return null;
      const key = id.slice('\0mock:'.length);
      return mocks[key] ?? 'export {};';
    },
  };
}

const config: StorybookConfig = {
  stories: ['../stories/**/*.stories.@(js|jsx|ts|tsx)'],
  framework: '@storybook/react-vite',
  addons: ['@storybook/addon-vitest', '@storybook/addon-a11y'],
  viteFinal(config) {
    config.resolve = config.resolve || {};
    config.resolve.alias = {
      ...((config.resolve.alias as Record<string, string>) || {}),
      '@json-render': path.resolve(frontendSrc, 'verdent-json-render'),
      '@verdent/design/v2': path.resolve(__dirname, '../src/v2'),
      '@verdent/design': path.resolve(__dirname, '../src'),
    };
    config.plugins = config.plugins || [];
    config.plugins.push(jsonRenderMocksPlugin());
    return config;
  },
};

export default config;
