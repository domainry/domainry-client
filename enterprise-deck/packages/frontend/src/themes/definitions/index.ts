import type { EditorTheme } from '../schema';

import verdentDark from './verdent/verdent-dark.json';
import verdentLight from './verdent/verdent-light.json';
import pierreDark from './pierre/pierre-dark.json';
import pierreLight from './pierre/pierre-light.json';

export const builtinThemes: EditorTheme[] = [
  verdentDark as EditorTheme,
  verdentLight as EditorTheme,
  pierreDark as EditorTheme,
  pierreLight as EditorTheme,
];
