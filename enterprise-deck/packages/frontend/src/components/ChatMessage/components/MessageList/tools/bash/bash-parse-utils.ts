import type { CommandToken } from './bashParseTypes';

// 常见的bash命令列表
const COMMON_COMMANDS = [
  'ls',
  'grep',
  'find',
  'cat',
  'echo',
  'cd',
  'pwd',
  'mkdir',
  'rm',
  'cp',
  'mv',
  'chmod',
  'chown',
  'ps',
  'top',
  'kill',
  'nohup',
  'screen',
  'curl',
  'wget',
  'ssh',
  'scp',
  'rsync',
  'tar',
  'zip',
  'unzip',
  'git',
  'docker',
  'kubectl',
  'npm',
  'yarn',
  'node',
  'python',
  'java',
  'vim',
  'nano',
  'less',
  'more',
  'head',
  'tail',
  'sort',
  'uniq',
  'awk',
  'sed',
  'cut',
  'tr',
  'wc',
  'du',
  'df',
  'mount',
  'umount',
  'sudo',
  'su',
  'whoami',
  'id',
  'groups',
  'passwd',
  'useradd',
  'userdel',
  'systemctl',
  'service',
  'journalctl',
  'logrotate',
  'cron',
  'at',
  'netstat',
  'ss',
  'ping',
  'traceroute',
  'nslookup',
  'dig',
  'host',
  'iptables',
  'ufw',
  'firewall-cmd',
  'semanage',
  'setsebool',
];

// 使用split方法的简化分割函数
function customSplit(command: string): string[] {
  // 先处理引号字符串，替换为占位符
  const { processedCommand, quotes } = extractQuotes(command);

  // 处理重定向操作符，确保它们不被分割
  const { processedCommand: finalCommand, redirects } = extractRedirects(processedCommand);
  // 按空白分割并保留空白片段，避免 UI 仅靠样式补空格导致复制丢空格
  const parts = finalCommand.split(/(\s+)/).filter(part => part.length > 0);

  // 恢复重定向和引号内容
  return parts.map(part => restoreRedirects(restoreQuotes(part, quotes), redirects));
}

// 提取重定向操作符并替换为占位符
function extractRedirects(command: string): { processedCommand: string; redirects: string[] } {
  const redirects: string[] = [];
  let processedCommand = command;
  let redirectIndex = 0;

  // 处理重定向操作符 (>, >>, <, <<)
  processedCommand = processedCommand.replace(/(>>?|<<?)\s+([^\s]+)/g, match => {
    redirects.push(match);
    return `__REDIRECT_${redirectIndex++}__`;
  });

  return { processedCommand, redirects };
}

// 恢复重定向内容
function restoreRedirects(part: string, redirects: string[]): string {
  return part.replace(/__REDIRECT_(\d+)__/g, (match, index) => {
    return redirects[parseInt(index)] || match;
  });
}

// 提取引号字符串并替换为占位符
function extractQuotes(command: string): { processedCommand: string; quotes: string[] } {
  const quotes: string[] = [];
  let processedCommand = command;
  let quoteIndex = 0;

  // 处理引号
  processedCommand = processedCommand.replace(
    /["|']([^["|']\\]*(\\.[^["|']\\]*)*)["|']/g,
    match => {
      quotes.push(match);
      return `__QUOTE_${quoteIndex++}__`;
    },
  );

  return { processedCommand, quotes };
}

// 恢复引号内容
function restoreQuotes(part: string, quotes: string[]): string {
  return part.replace(/__QUOTE_(\d+)__/g, (match, index) => {
    return quotes[parseInt(index)] || match;
  });
}

// 检查是否是操作符（字符串版本）
function isOperatorString(text: string): boolean {
  // 检查是否是重定向操作符（包含路径）
  if (text.includes('>') || text.includes('<')) {
    return true;
  }
  // 检查其他操作符
  return ['|', '&', ';', '&&', '||'].includes(text);
}

// 判断token类型
function getTokenType(text: string, isFirst = false): CommandToken['type'] {
  // 清理文本（移除引号等）
  const cleanText = text.replace(/^["']|["']$/g, '');

  if (text.startsWith('-')) {
    return 'option';
  } else if (text.startsWith('$')) {
    return 'variable';
  } else if (isFirst || COMMON_COMMANDS.includes(cleanText)) {
    return 'command';
  } else {
    return 'argument'; // 路径也归类为参数
  }
}
// 使用自定义解析器解析命令行字符串
export function parseCommand(command: string): CommandToken[] {
  const tokens: CommandToken[] = [];

  try {
    const lines = command.split('\n');

    for (let lineIndex = 0; lineIndex < lines.length; lineIndex++) {
      const line = lines[lineIndex];

      if (line.trim().length === 0) {
        tokens.push({ text: '\n', type: 'newline' });
        continue;
      }

      const parts = customSplit(line);
      let isFirstToken = true;

      for (const part of parts) {
        if (/^\s+$/.test(part)) {
          tokens.push({ text: part, type: 'whitespace' });
          continue;
        }
        if (isOperatorString(part)) {
          tokens.push({ text: part, type: 'operator' });
          isFirstToken = true;
        } else {
          tokens.push({ text: part, type: getTokenType(part, isFirstToken) });
          isFirstToken = false;
        }
      }

      if (lineIndex < lines.length - 1) {
        tokens.push({ text: '\n', type: 'newline' });
      }
    }
  } catch (error) {
    console.warn('Custom parsing failed:', error);
  }

  return tokens;
}
