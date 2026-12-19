import { Modal, ModalContent } from '@verdent/design';
import { useEffect, useState } from 'react';

type Login = { state: 'idle' | 'authenticated' | 'failed' } | { state: 'awaiting_user'; id: string; code: string };
type Authenticate = (action: 'start' | 'status' | 'cancel' | 'logout', id?: string) => Promise<Login>;

declare global {
  interface Window {
    praxisCloudCodex?: () => Authenticate | undefined;
    praxisOpenDeviceLogin: () => Promise<void>;
  }
}

export function CloudCodexLogin({ auth, close, refresh }: {
  auth: Authenticate;
  close: () => void;
  refresh: (signedIn: boolean) => void;
}) {
  const [login, setLogin] = useState<Login>();
  const [error, setError] = useState('');
  useEffect(() => {
    let active = true;
    let timer: number | undefined;
    let pending: string | undefined;
    const check = async (action: 'start' | 'status') => {
      try {
        const result = await auth(action);
        if (!active) {
          if (action === 'start' && result.state === 'awaiting_user')
            void auth('cancel', result.id).catch(() => {});
          return;
        }
        if (result.state === 'awaiting_user') {
          if (pending && pending !== result.id) throw Error();
          pending = result.id;
          timer = window.setTimeout(() => void check('status'), 2500);
        } else {
          pending = undefined;
          if (result.state !== 'authenticated') throw Error();
          refresh(true);
        }
        setLogin(result);
      } catch {
        if (active) setError('无法完成 Codex 登录，请关闭后重试。');
      }
    };
    void check('start');
    return () => {
      active = false;
      window.clearTimeout(timer);
      if (pending) void auth('cancel', pending).catch(() => {});
    };
  }, [auth, refresh]);

  return (
    <Modal isOpen onClose={close} size='sm'>
      <ModalContent className='flex flex-col gap-4 rounded-xl bg-background-deck-overlay-modal-v2 p-6 text-sm text-black-clear-85-v2'>
        <h2 className='font-semibold'>Codex 登录</h2>
        {error ? <p role='alert'>{error}</p> : !login ? <p>正在连接 Codex…</p> :
          login.state === 'awaiting_user' ? (
            <>
              <p>在 ChatGPT 中输入以下设备码，授权当前云端工作区。请勿将设备码发给他人。</p>
              <code className='select-all text-center text-xl tracking-wider'>{login.code}</code>
              <button type='button' className='rounded bg-black-clear-6-v2 py-2 font-medium'
                onClick={() => void window.praxisOpenDeviceLogin().catch(() => setError('无法打开浏览器，请重试。'))}>
                打开 ChatGPT 授权
              </button>
            </>
          ) : <p>已登录 Codex</p>}
        <button type='button' className='text-black-clear-65-v2' onClick={close}>
          {error || login?.state === 'authenticated' ? '关闭' : '取消'}
        </button>
      </ModalContent>
    </Modal>
  );
}
