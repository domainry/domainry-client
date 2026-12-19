#!/usr/bin/env node
/**
 * Icon 增量更新脚本
 *
 * 用法:
 *   node scripts/add-icon.js <svg-path> [svg-path...]
 *
 * 示例:
 *   node scripts/add-icon.js /path/to/icon.svg
 *   node scripts/add-icon.js ./icons/new-icon.svg ./icons/another.svg
 *
 * 行为:
 *   - 根据 SVG 文件名生成组件名（如 add.svg -> AddIcon）
 *   - 若同名组件存在则更新，否则新增并更新 index.ts
 */
import fs from 'fs';
import path from 'path';
import { optimize } from 'svgo';
import { fileURLToPath } from 'url';
import { execSync } from 'child_process';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const TARGET_DIR = path.join(__dirname, '../src/icons');

function shouldPreserveColors(fileName) {
  return fileName.replace('.svg', '').toLowerCase().includes('-color');
}

function showHelp() {
  console.log(`
Icon 增量更新脚本

用法:
  node scripts/add-icon.js <svg-path> [svg-path...]

示例:
  node scripts/add-icon.js /path/to/icon.svg
  node scripts/add-icon.js ./icons/new-icon.svg ./icons/another.svg

行为:
  - 根据 SVG 文件名生成组件名（如 add.svg -> AddIcon）
  - 若同名组件存在则更新，否则新增并更新 index.ts
`);
}

function getSvgoConfig(fileName) {
  const baseName = fileName.replace('.svg', '');
  const preserveColors = shouldPreserveColors(fileName);
  const idPrefix = `${baseName.replace(/[^a-zA-Z0-9]+/g, '-')}-`;

  return {
    plugins: [
      {
        name: 'preset-default',
        params: {
          overrides: {
            cleanupIds: false,
          },
        },
      },
      {
        name: 'removeDimensions',
        active: true,
      },
      {
        name: 'convertColors',
        params: preserveColors ? { currentColor: false } : { currentColor: true },
      },
      {
        name: 'removeUnknownsAndDefaults',
        params: {
          keepDataAttrs: false,
          keepAriaAttrs: true,
          keepRoleAttr: true,
        },
      },
      {
        name: 'prefixIds',
        params: {
          prefix: idPrefix,
          delim: '',
          prefixIds: true,
          prefixClassNames: false,
        },
      },
      {
        name: 'removeComments',
        active: true,
      },
      {
        name: 'removeMetadata',
        active: true,
      },
      {
        name: 'mergePaths',
        active: true,
      },
    ],
    js2svg: {
      pretty: false,
      indent: 0,
    },
  };
}

function ensureDirectoryExists(dirPath) {
  if (!fs.existsSync(dirPath)) {
    fs.mkdirSync(dirPath, { recursive: true });
    console.log(`Created directory: ${dirPath}`);
  }
}

function toPascalCase(str) {
  return str
    .split('-')
    .map(word => word.charAt(0).toUpperCase() + word.slice(1))
    .join('');
}

