/**
 * Slack App 创建向导用 manifest（YAML/JSON 粘贴到 api.slack.com/apps）。
 * `users:write`：Gateway 调用 `users.setPresence`（setIsOnline）所需，缺则报 missing_scope。
 */
export const SLACK_APP_MANIFEST = {
  display_information: {
    name: 'Manager',
    description: 'Slack connector for Verdent',
  },
  features: {
    bot_user: { display_name: 'Manager', always_online: true },
    app_home: { messages_tab_enabled: true, messages_tab_read_only_enabled: false },
    slash_commands: [
      { command: '/manager', description: 'Send a message to Verdent', should_escape: false },
    ],
  },
  oauth_config: {
    scopes: {
      bot: [
        'chat:write',
        'channels:history',
        'channels:read',
        'groups:history',
        'groups:read',
        'im:history',
        'im:read',
        'im:write',
        'mpim:history',
        'mpim:read',
        'users:read',
        'users:write',
        'app_mentions:read',
        'assistant:write',
        'reactions:read',
        'reactions:write',
        'pins:read',
        'pins:write',
        'emoji:read',
        'commands',
        'files:read',
        'files:write',
      ],
    },
  },
  settings: {
    socket_mode_enabled: true,
    event_subscriptions: {
      bot_events: [
        'app_mention',
        'message.channels',
        'message.groups',
        'message.im',
        'message.mpim',
        'reaction_added',
        'reaction_removed',
        'member_joined_channel',
        'member_left_channel',
        'channel_rename',
        'pin_added',
        'pin_removed',
      ],
    },
  },
} as const;

const CJK_REGEX = /[\u3400-\u4DBF\u4E00-\u9FFF\uF900-\uFAFF]/g;
const DEFAULT_SLACK_BOT_NAME = 'Manager';

/**
 * Strip CJK characters from a Slack bot name (Slack manifest JSON
 * does not support CJK in display_name / app name). Falls back to
 * "Manager" when the result is empty.
 */
export function normalizeSlackBotName(name: string): string {
  return name.replace(CJK_REGEX, '').trim() || DEFAULT_SLACK_BOT_NAME;
}

function normalizeSlackSlashCommand(appName: string) {
  const compact = appName
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '');
  return compact || 'manager';
}

export function buildSlackAppManifest(appName: string) {
  const normalizedName = normalizeSlackBotName(appName);
  const normalizedSlashCommand = normalizeSlackSlashCommand(normalizedName);
  return {
    ...SLACK_APP_MANIFEST,
    display_information: {
      ...SLACK_APP_MANIFEST.display_information,
      name: normalizedName,
    },
    features: {
      ...SLACK_APP_MANIFEST.features,
      bot_user: {
        ...SLACK_APP_MANIFEST.features.bot_user,
        display_name: normalizedName,
      },
      slash_commands: [
        {
          ...SLACK_APP_MANIFEST.features.slash_commands[0],
          command: `/${normalizedSlashCommand}`,
          description: `Send a message to ${normalizedName}`,
        },
      ],
    },
  };
}

export function getSlackManifestJson(appName: string) {
  return JSON.stringify(buildSlackAppManifest(appName), null, 2);
}

export const slackManifestJson = JSON.stringify(SLACK_APP_MANIFEST, null, 2);
