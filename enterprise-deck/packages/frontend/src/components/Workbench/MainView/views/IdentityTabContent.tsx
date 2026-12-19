import { t } from '@lingui/core/macro';
import { Trans } from '@lingui/react/macro';
import { Button, Input, Select, SelectItem, Textarea } from '@verdent/design/v2';
import {
  MANAGER_PERSONALIZATION_TEXT_LIMITS,
  parseRoleNameFromSoul,
} from '@verdent/shared/functions';
import { observer } from 'mobx-react-lite';
import { useCallback, useEffect, useRef, useState } from 'react';
import type { AvatarColor } from '@/components/SettingsPage/AnimatedAvatar';
import { convertAvatarFileToBase64, GIF_AVATAR_TOO_LARGE_ERROR } from '@/components/SettingsPage/avatarUpload';
import {
  DEFAULT_PRESET_AVATAR,
  normalizePresetAvatarKey,
  PresetAvatar,
  type PresetAvatarKey,
} from '@/components/SettingsPage/PresetAvatar';
import {
  SettingsCard,
  SettingsCardDivider,
  SettingsCardRow,
  SettingsGroup,
  settingsOutlineButtonClass,
  settingsSelectClassNames,
  settingsSelectListboxProps,
  settingsSelectPopoverProps,
} from '@/components/SettingsPage/SettingsComponents';
import { toastController } from '@/components/Toast';
import { appController } from '@/models/AppController';
import { personalizationStore } from '@/models/PersonalizationStore';
import type { SessionModel } from '@/models/SessionModel';
import { ipcService } from '@/services/IPCService';
import {
  getActiveLocale,
  type LocaleCode,
  SUPPORTED_LOCALES,
} from '@/services/i18n/locales';
import { AvatarPickerModal } from './AvatarPickerModal';
import { logManagerConfigClick } from './logManagerConfig';
import { ManagerCardPreview } from './ManagerCardPreview';
import './IdentityTabContent.css';

interface IdentityTabContentProps {
  session: SessionModel;
  onAvatarChange?: (avatarColor: string, customAvatar: string) => void;
  onRoleNameChange?: (roleName: string) => void;
}

const {
  roleName: ROLE_NAME_LIMIT,
  description: DESCRIPTION_LIMIT,
  nickname: NICKNAME_LIMIT,
  background: BACKGROUND_LIMIT,
} = MANAGER_PERSONALIZATION_TEXT_LIMITS;

const getSettingsPreferredLanguage = () => {
  const activeLocale = getActiveLocale();
  return (
    SUPPORTED_LOCALES.find(locale => locale.code === activeLocale)?.nativeName ?? 'English'
  );
};

const resolvePreferredLanguage = (value?: string) =>
  value?.trim() || getSettingsPreferredLanguage();

const resolvePreferredLanguageLocale = (value?: string) => {
  const normalizedValue = value?.trim().toLocaleLowerCase();
  return (
    SUPPORTED_LOCALES.find(locale =>
      [locale.code, locale.name, locale.nativeName].some(
        candidate => candidate.toLocaleLowerCase() === normalizedValue,
      ),
    ) ?? SUPPORTED_LOCALES.find(locale => locale.code === getActiveLocale())!
  );
};

