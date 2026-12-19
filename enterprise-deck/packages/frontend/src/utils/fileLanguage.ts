/**
 * Utility function to determine Monaco language from file path
 */
import { getBasename } from './filePath';

export function getLanguageFromFilePath(filePath: string): string {
  // 利用平台通用的路径工具统一处理分隔符，保证 Windows/SSH 等环境兼容
  const filename = getBasename(filePath).toLowerCase();
  // 通过最后一个点号提取扩展名，避免多余的 split 并兼容无扩展名文件
  const dotIndex = filename.lastIndexOf('.');
  const extension = dotIndex >= 0 ? filename.slice(dotIndex + 1) : '';

  const languageMap: Record<string, string> = {
    // Web
    ts: 'typescript',
    tsx: 'tsx',
    js: 'javascript',
    jsx: 'jsx',
    mjs: 'javascript',
    cjs: 'javascript',
    json: 'json',
    jsonc: 'jsonc',
    html: 'html',
    htm: 'html',
    css: 'css',
    scss: 'scss',
    sass: 'scss',
    less: 'less',
    svelte: 'svelte',
    vue: 'vue',

    // Backend
    py: 'python',
    rb: 'ruby',
    php: 'php',
    java: 'java',
    kt: 'kotlin',
    scala: 'scala',
    go: 'go',
    rs: 'rust',
    c: 'c',
    cpp: 'cpp',
    cc: 'cpp',
    cxx: 'cpp',
    h: 'c',
    hpp: 'cpp',
    cs: 'csharp',
    swift: 'swift',
    dart: 'dart',
    ex: 'elixir',
    exs: 'elixir',
    erl: 'erlang',
    hs: 'haskell',
    ml: 'ocaml',
    clj: 'clojure',
    lua: 'lua',
    pl: 'perl',
    r: 'r',

    // Shell
    sh: 'bash',
    bash: 'bash',
    zsh: 'bash',
    fish: 'shell',
    ps1: 'powershell',
    bat: 'shell',
    cmd: 'shell',

    // Data
    xml: 'xml',
    yaml: 'yaml',
    yml: 'yaml',
    toml: 'toml',
    ini: 'ini',
    csv: 'plaintext',

    // Markdown and docs
    md: 'markdown',
    mdx: 'mdx',
    txt: 'plaintext',
    log: 'log',

    // Other
    sql: 'sql',
    graphql: 'graphql',
    dockerfile: 'dockerfile',
    tf: 'hcl',
    diff: 'diff',
    patch: 'diff',
  };

  // Special cases by filename
  if (filename === 'dockerfile') return 'dockerfile';
  if (filename === 'makefile') return 'makefile';
  if (filename.endsWith('.env')) return 'plaintext';

  return languageMap[extension] || 'plaintext';
}
