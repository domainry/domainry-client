import { t } from '@lingui/core/macro';
import { useLingui } from '@lingui/react';
import { Trans } from '@lingui/react/macro';
import { Button, Textarea } from '@verdent/design/v2';
import { observer } from 'mobx-react-lite';
import { useEffect, useState } from 'react';

import { appController } from '../../models/AppController';
import { ipcService } from '../../services/IPCService';
import {
  SettingsCard,
  SettingsGroup,
  settingsTextareaClassNames,
} from './SettingsComponents';
import { SettingsPageViewModel } from './SettingsPageViewModel';

interface PermissionConfig {
  permissions?: {
    allow?: string[];
    deny?: string[];
  };
}

interface PermissionSectionProps {
  settingsPageVM: SettingsPageViewModel;
}

const PERMISSION_FILE = '.verdent_permissions.json';

const codeChipClass = 'text-xs bg-black-clear-6-v2 px-1 py-0.5 rounded';
const permissionTextareaClassNames = {
  ...settingsTextareaClassNames,
  input: `${settingsTextareaClassNames.input} !text-[13px]`,
};

export const PermissionSection = observer(({ settingsPageVM }: PermissionSectionProps) => {
  useLingui();
  const [denyRules, setDenyRules] = useState<string>('');
  const [allowRules, setAllowRules] = useState<string>('');
  const [loading, setLoading] = useState(true);
  const [dirty, setDirty] = useState(false);
  const [unavailable, setUnavailable] = useState(false);
  const [error, setError] = useState('');
  const showTsAgentOnlySections = appController.isTsAgentMode;

  useEffect(() => {
    let active = true;
    async function load() {
      try {
        const response = await ipcService.file.readVerdentFile(PERMISSION_FILE);
        if (!active) return;
        if (!response.success) {
          setUnavailable(true);
          return;
        }
        const config: PermissionConfig = JSON.parse(response.data || '{}');
        setDenyRules((config.permissions?.deny ?? []).join('\n'));
        setAllowRules((config.permissions?.allow ?? []).join('\n'));
      } catch {
        if (active) setUnavailable(true);
      } finally {
        if (active) setLoading(false);
      }
    }
    void load();
    return () => { active = false; };
  }, []);

  const parseRules = (value: string) =>
    value.split('\n').map(rule => rule.trim()).filter(Boolean);

  const savePermissions = async () => {
    setLoading(true);
    setError('');
    try {
      const permissions = { allow: parseRules(allowRules), deny: parseRules(denyRules) };
      const result = await ipcService.file.writeVerdentFile(PERMISSION_FILE, JSON.stringify({ permissions }));
      if (result?.success === false) throw Error(t`Failed to save permission rules`);
      setDirty(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : t`Failed to save permission rules`);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className='w-full flex flex-col gap-6 pb-5'>
      <div className='flex items-center justify-between gap-4'>
        <p className='text-[13px] leading-5 text-black-clear-65-v2'>
          规则仅用于本机 Claude Code，从下一条消息开始生效。Codex 使用输入框中的审批模式。
        </p>
        <Button variant='brand' size={32} isDisabled={!dirty || loading || unavailable} onPress={savePermissions}>
          <Trans>Save</Trans>
        </Button>
      </div>
      {unavailable && <p role='alert'>无法读取本机权限，请检查 Praxis Code 后重新打开设置。</p>}
      {error && <p role='alert' className='text-red-600'>{error}</p>}
      {showTsAgentOnlySections && (
        <SettingsGroup title={<Trans>Allowed paths</Trans>}>
          <SettingsCard>
            <p className='text-[12px] leading-[18px] text-black-clear-45-v2'>
              请在项目列表中添加并授权本机目录。此处的工具规则不会授予额外项目目录访问权。
            </p>
          </SettingsCard>
        </SettingsGroup>
      )}

      {/* Allow rules */}
      <SettingsGroup title={<Trans>Allow rules</Trans>}>
        <SettingsCard className='gap-3'>
          <p className='text-[12px] leading-[18px] text-black-clear-45-v2'>
            <Trans>
              Enter one rule per line. Format: ToolName(pattern). These rules explicitly allow
              operations that would otherwise require confirmation.
            </Trans>
          </p>
          <Textarea
            placeholder={t`Bash(git status)\nRead(./README.md)`}
            value={allowRules}
            onValueChange={value => { setAllowRules(value); setDirty(true); setError(''); }}
            classNames={permissionTextareaClassNames}
            minRows={4}
            maxRows={12}
            isDisabled={loading || unavailable}
          />
        </SettingsCard>
      </SettingsGroup>

      {/* Deny rules */}
      <SettingsGroup title={<Trans>Deny rules</Trans>}>
        <SettingsCard className='gap-3'>
          <p className='text-[12px] leading-[18px] text-black-clear-45-v2'>
            <Trans>
              Enter one rule per line. Deny rules take highest precedence. Format:
              ToolName(pattern). Matching operations are always blocked regardless of permission
              mode.
            </Trans>
          </p>
          <Textarea
            placeholder={t`Bash(git push *)\nRead(./.env)`}
            value={denyRules}
            onValueChange={value => { setDenyRules(value); setDirty(true); setError(''); }}
            classNames={permissionTextareaClassNames}
            minRows={6}
            maxRows={15}
            isDisabled={loading || unavailable}
          />
        </SettingsCard>
      </SettingsGroup>

      <SettingsGroup title={<Trans>Rule reference</Trans>}>
        <SettingsCard className='gap-3'>
          <p className='text-[12px] leading-[18px] text-black-clear-65-v2'>
            每行一条，拒绝优先。只读模式不使用额外允许规则。工具规则不等同于文件系统沙箱。
          </p>
          <p className='text-[12px] leading-5'>
            可按条件匹配 <code className={codeChipClass}>Bash(git status)</code>、
            <code className={codeChipClass}>Read(./.env)</code>、
            <code className={codeChipClass}>Edit(./src/**)</code>、
            <code className={codeChipClass}>WebFetch(domain:example.com)</code>。
            单独填写工具名称可匹配整个工具，也支持 Write、Glob、Grep 和 WebSearch。
          </p>
        </SettingsCard>
      </SettingsGroup>
    </div>
  );
});