async function optimizeSvgContent(svgContent, fileName) {
  try {
    const svgoConfig = getSvgoConfig(fileName);
    const result = optimize(svgContent, {
      ...svgoConfig,
      path: fileName,
    });

    let optimizedSvg = result.data;

    if (!shouldPreserveColors(fileName)) {
      optimizedSvg = optimizedSvg.replace(
        /\s+(?:(?:fill|stroke|stop)-)?opacity=(?:"[^"]*"|'[^']*')/g,
        '',
      );
    }

    optimizedSvg = optimizedSvg
      .replace(/<svg([^>]*)>/, '<svg$1 {...props}>')
      .replace(/style="([^"]*)"/g, (_, styleStr) => {
        const styleObj = styleStr
          .split(';')
          .filter(rule => rule.trim())
          .map(rule => {
            const [prop, value] = rule.split(':').map(s => s.trim());
            const camelCaseProp = prop.replace(/-([a-z])/g, g => g[1].toUpperCase());
            return `${camelCaseProp}: '${value}'`;
          })
          .join(', ');
        return `style={{${styleObj}}}`;
      })
      .replace(/stroke-linecap/g, 'strokeLinecap')
      .replace(/stroke-linejoin/g, 'strokeLinejoin')
      .replace(/stroke-width/g, 'strokeWidth')
      .replace(/stroke-dasharray/g, 'strokeDasharray')
      .replace(/stroke-dashoffset/g, 'strokeDashoffset')
      .replace(/stroke-miterlimit/g, 'strokeMiterlimit')
      .replace(/fill-rule/g, 'fillRule')
      .replace(/fill-opacity/g, 'fillOpacity')
      .replace(/stroke-opacity/g, 'strokeOpacity')
      .replace(/clip-path/g, 'clipPath')
      .replace(/clip-rule/g, 'clipRule')
      .replace(/font-family/g, 'fontFamily')
      .replace(/font-size/g, 'fontSize')
      .replace(/font-weight/g, 'fontWeight')
      .replace(/text-anchor/g, 'textAnchor')
      .replace(/text-decoration/g, 'textDecoration')
      .replace(/stop-color/g, 'stopColor')
      .replace(/stop-opacity/g, 'stopOpacity')
      .replace(/color-interpolation-filters/g, 'colorInterpolationFilters')
      .replace(/flood-opacity/g, 'floodOpacity');

    return optimizedSvg;
  } catch (error) {
    console.warn(`SVGO optimization failed for ${fileName}:`, error.message);
    console.warn('Falling back to basic cleanup...');

    const svgContentWithoutOpacity = shouldPreserveColors(fileName)
      ? svgContent
      : svgContent.replace(/\s+(?:(?:fill|stroke|stop)-)?opacity=(?:"[^"]*"|'[^']*')/g, '');

    return svgContentWithoutOpacity
      .replace(/<\?xml[^>]*\?>\s*/g, '')
      .replace(/<!--[\s\S]*?-->/g, '')
      .replace(/\s*width="[^"]*"/g, '')
      .replace(/\s*height="[^"]*"/g, '')
      .replace(/<svg([^>]*)>/, (match, attrs) => {
        if (!attrs.includes('viewBox')) {
          const widthMatch = svgContent.match(/width="([^"]*)"/);
          const heightMatch = svgContent.match(/height="([^"]*)"/);
          if (widthMatch && heightMatch) {
            attrs += ` viewBox="0 0 ${widthMatch[1]} ${heightMatch[1]}"`;
          }
        }
        return `<svg${attrs}>`;
      })
      .replace(/<svg([^>]*)>/, '<svg$1 {...props}>')
      .replace(/style="([^"]*)"/g, (_, styleStr) => {
        const styleObj = styleStr
          .split(';')
          .filter(rule => rule.trim())
          .map(rule => {
            const [prop, value] = rule.split(':').map(s => s.trim());
            const camelCaseProp = prop.replace(/-([a-z])/g, g => g[1].toUpperCase());
            return `${camelCaseProp}: '${value}'`;
          })
          .join(', ');
        return `style={{${styleObj}}}`;
      })
      .replace(/stroke-linecap/g, 'strokeLinecap')
      .replace(/stroke-linejoin/g, 'strokeLinejoin')
      .replace(/stroke-width/g, 'strokeWidth')
      .replace(/stroke-dasharray/g, 'strokeDasharray')
      .replace(/stroke-dashoffset/g, 'strokeDashoffset')
      .replace(/stroke-miterlimit/g, 'strokeMiterlimit')
      .replace(/fill-rule/g, 'fillRule')
      .replace(/fill-opacity/g, 'fillOpacity')
      .replace(/stroke-opacity/g, 'strokeOpacity')
      .replace(/clip-path/g, 'clipPath')
      .replace(/clip-rule/g, 'clipRule')
      .replace(/font-family/g, 'fontFamily')
      .replace(/font-size/g, 'fontSize')
      .replace(/font-weight/g, 'fontWeight')
      .replace(/text-anchor/g, 'textAnchor')
      .replace(/text-decoration/g, 'textDecoration');
  }
}