function useExternalIdentitySync(
  sessionId: string,
  setRoleName: (value: string) => void,
  setAvatarColor: (value: PresetAvatarKey | 'custom') => void,
  setCustomAvatar: (value: string) => void,
  setManagerDescription: (value: string) => void,
  setUserNickname: (value: string) => void,
  setPreferredLanguage: (value: string) => void,
  setBackground: (value: string) => void,
) {
  const externalIdentity = personalizationStore.getSessionIdentity(sessionId);

  useEffect(() => {
    if (!externalIdentity) return;
    if (externalIdentity.roleName !== undefined) {
      setRoleName(externalIdentity.roleName || 'Manager');
    }
    if (externalIdentity.avatar !== undefined) {
      setAvatarColor(
        externalIdentity.avatar === 'custom' && externalIdentity.customAvatar
          ? 'custom'
          : normalizePresetAvatarKey(externalIdentity.avatar),
      );
      setCustomAvatar(externalIdentity.customAvatar ?? '');
    }
    if (externalIdentity.description !== undefined) {
      setManagerDescription(externalIdentity.description);
    }
    if (externalIdentity.userProfile !== undefined) {
      setUserNickname(externalIdentity.userProfile.nickname);
      setPreferredLanguage(
        resolvePreferredLanguage(externalIdentity.userProfile.preferredLanguage),
      );
      setBackground(externalIdentity.userProfile.background);
    }
  }, [externalIdentity]);
}

