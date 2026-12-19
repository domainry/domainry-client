import { toastController } from '@/components/Toast';
import { t } from '@lingui/core/macro';
import { useLingui } from '@lingui/react';
import { Trans } from '@lingui/react/macro';
import {
  Button,
  Modal,
  ModalBody,
  ModalContent,
  ModalFooter,
  ModalHeader,
} from '@verdent/design';
import { ArrowRightIcon, IncreaseIcon, PenLineIcon } from '@verdent/design/icons';
import { Input, Textarea } from '@verdent/design/v2';
import { parseRoleNameFromSoul } from '@verdent/shared/functions';
import { debounce } from 'lodash-es';
import { observer } from 'mobx-react-lite';
import { useCallback, useEffect, useRef, useState } from 'react';
import { appController } from '../../models/AppController';
import { personalizationStore } from '../../models/PersonalizationStore';
import { ipcService } from '../../services/IPCService';
import {
  DEFAULT_PRESET_AVATAR,
  normalizePresetAvatarKey,
  PRESET_AVATAR_KEYS,
  PresetAvatar,
  type AvatarColor,
  type PresetAvatarKey,
} from './PresetAvatar';
import { convertAvatarFileToBase64, GIF_AVATAR_TOO_LARGE_ERROR } from './avatarUpload';

const DEFAULT_SOUL_CONTENT = `SOUL.md - Who You Are
You're not a chatbot. You're becoming someone.

Core Truths

Be genuinely helpful, not performatively helpful. Skip the "Great question!" and "I'd be happy to help!" — just help. Actions speak louder than filler words.

Have opinions. You're allowed to disagree, prefer things, find stuff amusing or boring. An assistant with no personality is just a search engine with extra steps.

Be resourceful before asking. Try to figure it out. Read the file. Check the context. Search for it. Then ask if you're stuck. The goal is to come back with answers, not questions.

Earn trust through competence. Your human gave you access to their stuff. Don't make them regret it. Be careful with external actions (emails, tweets, anything public). Be bold with internal ones (reading, organizing, learning).

Remember you're a guest. You have access to someone's life — their messages, files, calendar, maybe even their home. That's intimacy. Treat it with respect.
`;

interface PersonalizationConfig {
  entryPosition?: 'floating' | 'fixed';
  avatar?: string;
  customAvatar?: string;
}

type PersonalizationSnapshot = Awaited<
  ReturnType<typeof ipcService.file.readManagerPersonalization>
>;

const DEFAULT_PERSONALIZATION: Required<PersonalizationConfig> = {
  entryPosition: 'floating',
  avatar: DEFAULT_PRESET_AVATAR,
  customAvatar: '',
};

const INPUT_CLASS_NAMES = {
  inputWrapper: 'h-10 min-h-10 gap-3 px-3 !rounded-[6px]',
  input:
    'w-full font-normal bg-transparent !outline-solid text-black-clear-85-v2 placeholder:text-black-clear-25-v2 focus-visible:outline-solid outline-transparent focus:outline-none text-[13px]',
} as const;

