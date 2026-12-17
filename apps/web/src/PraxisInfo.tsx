import { useEffect, useRef, useState } from 'react';
import { X } from 'lucide-react';
import { isDesktopShell } from './console_auth.js';
import { PraxisLogo } from './PraxisLogo.js';
import { praxisBranding } from './branding.js';

export function PraxisInfo() {
  const ref = useRef<HTMLDialogElement>(null);
  const [version, setVersion] = useState('');
  const [help, setHelp] = useState(false);
  useEffect(() => {
    const show = (event: Event) => {
      setHelp(event.type === 'praxis-help');
      ref.current?.showModal();
      if (isDesktopShell()) {
        void import('@tauri-apps/api/app').then(app => app.getVersion()).then(setVersion).catch(() => {});
      }
    };
    window.addEventListener('praxis-about', show);
    window.addEventListener('praxis-help', show);
    return () => {
      window.removeEventListener('praxis-about', show);
      window.removeEventListener('praxis-help', show);
    };
  }, []);
  return (
    <dialog ref={ref} className="praxis-codex" aria-labelledby="praxis-info-title">
      <button type="button" className="praxis-icon" onClick={() => ref.current?.close()} aria-label="关闭">
        <X size={18} />
      </button>
      <PraxisLogo />
      <h2 id="praxis-info-title">{praxisBranding.applicationName}{help ? ' 使用帮助' : ''}</h2>
      {help ? (
        <>
          <p>在左侧选择工作区并新建任务。输入 @ 引用文件，输入 / 查看命令。工作区的模型由企业控制台配置。</p>
          <p>使用 Codex 的工作区需要单独授权。可选择浏览器授权或设备码验证，请勿转发授权链接或验证码。</p>
          <p>从工作区打开文件面板，按文件名搜索。点击输入框附近的文件变更数量查看差异。</p>
        </>
      ) : (
        <>
          <p>企业版{version && ' · ' + version}</p>
          <button type="button" className="praxis-link" onClick={() => setHelp(true)}>使用帮助</button>
        </>
      )}
    </dialog>
  );
}