export const IdentityTabContent = observer(function IdentityTabContent({
  session,
  onAvatarChange,
  onRoleNameChange,
}: IdentityTabContentProps) {
    const managerSession = appController.managerSession;

    const [roleName, setRoleName] = useState('');
    const [avatarColor, setAvatarColor] = useState<PresetAvatarKey | 'custom'>(
      normalizePresetAvatarKey(DEFAULT_PRESET_AVATAR),
    );
    const [customAvatar, setCustomAvatar] = useState('');
    const [showAvatarModal, setShowAvatarModal] = useState(false);
    const [pendingAvatarColor, setPendingAvatarColor] = useState<PresetAvatarKey | 'custom'>(
      normalizePresetAvatarKey(DEFAULT_PRESET_AVATAR),
    );
    const [pendingCustomAvatar, setPendingCustomAvatar] = useState('');
    const [avatarSaving, setAvatarSaving] = useState(false);
    const fileInputRef = useRef<HTMLInputElement>(null);

    const [managerDescription, setManagerDescription] = useState('');
    const [userNickname, setUserNickname] = useState('');
    const [preferredLanguage, setPreferredLanguage] = useState(
      getSettingsPreferredLanguage,
    );
    const [background, setBackground] = useState('');

    const [loading, setLoading] = useState(true);
    const saveQueueRef = useRef<Promise<void>>(Promise.resolve());

    useExternalIdentitySync(
      session.id,
      setRoleName,
      setAvatarColor,
      setCustomAvatar,
      setManagerDescription,
      setUserNickname,
      setPreferredLanguage,
      setBackground,
    );

    useEffect(() => {
      void loadConfig();
    }, [session.id]);

    const loadConfig = async () => {
      setLoading(true);
      try {
        const snapshot = await personalizationStore.loadSessionPersonalization(session.id);
        setAvatarColor(
          snapshot.avatar === 'custom' && snapshot.customAvatar
            ? 'custom'
            : normalizePresetAvatarKey(snapshot.avatar),
        );
        setCustomAvatar(snapshot.customAvatar);
        setRoleName(snapshot.roleName || 'Manager');
        setManagerDescription(snapshot.description || '');
        setUserNickname(snapshot.userProfile?.nickname || '');
        setPreferredLanguage(
          resolvePreferredLanguage(snapshot.userProfile?.preferredLanguage),
        );
        setBackground(snapshot.userProfile?.background || '');
      } catch {
        setRoleName('Manager');
        setAvatarColor(normalizePresetAvatarKey(DEFAULT_PRESET_AVATAR));
        setCustomAvatar('');
        setManagerDescription('');
        setUserNickname('');
        setPreferredLanguage(getSettingsPreferredLanguage());
        setBackground('');
      } finally {
        setLoading(false);
      }
    };

    const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      if (!file) return;
      try {
        const base64 = await convertAvatarFileToBase64(file);
        setPendingCustomAvatar(base64);
        setPendingAvatarColor('custom');
      } catch (error) {
        if (error instanceof Error && error.message === GIF_AVATAR_TOO_LARGE_ERROR) {
          toastController.error({
            title: t`GIF avatar is too large`,
            description: t`GIF avatars must be 2MB or smaller.`,
            timeout: 3000,
          });
          return;
        }
        console.error('Error compressing image:', error);
      }
      if (fileInputRef.current) fileInputRef.current.value = '';
    };

    const handleAvatarConfirm = async () => {
      if (avatarSaving) return;
      setAvatarSaving(true);
      try {
        const patch: Parameters<
          typeof ipcService.file.updateManagerPersonalizationForSession
        >[1] = {
          avatar: pendingAvatarColor,
        };
        if (pendingAvatarColor === 'custom' && pendingCustomAvatar) {
          patch.customAvatar = pendingCustomAvatar;
        }
        const updated = await ipcService.file.updateManagerPersonalizationForSession(
          session.id,
          patch,
        );
        const nextAvatarColor =
          updated.avatar === 'custom' && updated.customAvatar
            ? 'custom'
            : normalizePresetAvatarKey(updated.avatar);
        const displayedCustomAvatar =
          nextAvatarColor === 'custom' ? updated.customAvatar : '';

        setAvatarColor(nextAvatarColor);
        setCustomAvatar(updated.customAvatar);
        personalizationStore.setSessionAvatar(
          session.id,
          nextAvatarColor,
          displayedCustomAvatar,
        );
        if (managerSession.session?.id === session.id) {
          personalizationStore.applyConfig(updated);
          personalizationStore.broadcastConfig(updated);
        }
        onAvatarChange?.(nextAvatarColor, displayedCustomAvatar);
        setShowAvatarModal(false);
      } catch (error) {
        toastController.error({
          title: t`Failed to save`,
          description: error instanceof Error ? error.message : t`Try again.`,
          timeout: 3000,
        });
      } finally {
        setAvatarSaving(false);
      }
    };

    const openAvatarModal = () => {
      logManagerConfigClick('identity_section', 'edit_avatar', session);
      setPendingAvatarColor(avatarColor);
      setPendingCustomAvatar(customAvatar);
      setShowAvatarModal(true);
    };

    const saveIdentityPatch = useCallback(
      (
        patch: Parameters<
          typeof ipcService.file.updateManagerPersonalizationForSession
        >[1],
      ) => {
        const saveOperation = saveQueueRef.current
          .catch(() => undefined)
          .then(async () => {
            try {
              const updated =
                await ipcService.file.updateManagerPersonalizationForSession(
                  session.id,
                  patch,
                );
              personalizationStore.applySessionConfig({
                sessionId: session.id,
                roleName: updated.roleName,
                avatar: updated.avatar,
                customAvatar: updated.customAvatar,
                description: updated.description,
                userProfile: updated.userProfile,
              });

              if (patch.roleName !== undefined) {
                const nextRoleName = updated.roleName || 'Manager';
                onRoleNameChange?.(nextRoleName);
                if (session.name !== nextRoleName) {
                  void session.updateName(nextRoleName);
                }
              }

              if (managerSession.session?.id === session.id) {
                personalizationStore.applyConfig(updated);
                personalizationStore.broadcastConfig(updated);
              }
            } catch (error) {
              toastController.error({
                title: t`Failed to save`,
                description: error instanceof Error ? error.message : t`Try again.`,
                timeout: 3000,
              });
            }
          });

        saveQueueRef.current = saveOperation;
      },
      [managerSession, onRoleNameChange, session],
    );

    if (loading) {
      return <div className='flex-1 p-6' />;
    }

    const previewDescription =
      managerDescription.trim() ||
      t`Hey! I'm your personal Project Manager. Tell me what you need, and I'll handle the rest.`;

    return (
      <div className='flex gap-[54px] pb-5'>
        {/* Left: Form */}
        <div className='flex min-w-0 flex-1 flex-col gap-6'>
          <SettingsGroup
            title={
              <span className='inline-flex items-center gap-2'>
                <Trans>Manager profile</Trans>
                <span className='text-[12px] font-normal leading-[18px] text-black-clear-45-v2'>
                  <Trans>Required</Trans>
                </span>
              </span>
            }
          >
            <SettingsCard>
              <SettingsCardRow
                className='identity-settings-card-row identity-settings-avatar-row'
                label={
                  <div className='size-10 shrink-0'>
                    {avatarColor === 'custom' && customAvatar ? (
                      <img
                        src={customAvatar}
                        alt='avatar'
                        className='size-10 rounded-full object-cover'
                      />
                    ) : (
                      <PresetAvatar avatar={avatarColor as PresetAvatarKey} size={40} />
                    )}
                  </div>
                }
              >
                <div className='flex w-full items-center justify-end'>
                  <Button
                    variant='outline'
                    size={36}
                    className={settingsOutlineButtonClass}
                    onPress={openAvatarModal}
                  >
                    <Trans>Edit avatar</Trans>
                  </Button>
                </div>
              </SettingsCardRow>

              <SettingsCardDivider />

              <SettingsCardRow
                className='identity-settings-card-row'
                label={<Trans>Manager name</Trans>}
              >
                <Input
                  aria-label={t`Manager name`}
                  value={roleName}
                  maxLength={ROLE_NAME_LIMIT}
                  onFocus={() =>
                    logManagerConfigClick('identity_section', 'manager_name_input', session)
                  }
                  onValueChange={value => {
                    const nextRoleName = value.slice(0, ROLE_NAME_LIMIT);
                    setRoleName(nextRoleName);
                    onRoleNameChange?.(nextRoleName);
                  }}
                  onBlur={() =>
                    saveIdentityPatch({ roleName: roleName.trim() || 'Manager' })
                  }
                  placeholder={t`Manager`}
                  endContent={
                    <span className='shrink-0 text-[12px] leading-[18px] text-black-clear-25-v2'>
                      {roleName.length}/{ROLE_NAME_LIMIT}
                    </span>
                  }
                />
              </SettingsCardRow>

              <SettingsCardDivider />

              <SettingsCardRow
                className='identity-settings-card-row identity-settings-card-row-full'
                label={<Trans>What does this manager do?</Trans>}
              >
                <div className='relative w-full'>
                  <Textarea
                    aria-label={t`What does this manager do?`}
                    value={managerDescription}
                    maxLength={DESCRIPTION_LIMIT}
                    onFocus={() =>
                      logManagerConfigClick('identity_section', 'identity_input', session)
                    }
                    onValueChange={value =>
                      setManagerDescription(value.slice(0, DESCRIPTION_LIMIT))
                    }
                    onBlur={() =>
                      saveIdentityPatch({ description: managerDescription })
                    }
                    classNames={{ input: '!pr-12 !pb-5' }}
                    placeholder={t`Describe what this manager does…`}
                  />
                  <span className='pointer-events-none absolute right-2 bottom-[6px] text-[12px] leading-[18px] text-black-clear-25-v2'>
                    {managerDescription.length}/{DESCRIPTION_LIMIT}
                  </span>
                </div>
              </SettingsCardRow>
            </SettingsCard>
          </SettingsGroup>

          <SettingsGroup
            title={
              <span className='inline-flex items-center gap-2'>
                <Trans>About you</Trans>
                <span className='text-[12px] font-normal leading-[18px] text-black-clear-45-v2'>
                  <Trans>Optional</Trans>
                </span>
              </span>
            }
          >
            <SettingsCard>
              <SettingsCardRow
                className='identity-settings-card-row'
                label={<Trans>What to call you</Trans>}
              >
                <Input
                  aria-label={t`What to call you`}
                  value={userNickname}
                  maxLength={NICKNAME_LIMIT}
                  onFocus={() =>
                    logManagerConfigClick('identity_section', 'user_name_input', session)
                  }
                  onValueChange={value => setUserNickname(value.slice(0, NICKNAME_LIMIT))}
                  onBlur={() =>
                    saveIdentityPatch({ userProfile: { nickname: userNickname } })
                  }
                  placeholder={t`e.g. Verdee, or a nickname`}
                  endContent={
                    <span className='shrink-0 text-[12px] leading-[18px] text-black-clear-25-v2'>
                      {userNickname.length}/{NICKNAME_LIMIT}
                    </span>
                  }
                />
              </SettingsCardRow>

              <SettingsCardDivider />

              <SettingsCardRow
                className='identity-settings-card-row'
                label={<Trans>Preferred Language</Trans>}
              >
                <Select
                  aria-label={t`Preferred Language`}
                  className='w-full'
                  size={36}
                  classNames={settingsSelectClassNames}
                  popoverProps={settingsSelectPopoverProps}
                  listboxProps={settingsSelectListboxProps}
                  selectedKeys={new Set([
                    resolvePreferredLanguageLocale(preferredLanguage).code,
                  ])}
                  onOpenChange={open => {
                    if (open) {
                      logManagerConfigClick(
                        'identity_section',
                        'language_select',
                        session,
                      );
                    }
                  }}
                  onSelectionChange={keys => {
                    const localeCode = Array.from(keys)[0] as LocaleCode;
                    const locale = SUPPORTED_LOCALES.find(
                      item => item.code === localeCode,
                    );
                    if (locale) {
                      setPreferredLanguage(locale.nativeName);
                      saveIdentityPatch({
                        userProfile: { preferredLanguage: locale.nativeName },
                      });
                    }
                  }}
                >
                  {SUPPORTED_LOCALES.map(locale => (
                    <SelectItem key={locale.code} textValue={locale.nativeName}>
                      <div className='flex items-center gap-2'>
                        <span className='text-[14px]'>{locale.nativeName}</span>
                        <span className='text-[14px] text-clear-400'>
                          ({locale.name})
                        </span>
                      </div>
                    </SelectItem>
                  ))}
                </Select>
              </SettingsCardRow>

              <SettingsCardDivider />

              <SettingsCardRow
                className='identity-settings-card-row identity-settings-card-row-full'
                label={<Trans>Background</Trans>}
              >
                <div className='relative w-full'>
                  <Textarea
                    aria-label={t`Background`}
                    value={background}
                    maxLength={BACKGROUND_LIMIT}
                    onFocus={() =>
                      logManagerConfigClick('identity_section', 'identity_input', session)
                    }
                    onValueChange={value => setBackground(value.slice(0, BACKGROUND_LIMIT))}
                    onBlur={() =>
                      saveIdentityPatch({ userProfile: { background } })
                    }
                    classNames={{ input: '!pr-12 !pb-5' }}
                    placeholder={t`Your work, projects, preferences…`}
                  />
                  <span className='pointer-events-none absolute right-2 bottom-[6px] text-[12px] leading-[18px] text-black-clear-25-v2'>
                    {background.length}/{BACKGROUND_LIMIT}
                  </span>
                </div>
              </SettingsCardRow>
            </SettingsCard>
          </SettingsGroup>
        </div>

        {/* Right: Preview Card - hidden when container < 630px */}
        <ManagerCardPreview
          avatarColor={avatarColor}
          customAvatar={customAvatar}
          description={previewDescription}
          roleName={roleName}
        />

        <AvatarPickerModal
          isOpen={showAvatarModal}
          pendingAvatarColor={pendingAvatarColor}
          pendingCustomAvatar={pendingCustomAvatar}
          saving={avatarSaving}
          fileInputRef={fileInputRef}
          onOpenChange={open => !open && setShowAvatarModal(false)}
          onAvatarSelect={setPendingAvatarColor}
          onFileUpload={handleFileUpload}
          onConfirm={handleAvatarConfirm}
        />
      </div>
    );
});
