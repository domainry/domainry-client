export function codexApproval(
  tool: string,
  input: unknown,
  task: string,
  request: { prompt: string; projectDir: string },
) {
  if (tool === 'fullAccess') {
    return {
      title: '允许本轮完全访问？',
      text: [
        'Codex 可访问网络和当前用户能读写的文件。本轮执行期间不再逐项询问。',
        '工作目录 · ' + JSON.stringify(request.projectDir),
        '本轮请求 · ' + JSON.stringify(request.prompt),
      ].join('\n'),
      action: '允许本轮',
    };
  }
  const args = (input ?? {}) as Record<string, unknown>;
  const lines: string[] = [];
  for (const [key, name] of [
    ['command', '命令'],
    ['cwd', '目录'],
    ['grantRoot', '申请写入'],
    ['networkApprovalContext', '网络访问'],
    ['permissions', '申请权限'],
    ['reason', '原因'],
  ] as const) {
    const value = args[key];
    if (value != null) lines.push(name + ' · ' + JSON.stringify(value));
  }
  lines.push('任务 · ' + task);
  const title = tool === 'command' ? '允许 Codex 执行命令？'
    : tool === 'fileChange' ? '允许 Codex 修改文件？' : '授予 Codex 本轮权限？';
  return { title, text: lines.join('\n'), action: tool === 'permissions' ? '允许本轮' : '允许一次' };
}
