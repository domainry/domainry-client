// A pasted Markdown link and a picked mention have the same wire representation.
// Ask before reading any file outside the session's working directory.
export function confirmProjectFiles(paths: string[], signal: AbortSignal): Promise<boolean> {
  if (signal.aborted) return Promise.resolve(false);
  const dialog = document.createElement('dialog');
  dialog.className = 'praxis-codex praxis-project-files';
  const title = document.createElement('h2');
  title.textContent = '附上引用的文件？';
  dialog.setAttribute('aria-label', title.textContent);
  const description = document.createElement('p');
  description.textContent = '这些文件在项目的附加目录中。确认后会将文件内容作为只读附件发送给编程助手，并保留在会话记录中。';
  const list = document.createElement('ul');
  for (const path of paths) {
    const item = document.createElement('li');
    item.textContent = path;
    list.append(item);
  }
  const footer = document.createElement('footer');
  const cancel = document.createElement('button');
  cancel.textContent = '取消';
  cancel.className = 'praxis-link';
  cancel.autofocus = true;
  const send = document.createElement('button');
  send.textContent = '附上并发送';
  send.className = 'praxis-auth-submit';
  footer.append(cancel, send);
  dialog.append(title, description, list, footer);
  document.body.append(dialog);
  return new Promise<boolean>(resolve => {
    const abort = () => dialog.close();
    signal.addEventListener('abort', abort, { once: true });
    cancel.onclick = abort;
    send.onclick = () => dialog.close('send');
    dialog.onclose = () => {
      signal.removeEventListener('abort', abort);
      dialog.remove();
      resolve(!signal.aborted && dialog.returnValue === 'send');
    };
    dialog.showModal();
  });
}
