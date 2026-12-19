import { ChevronDownIcon, ShieldCheckIcon } from '@heroicons/react/24/outline';
import { Dropdown, DropdownItem, DropdownMenu, DropdownTrigger } from '@verdent/design';
import { observer } from 'mobx-react-lite';
import { CloudCodexLogin } from './CloudCodexLogin';
import { useState, useEffect, useCallback } from 'react';
import type { ChatboxData } from '../ChatboxData';

type Choice = { id: string; label: string; description?: string; efforts?: string[]; defaultEffort?: string };
declare global {
  interface Window {
    praxisCloudBinding: (id: string) => Promise<{ model: string | null; effort: string | null }>;
    praxisCliModels: (agent: string) => Promise<Choice[]>;
  }
}

function Picker({
  label,
  value,
  choices,
  select,
  onOpen,
  permission,
}: {
  label: string;
  value: string;
  choices: Choice[];
  select: (id: string) => void;
  onOpen?: () => void;
  permission?: boolean;
}) {
  return (
    <Dropdown
      placement='top-start'
      onOpenChange={open => {
        if (open) onOpen?.();
      }}
    >
      <DropdownTrigger>
        <button
          type='button'
          aria-label={label}
          className='flex h-6 shrink-0 items-center gap-1 rounded px-1 text-[13px] text-black-clear-65-v2 hover:bg-black-clear-4-v2'
        >
          {permission && <ShieldCheckIcon className='size-4' />}
          <span className={value === 'full' && permission ? 'text-base-text-red-v2' : 'max-w-[150px] truncate'}>
            {choices.find(c => c.id === value)?.label ?? value}
          </span>
          <ChevronDownIcon className='size-3' />
        </button>
      </DropdownTrigger>
      <DropdownMenu
        aria-label={label}
        selectionMode='single'
        disallowEmptySelection
        selectedKeys={[value]}
        className='max-h-[min(320px,50vh)] overflow-y-auto'
        onAction={id => select(String(id))}
      >
        {choices.map(item => (
          <DropdownItem
            key={item.id}
            textValue={item.label}
            description={item.description}
            className={permission ? 'cli-permission-option' : undefined}
            classNames={permission && item.id === 'full' ? {
              title: '!text-base-text-red-v2',
              description: '!text-base-text-red-v2',
              selectedIcon: '!text-base-text-red-v2',
            } : undefined}
          >
            {item.label}
          </DropdownItem>
        ))}
      </DropdownMenu>
    </Dropdown>
  );
}

export const CliPermissions = observer(({ data }: { data: ChatboxData }) => data.agentModel === 'codex/default' && window.praxisCloudCodex?.() ? (
  <span className='flex items-center gap-1 text-[13px] text-black-clear-65-v2' title='仅允许工作区内操作，禁止工具联网及扩大权限'>
    <ShieldCheckIcon className='size-4' />工作区受限
  </span>
) : data.agentModel === 'codex/default' ? (
  <Picker
    label='工具权限'
    permission
    value={data.codexApproval}
    choices={[
      { id: 'ask', label: '请求审批', description: '访问网络或修改工作区外的文件前询问我' },
      { id: 'auto', label: '代我审批', description: '由 Codex 自动审核，需要时再询问我' },
      { id: 'full', label: '完全访问', description: '确认后允许本次任务访问网络和工作区外的文件' },
    ]}
    select={id => {
      if (id === 'ask' || id === 'auto' || id === 'full') data.setCodexApproval(id);
    }}
  />
) : (
  <Picker
    label='工具权限'
    permission
    value={data.cliReadOnly ? 'read' : 'workspace'}
    choices={[
      { id: 'workspace', label: '默认权限' },
      { id: 'read', label: '只读' },
    ]}
    select={id => data.setCliReadOnly(id === 'read')}
  />
));