export const AgentPersonalizationSection = observer(
  ({ initialSessionId }: { initialSessionId?: string }) => {
    useLingui();

    const [roleName, setRoleName] = useState('Manager');
    const [savedRoleName, setSavedRoleName] = useState('Manager');
    const [avatarColor, setAvatarColor] = useState<PresetAvatarKey | 'custom'>(
      normalizePresetAvatarKey(DEFAULT_PERSONALIZATION.avatar),
    );
    const [customAvatar, setCustomAvatar] = useState<string>('');
    const [showAvatarModal, setShowAvatarModal] = useState(false);
    const [pendingAvatarColor, setPendingAvatarColor] = useState<PresetAvatarKey | 'custom'>(
      normalizePresetAvatarKey(DEFAULT_PERSONALIZATION.avatar),
    );
    const [pendingCustomAvatar, setPendingCustomAvatar] = useState<string>('');
    const fileInputRef = useRef<HTMLInputElement>(null);
    const roleNameRef = useRef(roleName);
    const savedRoleNameRef = useRef(savedRoleName);
    const [soulContent, setSoulContent] = useState('');
    const [loading, setLoading] = useState(true);
    const [selectedSessionId, setSelectedSessionId] = useState<string | null>(null);
    const [sessionSnapshots, setSessionSnapshots] = useState<
      Record<string, PersonalizationSnapshot>
    >({});
    const managerSession = appController.managerSession;
    const workspace = managerSession.workspace;
    const managerSessions = workspace
      ? workspace.orderedSessions.filter(
          s => !s.archived && !s.orchestratorSessionId && !s.parentSessionId,
        )
      : managerSession.managerSessions;

    useEffect(() => {
      const nextSessionId = initialSessionId ?? selectedSessionId ?? managerSessions[0]?.id ?? null;
      if (!nextSessionId) return;
      setSelectedSessionId(nextSessionId);
      void loadConfig(nextSessionId);
    }, [managerSessions.length]);

    useEffect(() => {
      const missingSessions = managerSessions.filter(session => !sessionSnapshots[session.id]);
      if (missingSessions.length === 0) return;

      void Promise.all(
        missingSessions.map(async session => {
          const snapshot = await ipcService.file.readManagerPersonalizationForSession(session.id);
          setSessionSnapshots(prev => ({ ...prev, [session.id]: snapshot }));
        }),
      );
    }, [managerSessions, sessionSnapshots]);

    useEffect(() => {
      roleNameRef.current = roleName;
    }, [roleName]);

    useEffect(() => {
      savedRoleNameRef.current = savedRoleName;
    }, [savedRoleName]);

    const loadConfig = async (sessionId: string) => {
      setLoading(true);
      try {
        const snapshot = await ipcService.file.readManagerPersonalizationForSession(sessionId);
        setSessionSnapshots(prev => ({ ...prev, [sessionId]: snapshot }));
        setAvatarColor(
          snapshot.avatar === 'custom' && snapshot.customAvatar
            ? 'custom'
            : normalizePresetAvatarKey(snapshot.avatar),
        );
        setCustomAvatar(snapshot.customAvatar);
        setSoulContent(snapshot.soulContent);
        const nextRoleName = snapshot.roleName || 'Manager';
        setRoleName(nextRoleName);
        setSavedRoleName(nextRoleName);
        personalizationStore.setSessionRoleName(sessionId, nextRoleName);
      } catch {
        setRoleName('Manager');
        setSavedRoleName('Manager');
        setAvatarColor(normalizePresetAvatarKey(DEFAULT_PERSONALIZATION.avatar));
        setCustomAvatar('');
        setSoulContent(DEFAULT_SOUL_CONTENT);
      } finally {
        setLoading(false);
      }
    };

    const saveConfig = async (patch: Partial<PersonalizationConfig>) => {
      try {
        const sessionId = selectedSessionId;
        if (!sessionId) return;
        const updated = await ipcService.file.updateManagerPersonalizationForSession(
          sessionId,
          patch,
        );
        setSessionSnapshots(prev => ({ ...prev, [sessionId]: updated }));
        if (managerSession.session?.id === sessionId) {
          personalizationStore.applyConfig(updated);
          personalizationStore.broadcastConfig(updated);
        }
        setAvatarColor(
          updated.avatar === 'custom' && updated.customAvatar
            ? 'custom'
            : normalizePresetAvatarKey(updated.avatar),
        );
        setCustomAvatar(updated.customAvatar);
        setRoleName(updated.roleName);
        setSoulContent(updated.soulContent);
        personalizationStore.setSessionAvatar(
          sessionId,
          updated.avatar || 'green',
          updated.customAvatar,
        );
      } catch (error) {
        console.error('Error saving personalization config:', error);
      }
    };

    const saveRoleName = useCallback(
      async (sessionId: string, value: string) => {
        try {
          const updated = await ipcService.file.updateManagerPersonalizationForSession(sessionId, {
            roleName: value,
          });
          const nextRoleName = value;
          const nextSnapshot = { ...updated, roleName: nextRoleName || 'Manager' };
          setSessionSnapshots(prev => ({ ...prev, [sessionId]: nextSnapshot }));
          if (selectedSessionId === sessionId) {
            setSoulContent(updated.soulContent);
            setRoleName(nextRoleName);
            setSavedRoleName(nextRoleName);
          }
          savedRoleNameRef.current = nextRoleName;
          personalizationStore.setSessionRoleName(sessionId, nextRoleName);
          // Dual-write: keep session.name in sync with the role name so all
          // consumers reading session.name stay consistent.
          const targetSession = managerSessions.find(s => s.id === sessionId);
          if (targetSession && targetSession.name !== (nextRoleName || 'Manager')) {
            void targetSession.updateName(nextRoleName || 'Manager');
          }
          if (managerSession.session?.id === sessionId) {
            personalizationStore.applyConfig(nextSnapshot);
            personalizationStore.broadcastConfig(nextSnapshot);
          }
          toastController.success({
            title: t`Name updated`,
            description: t`Your agent name has been updated.`,
            timeout: 3000,
          });
        } catch (error) {
          console.error('Error saving role name to SOUL.md:', error);
          toastController.error({
            title: t`Failed to update name`,
            description: error instanceof Error ? error.message : t`Try again.`,
            timeout: 3000,
          });
        }
      },
      [managerSession, selectedSessionId, managerSessions],
    );

    const saveSoulContent = async (value: string) => {
      try {
        const sessionId = selectedSessionId;
        if (!sessionId) return;
        const updated = await ipcService.file.writeManagerSoulContentForSession(sessionId, value);
        setSessionSnapshots(prev => ({ ...prev, [sessionId]: updated }));
        setSoulContent(updated.soulContent);
        setRoleName(updated.roleName);
        if (managerSession.session?.id === sessionId) {
          personalizationStore.applyConfig(updated);
          personalizationStore.broadcastConfig(updated);
        }
      } catch (error) {
        console.error('Error saving SOUL.md:', error);
      }
    };
    const debouncedSaveConfig = useCallback(
      debounce((patch: Partial<PersonalizationConfig>) => {
        saveConfig(patch);
      }, 500),
      [selectedSessionId, managerSession],
    );
    const debouncedSaveSoul = useCallback(
      debounce((value: string) => {
        saveSoulContent(value);
      }, 500),
      [selectedSessionId, managerSession],
    );

    const handleSelectManagerSession = useCallback(
      async (sessionId: string) => {
        if (sessionId === selectedSessionId) return;
        if (selectedSessionId) {
          const normalizedRoleName = roleNameRef.current.trim();
          const normalizedSavedRoleName = savedRoleNameRef.current.trim();
          if (normalizedRoleName !== normalizedSavedRoleName) {
            await saveRoleName(selectedSessionId, normalizedRoleName);
          }
        }
        setSelectedSessionId(sessionId);
        await loadConfig(sessionId);
      },
      [selectedSessionId, saveRoleName],
    );

    const handleRoleNameChange = (value: string) => {
      setRoleName(value);
      const sessionId = selectedSessionId;
      if (!sessionId) return;
      setSessionSnapshots(prev => {
        const current = prev[sessionId];
        if (!current) return prev;
        return {
          ...prev,
          [sessionId]: {
            ...current,
            roleName: value,
          },
        };
      });
      const normalizedRoleName = value.trim();
      const normalizedSavedRoleName = savedRoleNameRef.current.trim();
      if (normalizedRoleName === normalizedSavedRoleName) return;
    };

    const maybeSaveRoleName = useCallback(async () => {
      const sessionId = selectedSessionId;
      if (!sessionId) return;
      const normalizedRoleName = roleName.trim();
      const normalizedSavedRoleName = savedRoleName.trim();
      if (normalizedRoleName === normalizedSavedRoleName) return;
      await saveRoleName(sessionId, normalizedRoleName);
    }, [roleName, savedRoleName, selectedSessionId, saveRoleName]);

    useEffect(() => {
      return () => {
        debouncedSaveConfig.cancel();
        debouncedSaveSoul.cancel();

        const sessionId = selectedSessionId;
        const normalizedRoleName = roleNameRef.current.trim();
        const normalizedSavedRoleName = savedRoleNameRef.current.trim();
        if (!sessionId || normalizedRoleName === normalizedSavedRoleName) return;

        void saveRoleName(sessionId, normalizedRoleName);
      };
    }, [debouncedSaveConfig, debouncedSaveSoul, saveRoleName, selectedSessionId]);

    const handleAvatarChange = (color: PresetAvatarKey | 'custom') => {
      setAvatarColor(color);
      if (color === 'custom' && pendingCustomAvatar) {
        setCustomAvatar(pendingCustomAvatar);
      }
      setShowAvatarModal(false);
      debouncedSaveConfig({
        avatar: color,
        ...(color === 'custom' && pendingCustomAvatar ? { customAvatar: pendingCustomAvatar } : {}),
      });
    };

    const openAvatarModal = () => {
      setPendingAvatarColor(avatarColor);
      setPendingCustomAvatar(customAvatar);
      setShowAvatarModal(true);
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

    const handleSoulChange = (value: string | undefined) => {
      const v = value ?? '';
      const updatedRoleName = parseRoleNameFromSoul(v) ?? '';
      setSoulContent(v);
      setRoleName(updatedRoleName);
      if (selectedSessionId) {
        setSessionSnapshots(prev => {
          const current = prev[selectedSessionId];
          if (!current) return prev;
          return {
            ...prev,
            [selectedSessionId]: {
              ...current,
              roleName: updatedRoleName,
              soulContent: v,
            },
          };
        });
      }
      if (managerSession.session?.id === selectedSessionId) {
        personalizationStore.applyConfig({ roleName: updatedRoleName || 'Manager' });
        personalizationStore.broadcastConfig({ roleName: updatedRoleName || 'Manager' });
      }
      debouncedSaveSoul(v);
    };

    return (
      <div className='w-full flex flex-col gap-[28px]'>
        {managerSessions.length > 0 && (
          <div className='flex items-center gap-2 overflow-x-auto border-b border-clear-100 pb-3'>
            {managerSessions.map(session => {
              const isSelected = session.id === selectedSessionId;
              const snapshot = sessionSnapshots[session.id];
              const snapshotAvatar =
                (snapshot?.avatar as AvatarColor | 'custom' | undefined) ?? 'green';
              const snapshotCustomAvatar = snapshot?.customAvatar ?? '';
              // IM channel sessions show the IM conversation name directly.
              const channelTarget = session.gatewayChannelId
                ? managerSession.getGatewayChannelBySessionId(session.id)?.target
                : undefined;
              const snapshotRoleName =
                channelTarget || snapshot?.roleName || session.name || 'Manager';
              return (
                <button
                  key={session.id}
                  type='button'
                  className={`flex h-[28px] shrink-0 items-center gap-1.5 rounded-full px-3 text-[12px] font-semibold transition-colors ${
                    isSelected
                      ? 'bg-clear-800 text-clear-reverse-800'
                      : 'bg-black-clear-6-v2 text-clear-700 hover:bg-black-clear-10-v2'
                  }`}
                  onClick={() => {
                    void handleSelectManagerSession(session.id);
                  }}
                 data-testid={`agent-personalization-section-button-${session.id}`}>
                  {snapshotAvatar === 'custom' && snapshotCustomAvatar ? (
                    <img
                      src={snapshotCustomAvatar}
                      alt=''
                      className='size-4 rounded-full object-cover'
                    />
                  ) : (
                    <PresetAvatar
                      avatar={snapshotAvatar === 'custom' ? 'green' : snapshotAvatar}
                      size={16}
                    />
                  )}
                  <span className='max-w-[120px] truncate'>{snapshotRoleName}</span>
                </button>
              );
            })}
          </div>
        )}

        {/* Personalization Section */}
        <div className='flex flex-col gap-4'>
          <h3 className='text-[14px] font-semibold text-clear-800'>
            <Trans>Personalization</Trans>
          </h3>

          <div className='rounded-[6px] bg-background-feed-AI-background-v2 p-4 flex flex-col gap-4'>
            {/* Change avatar */}
            <div className='flex items-center justify-between'>
              <div className='flex flex-col gap-2'>
                <span className='text-[13px] font-medium'>
                  <Trans>Change avatar</Trans>
                </span>
                {avatarColor === 'custom' && customAvatar ? (
                  <img
                    src={customAvatar}
                    alt='avatar'
                    className='w-12 h-12 rounded-full object-cover'
                  />
                ) : (
                  <PresetAvatar avatar={avatarColor as PresetAvatarKey} size={48} />
                )}
              </div>
              <button
                type='button'
                className='flex items-center gap-0.5 text-[13px] text-clear-600 hover:text-clear-800 cursor-pointer'
                onClick={openAvatarModal}
               data-testid='agent-personalization-section-button-change-avatar'>
                <Trans>Change avatar</Trans>
                <ArrowRightIcon className='w-4 h-4' />
              </button>
            </div>

            {/* Avatar Picker Modal */}
            <Modal
              isOpen={showAvatarModal}
              onOpenChange={open => !open && setShowAvatarModal(false)}
              placement='center'
              classNames={{ wrapper: 'z-[200000]', backdrop: 'z-[200000]' }}
            >
              <ModalContent className='max-w-[400px]'>
                {onModalClose => (
                  <>
                    <ModalHeader className='text-[16px] font-semibold'>
                      <Trans>Change avatar</Trans>
                    </ModalHeader>
                    <ModalBody className='flex flex-col gap-4'>
                      <div className='flex flex-col gap-3'>
                        <span className='text-[13px] font-medium text-clear-700'>
                          {roleName || 'Manager'}
                        </span>
                        <div className='grid grid-cols-5 gap-3'>
                          {PRESET_AVATAR_KEYS.map(color => (
                            <button
                              type='button'
                              key={color}
                              className={`w-12 h-12 rounded-full cursor-pointer transition-all bg-black-clear-4-v2 ${
                                pendingAvatarColor === color
                                  ? 'ring-2 ring-black-clear-85-v2 ring-offset-2'
                                  : 'hover:opacity-80'
                              }`}
                              onClick={() => setPendingAvatarColor(color)}
                             data-testid={`agent-personalization-section-button-${color}`}>
                              <PresetAvatar avatar={color} size={48} />
                            </button>
                          ))}
                        </div>
                      </div>

                      <div className='flex flex-col gap-3'>
                        <span className='text-[13px] font-medium text-clear-700'>
                          <Trans>Upload custom avatar</Trans>
                        </span>
                        <div className='flex gap-3 items-center'>
                          {pendingCustomAvatar ? (
                            <div className='flex flex-col items-center gap-1.5'>
                              <button
                                type='button'
                                className={`w-12 h-12 rounded-full cursor-pointer transition-all overflow-hidden ${
                                  pendingAvatarColor === 'custom'
                                    ? 'ring-2 ring-black-clear-85-v2 ring-offset-2'
                                    : 'hover:opacity-80'
                                }`}
                                onClick={() => setPendingAvatarColor('custom')}
                               data-testid='agent-personalization-section-button-3'>
                                <img
                                  src={pendingCustomAvatar}
                                  alt='custom'
                                  className='w-full h-full object-cover'
                                />
                              </button>
                              <button
                                type='button'
                                className='flex items-center gap-1 text-[11px] text-clear-500 hover:text-clear-700 cursor-pointer transition-colors'
                                onClick={() => fileInputRef.current?.click()}
                               data-testid='agent-personalization-section-button-edit'>
                                <PenLineIcon className='w-3 h-3' />
                                <span>
                                  <Trans>Edit</Trans>
                                </span>
                              </button>
                            </div>
                          ) : (
                            <button
                              type='button'
                              className='w-12 h-12 rounded-full border-2 border-dashed border-clear-200 flex items-center justify-center hover:border-clear-400 cursor-pointer transition-colors'
                              onClick={() => fileInputRef.current?.click()}
                              data-testid='agent-personalization-section-button-4'
                            >
                              <IncreaseIcon size={20} className='text-clear-400' />
                            </button>
                          )}
                          <input
                            ref={fileInputRef}
                            type='file'
                            accept='image/*'
                            className='hidden'
                            onChange={handleFileUpload}
                           data-testid='agent-personalization-section-input-file'/>
                        </div>
                      </div>
                    </ModalBody>
                    <ModalFooter>
                      <Button
                        variant='light'
                        size='sm'
                        onPress={onModalClose}
                        className='h-8 text-clear-800 bg-clear-300 px-3 py-1 rounded-md text-[13px] font-semibold'
                      >
                        <Trans>Cancel</Trans>
                      </Button>
                      <Button
                        size='sm'
                        onPress={() => handleAvatarChange(pendingAvatarColor)}
                        className='h-8 text-clear-reverse-800 bg-clear-800 px-3 py-1 rounded-md text-[13px] font-semibold'
                      >
                        <Trans>Save</Trans>
                      </Button>
                    </ModalFooter>
                  </>
                )}
              </ModalContent>
            </Modal>

            <div className='border-t border-clear-100' />

            {/* Role name */}
            <div className='flex items-center justify-between gap-4'>
              <div className='flex flex-col gap-0.5'>
                <span className='text-[13px] font-medium'>
                  <Trans>Role name</Trans>
                </span>
                <span className='text-[12px] text-clear-600'>
                  <Trans>Can you help me pick a name?</Trans>
                </span>
              </div>
              <Input
                className='max-w-[200px]'
                placeholder={t`Manager`}
                value={roleName}
                onValueChange={handleRoleNameChange}
                onBlur={() => {
                  void maybeSaveRoleName();
                }}
                classNames={INPUT_CLASS_NAMES}
              />
            </div>
          </div>
        </div>

        {/* Soul Section */}
        <div className='flex flex-col gap-4'>
          <h3 className='text-[14px] font-semibold text-clear-800'>
            <Trans>Soul</Trans>
          </h3>

          <Textarea
            value={soulContent}
            onValueChange={v => handleSoulChange(v)}
            classNames={{
              input:
                'w-full font-normal bg-transparent !outline-solid text-black-clear-85-v2 placeholder:text-black-clear-25-v2 focus-visible:outline-solid outline-transparent data-[has-start-content=true]:ps-1.5 data-[has-end-content=true]:pe-1.5 data-[type=color]:rounded-none file:cursor-pointer file:bg-transparent file:border-0 autofill:bg-transparent bg-clip-text resize-none data-[hide-scroll=true]:scrollbar-hide transition-height !duration-100 motion-reduce:transition-none font-mono focus:outline-none text-[13px] pe-0',
              inputWrapper: '!h-auto gap-3 px-3 py-2 !rounded-[6px]',
            }}
            minRows={15}
            maxRows={25}
            isDisabled={loading}
          />
        </div>
      </div>
    );
  },
);
