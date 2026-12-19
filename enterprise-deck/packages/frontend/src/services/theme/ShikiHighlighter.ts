import { createHighlighter, type Highlighter } from 'shiki';
import { createJavaScriptRegexEngine } from 'shiki/engine/javascript';
import { BUILTIN_SHIKI_THEMES, CUSTOM_THEMES } from '../../themes/editorThemes';

let highlighter: Highlighter | null = null;
let initPromise: Promise<Highlighter> | null = null;

const SUPPORTED_LANGS = [
  'javascript',
  'typescript',
  'tsx',
  'jsx',
  'svelte',
  'vue',
  'vue-html',
  'html',
  'css',
  'scss',
  'less',
  'python',
  'rust',
  'go',
  'java',
  'c',
  'cpp',
  'csharp',
  'json',
  'jsonc',
  'yaml',
  'toml',
  'markdown',
  'mdx',
  'bash',
  'shell',
  'powershell',
  'sql',
  'graphql',
  'dockerfile',
  'xml',
  'ruby',
  'php',
  'swift',
  'kotlin',
  'scala',
  'lua',
  'perl',
  'r',
  'dart',
  'elixir',
  'erlang',
  'haskell',
  'ocaml',
  'clojure',
  'diff',
  'ini',
  'log',
  'makefile',
  'nginx',
  'regex',
  'plaintext',
] as const;

export async function initShikiHighlighter(): Promise<Highlighter> {
  if (highlighter) return highlighter;
  if (initPromise) return initPromise;

  initPromise = createHighlighter({
    themes: [...BUILTIN_SHIKI_THEMES, ...CUSTOM_THEMES],
    langs: [...SUPPORTED_LANGS],
    engine: createJavaScriptRegexEngine({
      forgiving: true,
    }),
  });

  highlighter = await initPromise;
  return highlighter;
}

export function getShikiHighlighter(): Highlighter | null {
  return highlighter;
}

export function isShikiReady(): boolean {
  return highlighter !== null;
}

export { SUPPORTED_LANGS };