export const CliModelPicker = observer(({ data }: { data: ChatboxData }) => {
  const agent = data.agentModel;
  const [rows, setRows] = useState<Choice[]>([]);
  const [status, setStatus] = useState('默认模型');
  const [reload, setReload] = useState(0);
  const auth = agent === 'codex/default' ? window.praxisCloudCodex?.() : undefined;
  const session = auth ? data.sessionId : undefined;
  const [bound, setBound] = useState<{ id: string; model: string | null; effort: string | null }>();
  const [bindingFailed, setBindingFailed] = useState(false);
  const [showLogin, setShowLogin] = useState(false);
  const [signedIn, setSignedIn] = useState<boolean>();
  const [accountCheck, setAccountCheck] = useState(0);
  const [authFailed, setAuthFailed] = useState(false);
  const refresh = useCallback((connected: boolean) => {
    setSignedIn(connected);
    setReload(n => n + 1);
  }, []);
  useEffect(() => {
    setShowLogin(false);
    setSignedIn(undefined);
    setAuthFailed(false);
  }, [auth]);
  useEffect(() => {
    if (!auth || !accountCheck) return;
    let active = true;
    setAuthFailed(false);
    setSignedIn(undefined);
    void auth('status').then(result => {
      if (active) setSignedIn(result.state === 'authenticated');
    }).catch(() => {
      if (active) setAuthFailed(true);
    });
    return () => { active = false; };
  }, [auth, accountCheck]);
  useEffect(() => {
    let active = true;
    setRows([]);
    setBound(undefined);
    setBindingFailed(false);
    if (session) {
      void window.praxisCloudBinding(session).then(({ model, effort }) => {
        if (!active || session !== data.sessionId) return;
        data.restoreCloudCodex(model, effort);
        setBound({ id: session, model, effort });
      }).catch(() => {
        if (active) setBindingFailed(true);
      });
      return () => { active = false; };
    }
    setStatus(auth ? '连接云端中…' : '默认模型');
    window
      .praxisCliModels(agent)
      .then(result => {
        if (!active) return;
        setRows(result);
        setStatus('默认模型');
      })
      .catch(() => {
        if (!active) return;
        setRows([]);
        setStatus(auth ? '云端模型不可用' : '默认模型 · 重试');
      });
    return () => {
      active = false;
    };
  }, [agent, auth, data, session, reload]);
  const binding = bound?.id === session ? bound : undefined;
  const choices: Choice[] = session ? [{
    id: '@bound',
    label: binding ? [binding.model ?? '默认模型', binding.effort].filter(Boolean).join(' · ')
      : bindingFailed ? '读取失败 · 重试' : '正在读取任务模型…',
    description: binding ? '如需切换模型或推理强度，请新建任务' : undefined,
  }] : [{ id: 'default', label: status }, ...rows];
  if (auth && authFailed) choices.unshift({ id: '@retry', label: '重新连接云端工作区' });
  else if (auth && signedIn !== undefined) choices.unshift({ id: '@codex-account', label: signedIn ? '退出 Codex 登录' : '登录 Codex' });
  const model = data.cliModels.get(agent) ?? 'default';
  const selected = rows.find(row => row.id === model);
  const efforts = selected?.efforts ?? [];
  return (
    <>
      <Picker
        label='选择 CLI 模型'
        value={session ? '@bound' : model}
        choices={choices}
        onOpen={() => {
          if (!session || bindingFailed) setReload(v => v + 1);
          if (auth) setAccountCheck(v => v + 1);
        }}
        select={id => {
          if (session && id === '@bound') {
            if (bindingFailed) setReload(v => v + 1);
            return;
          }
          if (auth && id === '@retry') {
            setAccountCheck(v => v + 1);
            setReload(v => v + 1);
            return;
          }
          if (id !== '@codex-account') return data.setCliModel(agent, id);
          if (!auth) return;
          if (!signedIn) setShowLogin(true);
          else void auth('logout').then(() => refresh(false)).catch(() => setStatus('退出失败，请重试'));
        }}
      />
      {auth && showLogin && <CloudCodexLogin auth={auth} close={() => setShowLogin(false)} refresh={refresh} />}
      {efforts.length > 0 && (
        <Picker
          label='推理强度'
          value={data.cliEfforts.get(model) ?? selected?.defaultEffort ?? '默认'}
          choices={efforts.map(id => ({ id, label: id.charAt(0).toUpperCase() + id.slice(1) }))}
          select={id => data.setCliEffort(model, id)}
        />
      )}
    </>
  );
});
