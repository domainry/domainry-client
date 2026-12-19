import { heroui } from '@heroui/react';
import path from 'path';
import { createRequire } from 'module';
import { fileURLToPath } from 'url';
import { designTokens } from './tokens.js';

const require = createRequire(import.meta.url);
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const herouiThemePath = path.dirname(require.resolve('@heroui/theme/package.json'));

const V2_SUFFIX = '-v2';

function buildV2ColorsAndVars(tokens) {
  const lightVars = {};
  const darkVars = {};
  const colors = {};

  function walk(obj, pathArr = []) {
    for (const [key, val] of Object.entries(obj)) {
      if (val && typeof val === 'object' && 'light' in val && 'dark' in val) {
        const name = [...pathArr, key].join('-');
        const varName = `--color-${name}${V2_SUFFIX}`;
        lightVars[varName] = val.light;
        darkVars[varName] = val.dark;

        colors[`${name}${V2_SUFFIX}`] = `var(${varName})`;
      } else if (val && typeof val === 'object') {
        walk(val, [...pathArr, key]);
      }
    }
  }

  walk(tokens);
  return { lightVars, darkVars, colors };
}

const { lightVars: v2LightVars, darkVars: v2DarkVars, colors: v2Colors } = buildV2ColorsAndVars(designTokens);