async function generateReactComponent(componentName, svgContent, fileName) {
  const optimizedSvg = await optimizeSvgContent(svgContent, fileName);

  return `import React from 'react';

export interface ${componentName}Props extends React.SVGProps<SVGSVGElement> {
  size?: number | string;
  className?: string;
}

export const ${componentName}: React.FC<${componentName}Props> = ({ 
  size = 24, 
  className = '',
  ...props 
}) => {
  const sizeProps = typeof size === 'number' ? { width: size, height: size } : { width: size, height: size };
  
  return (
    ${optimizedSvg.replace(
      '<svg',
      `<svg
      className={className}
      {...sizeProps}`,
    )}
  );
};
`;
}

function addExportToIndex(componentName) {
  const indexPath = path.join(TARGET_DIR, 'index.ts');
  const exportLine = `export * from './${componentName}';`;

  if (!fs.existsSync(indexPath)) {
    fs.writeFileSync(indexPath, exportLine + '\n');
    console.log(`Created index.ts with export for ${componentName}`);
    return;
  }

  const indexContent = fs.readFileSync(indexPath, 'utf8');
  const lines = indexContent.split('\n').filter(line => line.trim());

  if (lines.includes(exportLine)) {
    return;
  }

  lines.push(exportLine);
  lines.sort((a, b) => {
    const nameA = a.match(/from '\.\/(.+)'/)?.[1] || '';
    const nameB = b.match(/from '\.\/(.+)'/)?.[1] || '';
    return nameA.localeCompare(nameB);
  });

  fs.writeFileSync(indexPath, lines.join('\n') + '\n');
  console.log(`Updated index.ts: added export for ${componentName}`);
}

async function processIcon(svgPath) {
  const absolutePath = path.isAbsolute(svgPath) ? svgPath : path.resolve(process.cwd(), svgPath);

  if (!fs.existsSync(absolutePath)) {
    console.error(`File not found: ${absolutePath}`);
    return false;
  }

  if (!absolutePath.endsWith('.svg')) {
    console.error(`Not an SVG file: ${absolutePath}`);
    return false;
  }

  const fileName = path.basename(absolutePath);
  const baseName = path.basename(fileName, '.svg');
  const componentName = toPascalCase(baseName) + 'Icon';
  const outputPath = path.join(TARGET_DIR, `${componentName}.tsx`);

  const isUpdate = fs.existsSync(outputPath);

  try {
    const svgContent = fs.readFileSync(absolutePath, 'utf8');
    const reactComponent = await generateReactComponent(componentName, svgContent, fileName);

    ensureDirectoryExists(TARGET_DIR);
    fs.writeFileSync(outputPath, reactComponent);

    if (isUpdate) {
      console.log(`Updated: ${componentName}.tsx`);
    } else {
      console.log(`Created: ${componentName}.tsx`);
    }

    addExportToIndex(componentName);

    return true;
  } catch (error) {
    console.error(`Failed to process ${fileName}:`, error.message);
    return false;
  }
}

async function main() {
  const args = process.argv.slice(2);

  if (args.length === 0 || args.includes('--help') || args.includes('-h')) {
    showHelp();
    process.exit(args.length === 0 ? 1 : 0);
  }

  console.log('Starting icon processing...');

  let successCount = 0;
  let failCount = 0;

  for (const svgPath of args) {
    const success = await processIcon(svgPath);
    if (success) {
      successCount++;
    } else {
      failCount++;
    }
  }

  console.log(`\nProcessing complete: ${successCount} succeeded, ${failCount} failed`);

  if (successCount > 0) {
    console.log('Running prettier on generated files...');
    try {
      execSync('npx prettier --write src/icons', {
        cwd: path.join(__dirname, '..'),
        stdio: 'inherit',
      });
    } catch {
      console.warn('Prettier formatting failed, but files were generated successfully');
    }
  }

  if (failCount > 0) {
    process.exit(1);
  }
}

const scriptPath = fileURLToPath(import.meta.url);
const isMainModule = process.argv[1] && path.resolve(process.argv[1]) === scriptPath;

if (isMainModule) {
  main().catch(error => {
    console.error('Script failed:', error);
    process.exit(1);
  });
}

export { processIcon };
