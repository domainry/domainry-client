import alias from '@rollup/plugin-alias';
import commonjs from '@rollup/plugin-commonjs';
import image from '@rollup/plugin-image';
import json from '@rollup/plugin-json';
import resolve from '@rollup/plugin-node-resolve';
import typescript from '@rollup/plugin-typescript';
import { readFileSync } from 'fs';
import { dirname, resolve as pathResolve } from 'path';
import copy from 'rollup-plugin-copy';
import peerDepsExternal from 'rollup-plugin-peer-deps-external';
import postcss from 'rollup-plugin-postcss';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

const pkg = JSON.parse(readFileSync('./package.json', 'utf-8'));

const aliasEntries = [
  { find: '@', replacement: pathResolve(__dirname, 'src') },
  { find: '@assets', replacement: pathResolve(__dirname, 'src/assets') },
  { find: '@components', replacement: pathResolve(__dirname, 'src/components') },
  { find: '@styles', replacement: pathResolve(__dirname, 'src/styles') },
  { find: '@utils', replacement: pathResolve(__dirname, 'src/utils') },
  { find: '@types', replacement: pathResolve(__dirname, 'src/types') },
  { find: '@tests', replacement: pathResolve(__dirname, 'src/tests') },
  { find: '@plugins', replacement: pathResolve(__dirname, 'src/plugins') },
];

export default {
  input: 'src/lib/index.tsx',
  output: [
    {
      file: pkg.main,
      format: 'cjs',
      sourcemap: true,
      exports: 'named',
      inlineDynamicImports: true,
    },
    {
      file: pkg.module,
      format: 'esm',
      sourcemap: true,
      inlineDynamicImports: true,
    },
  ],
  plugins: [
    peerDepsExternal(),
    alias({ entries: aliasEntries }),
    resolve({
      extensions: ['.ts', '.tsx', '.js', '.jsx'],
    }),
    commonjs(),
    json(),
    image(),
    typescript({
      tsconfig: './tsconfig.build.json',
      declaration: true,
      declarationDir: 'dist/types',
    }),
    postcss({
      modules: {
        generateScopedName: '[name]__[local]___[hash:base64:5]',
      },
      inject: true,
      minimize: true,
      use: ['less'],
    }),
    copy({
      targets: [
        { src: 'src/assets/iconfont/*.woff2', dest: 'dist' },
      ],
    }),
  ],
  external: [
    'react/jsx-runtime',
    ...Object.keys(pkg.peerDependencies || {}),
  ],
};
