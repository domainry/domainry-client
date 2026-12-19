import path from 'path';
import { fileURLToPath } from 'url';
import preset from '../tailwind.preset.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

export default {
  presets: [preset],
  content: [
    path.join(__dirname, '../stories/**/*.{js,ts,jsx,tsx}'),
    path.join(__dirname, '*.{js,ts,jsx,tsx}'),
    path.join(__dirname, '../../frontend/src/verdent-json-render/**/*.{js,ts,jsx,tsx}'),
    ...preset.content,
  ],
};
