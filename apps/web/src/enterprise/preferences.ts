import { appConfigSchema } from '../../../../enterprise-deck/packages/core/src/services/Configuration/configSchema.js';
import { defaultConfig } from '../../../../enterprise-deck/packages/core/src/services/Configuration/defaultConfig.js';

const appearance = appConfigSchema.pick({ theme: true, locale: true }).partial();
const preferences = appConfigSchema.pick({
  editor: true,
  terminal: true,
  diff: true,
  notificationInAppEnabled: true,
  notificationSystemEnabled: true,
  smartSuggestionsEnabled: true,
}).partial();
const deviceKey = 'deck.appearance';

function read(storage: Pick<Storage, 'getItem'>, key: string) {
  const raw = storage.getItem(key);
  if (raw) {
    try { return JSON.parse(raw); } catch { /* Fall back to the original Deck defaults. */ }
  }
  return {};
}

export function deckPreferences(storage: Pick<Storage, 'getItem' | 'setItem'>, scope?: string) {
  const key = 'deck.preferences.' + scope;
  const device = appearance.safeParse(read(storage, deviceKey)).data ?? {};
  const personal = scope ? preferences.safeParse(read(storage, key)).data ?? {} : {};
  const current = { ...defaultConfig, locale: 'zh-CN', ...device, ...personal };
  return {
    current,
    setAppearance(patch: { theme?: string; locale?: string }) {
      const value = appearance.parse({ ...device, ...patch });
      if (value.locale && !/^(en|zh-CN|zh-TW|ja|ko|es|pt|fr|de|it|tr|ar)$/.test(value.locale))
        throw Error('不支持该语言');
      storage.setItem(deviceKey, JSON.stringify(value));
      Object.assign(device, value);
      Object.assign(current, value);
    },
    update(patch: unknown) {
      if (!scope) throw Error('请先登录');
      if (!patch || typeof patch !== 'object' || Array.isArray(patch)) throw Error('偏好设置无效');
      const next = { ...personal, ...patch };
      for (const name of ['editor', 'terminal', 'diff'] as const) {
        if (!Object.hasOwn(patch, name)) continue;
        const fields = next[name];
        if (!fields || typeof fields !== 'object' || Array.isArray(fields)) throw Error('偏好设置无效');
        Object.assign(next, { [name]: { ...current[name], ...fields } });
      }
      const validated = preferences.safeParse(next);
      if (!validated.success) throw Error('当前不支持该设置或设置值无效');
      storage.setItem(key, JSON.stringify(validated.data));
      Object.assign(personal, validated.data);
      Object.assign(current, validated.data);
    },
  };
}

const projectFields = ['runScript', 'buildScript', 'worktreeFolder'] as const;
type ProjectOptions = Partial<Record<(typeof projectFields)[number], string>>;

function projectOptions(value: unknown): ProjectOptions {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw Error('项目设置无效');
  const entries = Object.entries(value);
  if (entries.some(([key, field]) => !projectFields.some(name => name === key) || typeof field !== 'string'))
    throw Error('项目设置无效');
  return Object.fromEntries(entries);
}

export function projectPreferences(storage: Pick<Storage, 'getItem' | 'setItem'>, scope: string, path: string) {
  const key = 'deck.project.' + JSON.stringify([scope, path]);
  const saved = read(storage, key);
  const name = typeof saved?.name === 'string' ? saved.name.trim() : '';
  let settings: ProjectOptions = {};
  try { settings = projectOptions(saved?.settings ?? {}); } catch { /* Ignore invalid stored fields. */ }
  return {
    name,
    settings,
    rename(value: unknown) {
      if (typeof value !== 'string' || !value.trim()) throw Error('项目名称不能为空');
      storage.setItem(key, JSON.stringify({ name: value.trim(), settings }));
    },
    update(value: unknown) {
      storage.setItem(key, JSON.stringify({ name, settings: { ...settings, ...projectOptions(value) } }));
    },
  };
}
