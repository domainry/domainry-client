import { t } from '@lingui/core/macro';
import debug from 'debug';
import { EventEmitter } from 'eventemitter3';
import { isHotkey } from 'is-hotkey';
import { evalExpr } from '../../utils/evalExpr';
import { formatShortcut } from '../../utils/formatShortcut';
import {
  defaultShortcuts,
  getAvailableShortcuts,
  ShortcutCommand,
  ShortcutContext,
  ShortcutKeyBinding,
} from './shortcuts';

const log = debug('verdent:shortcut-controller');

type ShortcutEvents = {
  [Command in ShortcutCommand]: () => void;
};

export class ShortcutController {
  private contexts: Partial<Record<ShortcutContext, boolean>> = {};
  private bindings: ShortcutKeyBinding[] = [...defaultShortcuts];
  private events = new EventEmitter<ShortcutEvents>();

  addContext(context: ShortcutContext) {
    this.contexts[context] = true;
  }

  removeContext(context: ShortcutContext) {
    delete this.contexts[context];
  }

  registerBinding(binding: ShortcutKeyBinding) {
    this.bindings.push(binding);
  }

  unregisterBinding(command: ShortcutCommand) {
    this.bindings = this.bindings.filter(b => b.command !== command);
  }

  handleDocumentKeyDown = (event: KeyboardEvent) => {
    for (const binding of this.bindings) {
      const keys = Array.isArray(binding.key) ? binding.key : [binding.key];
      const matched = keys.some(key => isHotkey(key, event));
      if (!matched || !this.isContextMatched(binding.when)) continue;
      if (this.events.listenerCount(binding.command) === 0) continue;

      log('shortcut-matched', { command: binding.command, key: binding.key, when: binding.when });
      event.preventDefault();
      this.forceTriggerCommand(binding.command);
      break;
    }
  };

  listenCommand(command: ShortcutCommand, callback: () => void) {
    this.events.on(command, callback);
    return () => {
      this.events.off(command, callback);
    };
  }

  listenCommands(commands: Partial<Record<ShortcutCommand, () => void>>) {
    const disposers: (() => void)[] = [];
    for (const [command, callback] of Object.entries(commands)) {
      disposers.push(this.listenCommand(command as ShortcutCommand, callback));
    }
    return () => {
      disposers.forEach(dispose => dispose());
    };
  }

  findKeybinding(command: ShortcutCommand) {
    const binding = this.bindings.find(b => b.command === command);
    return binding;
  }

  forceTriggerCommand(command: ShortcutCommand) {
    const binding = this.findKeybinding(command);
    if (!binding) return;
    log('forceTriggerCommand', { command, key: binding.key });
    this.events.emit(command);
    log('command triggered', binding.command, binding.key);
  }

  format(command: ShortcutCommand) {
    const bindings = this.findKeybinding(command);
    if (!bindings?.key) return;
    const keys = Array.isArray(bindings.key) ? bindings.key : [bindings.key];
    return keys.map(key => formatShortcut(key)).join(t` or `);
  }

  formatPrimary(command: ShortcutCommand) {
    const binding = this.findKeybinding(command);
    if (!binding?.key) return;
    return formatShortcut(Array.isArray(binding.key) ? binding.key[0] : binding.key);
  }

  formatWithTips(command: ShortcutCommand) {
    const desc = getAvailableShortcuts()[command];
    const binding = this.findKeybinding(command);
    if (!binding) return desc;
    return `${desc} (${this.format(command)})`;
  }

  private isContextMatched(when: string | undefined) {
    if (!when) return true;
    return evalExpr(when, this.contexts);
  }
}
