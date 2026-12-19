type TaskState = 'completed' | 'pending' | 'error';
type Platform = typeof Notification | undefined;

export async function allowNotifications(platform: Platform) {
  if (!platform || typeof platform.requestPermission !== 'function')
    throw Error('当前客户端不支持系统通知，可使用应用内通知');
  const permission = platform.permission === 'default' ? await platform.requestPermission() : platform.permission;
  if (permission !== 'granted') throw Error('请在系统或浏览器设置中允许通知');
}

export function localTaskStatus(
  emit: (type:string,...args:unknown[])=>void,
  projectId:number, sessionId:string, state:TaskState,
  systemEnabled:boolean, focused:boolean, platform:Platform,
) {
  emit('session:status-changed', projectId, sessionId, state, state === 'completed' ? 'success' : undefined);
  if (focused || !systemEnabled || platform?.permission !== 'granted') return;
  // Avoid exposing prompts, tool arguments and workspace paths on the lock screen.
  const body = { completed:'本机任务已完成', pending:'本机任务等待审批', error:'本机任务执行失败' }[state];
  const notice = new platform('Verdent', {body,tag:sessionId});
  notice.onclick = () => {
    window.focus();
    notice.close();
  };
}
