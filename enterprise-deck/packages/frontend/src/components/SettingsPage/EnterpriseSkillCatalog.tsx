import { t } from '@lingui/core/macro';
import { useLingui } from '@lingui/react';
import { Trans } from '@lingui/react/macro';
import { SidebarSkillsIcon } from '@verdent/design/icons';
import { Button } from '@verdent/design/v2';
import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  enterpriseIdentityModel,
  isEnterpriseSignedIn,
} from '../../models/EnterpriseIdentityModel';
import { ipcService } from '../../services/IPCService';
import { settingsOutlineButtonClass } from './SettingsComponents';
import { SkillCard } from './SkillCard';

type EnterpriseState = Awaited<ReturnType<typeof ipcService.enterprise.state>>;
type EnterpriseSkill = Awaited<ReturnType<typeof ipcService.enterprise.availableSkills>>[number];

function riskLabel(risk: EnterpriseSkill['riskLevel']): string {
  if (risk === 'low') return t`Low risk`;
  if (risk === 'high') return t`High risk`;
  return t`Medium risk`;
}

export function useEnterpriseSkillCatalog() {
  const [identity, setIdentity] = useState<EnterpriseState | null>(enterpriseIdentityModel.state);
  const [skills, setSkills] = useState<EnterpriseSkill[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [installingVersionId, setInstallingVersionId] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const current = await enterpriseIdentityModel.load();
      setIdentity(current);
      if (!isEnterpriseSignedIn(current)) {
        setSkills([]);
        return;
      }
      setSkills(await ipcService.enterprise.availableSkills());
    } catch (caught) {
      setSkills([]);
      setError(caught instanceof Error ? caught.message : t`Unable to load Enterprise Skills`);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const install = useCallback(async (skill: EnterpriseSkill) => {
    setInstallingVersionId(skill.currentVersionId);
    setError(null);
    try {
      await ipcService.enterprise.installSkill(skill.currentVersionId);
      setSkills(await ipcService.enterprise.availableSkills());
      return true;
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : t`Unable to install Enterprise Skill`);
      return false;
    } finally {
      setInstallingVersionId(null);
    }
  }, []);

  return {
    configured: Boolean(identity?.origin),
    signedIn: isEnterpriseSignedIn(identity),
    skills,
    loading,
    error,
    installingVersionId,
    install,
  };
}

export function EnterpriseSkillCatalog({
  catalog,
  searchQuery,
  category,
  onInstalled,
}: {
  catalog: ReturnType<typeof useEnterpriseSkillCatalog>;
  searchQuery: string;
  category?: string;
  onInstalled: () => Promise<void>;
}) {
  useLingui();
  const normalizedQuery = searchQuery.trim().toLocaleLowerCase();
  const visibleSkills = useMemo(
    () =>
      catalog.skills.filter(
        skill =>
          (!category || skill.category === category) &&
          [skill.displayName, skill.name, skill.description, skill.skillKey]
            .filter(Boolean)
            .some(value => value?.toLocaleLowerCase().includes(normalizedQuery)),
      ),
    [catalog.skills, category, normalizedQuery],
  );

  if (catalog.loading) {
    return (
      <div className='col-span-full flex min-h-40 items-center justify-center text-[12px] text-black-clear-45-v2'>
        <Trans>Loading Enterprise Skills…</Trans>
      </div>
    );
  }

  if (!catalog.signedIn || catalog.error || visibleSkills.length === 0) {
    const message = catalog.error
      ? catalog.error
      : !catalog.signedIn
        ? t`Sign in from Enterprise settings to view your authorized Skills.`
        : normalizedQuery
          ? t`No Enterprise Skills match your search.`
          : t`No Enterprise Skill is currently authorized for your account.`;
    return (
      <div className='col-span-full flex min-h-40 flex-col items-center justify-center px-4 text-center'>
        <SidebarSkillsIcon size={24} className='mb-3 text-black-clear-25-v2' />
        <p className='text-[12px] leading-[18px] text-black-clear-45-v2'>{message}</p>
      </div>
    );
  }

  return visibleSkills.map(skill => (
    <SkillCard
      key={skill.id}
      testId={`enterprise-skill-card-${skill.id}`}
      skillId={skill.id}
      skillName={skill.name}
      name={skill.displayName}
      description={skill.description || skill.skillKey}
      iconDark={skill.iconDark}
      iconLight={skill.iconLight}
      customAction={
        skill.installStatus === 'catalog_only' ? (
          <span className='text-[11px] text-black-clear-45-v2'>
            {skill.version && `v${skill.version} · `}暂不支持本机安装
          </span>
        ) : <div className='flex items-center gap-2'>
          <span className='whitespace-nowrap text-[11px] text-black-clear-45-v2'>
            {skill.installStatus === 'update_available'
              ? t`Update available`
              : `v${skill.version} · ${riskLabel(skill.riskLevel)}`}
          </span>
          <Button
            size='sm'
            variant={skill.installStatus === 'current' ? 'secondary' : 'brand'}
            className={skill.installStatus === 'current' ? settingsOutlineButtonClass : undefined}
            isDisabled={catalog.installingVersionId !== null}
            onPress={() => {
              void catalog.install(skill).then(installed => {
                if (installed) void onInstalled();
              });
            }}
          >
            {catalog.installingVersionId === skill.currentVersionId
              ? t`Installing…`
              : skill.installStatus === 'update_available'
                ? t`Update`
                : skill.installStatus === 'current'
                  ? t`Reinstall`
                  : t`Install`}
          </Button>
        </div>
      }
    />
  ));
}