export default {
  darkMode: 'class',
  content: [
    path.join(__dirname, 'src/**/*.{js,ts,jsx,tsx}'),
    path.join(herouiThemePath, 'dist/**/*.{js,ts,jsx,tsx,mjs}'),
  ],
  theme: {
    extend: {
      maxWidth: {
        '3xl': '50rem',
      },
      colors: {
        ...v2Colors,
        verdent: {
          light: '#376042',
          dark: '#E7ECE1',
        },
        breadcrumbs: {
          light: "#FFFFFF",
          dark: "#161618"
        },
        clear: {
          50: { light: 'rgba(0,0,0,0.04)', dark: 'rgba(255,255,255,0.04)' },
          100: { light: 'rgba(0,0,0,0.06)', dark: 'rgba(255,255,255,0.06)' },
          200: { light: 'rgba(0,0,0,0.10)', dark: 'rgba(255,255,255,0.10)' },
          300: { light: 'rgba(0,0,0,0.15)', dark: 'rgba(255,255,255,0.15)' },
          400: { light: 'rgba(0,0,0,0.25)', dark: 'rgba(255,255,255,0.25)' },
          500: { light: 'rgba(0,0,0,0.35)', dark: 'rgba(255,255,255,0.35)' },
          600: { light: 'rgba(0,0,0,0.45)', dark: 'rgba(255,255,255,0.45)' },
          700: { light: 'rgba(0,0,0,0.65)', dark: 'rgba(255,255,255,0.65)' },
          800: { light: 'rgba(0,0,0,0.85)', dark: 'rgba(255,255,255,0.85)' },
          900: { light: 'rgba(0,0,0,1.00)', dark: 'rgba(255,255,255,1.00)' },
        },
        'clear-reverse': {
          50: { dark: 'rgba(0,0,0,0.04)', light: 'rgba(255,255,255,0.04)' },
          100: { dark: 'rgba(0,0,0,0.06)', light: 'rgba(255,255,255,0.06)' },
          200: { dark: 'rgba(0,0,0,0.10)', light: 'rgba(255,255,255,0.10)' },
          300: { dark: 'rgba(0,0,0,0.15)', light: 'rgba(255,255,255,0.15)' },
          400: { dark: 'rgba(0,0,0,0.25)', light: 'rgba(255,255,255,0.25)' },
          500: { dark: 'rgba(0,0,0,0.35)', light: 'rgba(255,255,255,0.35)' },
          600: { dark: 'rgba(0,0,0,0.45)', light: 'rgba(255,255,255,0.45)' },
          700: { dark: 'rgba(0,0,0,0.65)', light: 'rgba(255,255,255,0.65)' },
          800: { dark: 'rgba(0,0,0,0.85)', light: 'rgba(255,255,255,0.85)' },
          900: { dark: 'rgba(0,0,0,1.00)', light: 'rgba(255,255,255,1.00)' },
        },
        bubble: {
          assistant: { light: 'rgba(255,255,255,1.00)', dark: 'rgba(39,39,42,1)' },
          user: { light: 'rgba(228, 228, 231, 1)', dark: 'rgba(63, 63, 70, 1)' },
        },
        icon: {
          'code-review': { light: '#12A150', dark: '#17C964' },
          'diff-lens': { light: '#9353D3', dark: '#AE7EDE' },
        },
        git: {
          added: { light: "#70b489", dark: "#70b489" },
          modified: { light: '#f1b467', dark: '#f1b467' },
          untracked: { light: '#88c0d0', dark: '#88c0d0' },
          deleted: { light: '#fc6b83', dark: '#fc6b83' },
          conflicted: { light: '#e4676b', dark: '#e4676b' },
          ignored: { light: 'rgba(228, 228, 228, 0.37)', dark: 'rgba(228, 228, 228, 0.37)' },
          staged: { light: '#70b489', dark: '#70b489' },
          renamed: { light: '#73c991', dark: '#73c991' },
        },
      },
      animation: {
        shimmer: 'shimmer 2s linear infinite',
        fadeIn: 'fadeIn 0.2s ease-out',
        slideIn: 'slideIn 0.3s ease-out',
        shine: 'shine 2s steps(48, end) infinite',
      },
      keyframes: {
        shimmer: {
          '0%': { transform: 'translateX(-100%) translateZ(0)' },
          '100%': { transform: 'translateX(100%) translateZ(0)' },
        },
        fadeIn: {
          '0%': { opacity: '0' },
          '100%': { opacity: '1' },
        },
        slideIn: {
          '0%': { opacity: '0', transform: 'translateY(10px) scale(0.95) translateZ(0)' },
          '100%': { opacity: '1', transform: 'translateY(0) scale(1) translateZ(0)' },
        },
        shine: {
          '0%': { 'background-position': '-100% 0' },
          '100%': { 'background-position': '250% 0' },
        },
      },
    },
  },
  plugins: [
    heroui(),
    function ({ addUtilities }) {
      addUtilities({
        '.no-aria-opacity': {
          '&[aria-expanded="true"]': { opacity: '1 !important' },
        },
        '.bg-divider': {
          'background-color': 'hsl(var(--heroui-divider) / 0.1) !important',
        },
        // Verdent dropdown section divider override
        '.verd-dropdown li[role="separator"]': {
          'margin-top': '6px !important',
          'margin-bottom': '6px !important',
          'height': '1px !important',
          'background-color': 'var(--color-black-clear-6-v2) !important',
          'border': 'none !important',
        },
        // Verdent dropdown section base (outer li) margin override
        '.verd-dropdown li[data-slot="base"][role="presentation"]': {
          'margin-bottom': '0 !important',
        },
      });
    },
    function ({ theme, addBase, addUtilities }) {
      const lightVars = {};
      const darkVars = {};
      const utils = {};

      function walk(obj, path = []) {
        for (const [key, val] of Object.entries(obj)) {
          if (val && typeof val === 'object' && 'light' in val && 'dark' in val) {
            const name = [...path, key].join('-');
            lightVars[`--color-${name}`] = val.light;
            darkVars[`--color-${name}`] = val.dark;
            utils[`.text-${name}`] = { color: `var(--color-${name})` };
            utils[`.bg-${name}`] = { 'background-color': `var(--color-${name})` };
            utils[`.border-${name}`] = { 'border-color': `var(--color-${name})` };
          } else if (val && typeof val === 'object') {
            walk(val, [...path, key]);
          }
        }
      }

      walk(theme('colors'));

      addBase({
        ':root': lightVars,
        '.dark': darkVars,
      });
      addUtilities(utils, { variants: ['responsive', 'hover', 'dark'] });
    },
    function ({ addBase }) {
      addBase({
        ':root': v2LightVars,
        '.dark': v2DarkVars,
      });
    },
  ],
};
