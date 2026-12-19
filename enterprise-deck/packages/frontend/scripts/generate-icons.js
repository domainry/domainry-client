#!/usr/bin/env node
import fs from 'fs';
import path from 'path';
import { optimize } from 'svgo';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// 配置路径
const SOURCE_DIR = path.join(__dirname, '../src/assets/react-icons');
const TARGET_DIR = path.join(__dirname, '../src/generated/icons');

// 颜色保留黑名单 - 这些图标将保留原始颜色
// 注意：带有 -color 后缀的文件会自动保留颜色，无需添加到此列表
const COLOR_PRESERVE_BLACKLIST = [
  'openai', // OpenAI 图标虽然没有 -color 后缀，但需要保留颜色
  // 在这里添加更多需要保留颜色的图标名称（不包含.svg后缀）
];

// SVGO 配置生成函数
function getSvgoConfig(fileName) {
  // 检查文件名是否在黑名单中
  const baseName = fileName.replace('.svg', '');

  // 自动检测带有 -color 后缀的文件名
  const hasColorSuffix = baseName.toLowerCase().includes('-color');

  // 检查是否在手动黑名单中
  const inBlacklist = COLOR_PRESERVE_BLACKLIST.some(blacklisted =>
    baseName.toLowerCase().includes(blacklisted.toLowerCase()),
  );

  // 如果文件名包含 -color 或在黑名单中，则保留颜色
  const preserveColors = hasColorSuffix || inBlacklist;
  // 为 cleanupIds 生成稳定前缀，避免跨图标冲突
  const idPrefix = `${baseName.replace(/[^a-zA-Z0-9]+/g, '-')}-`;

  return {
    plugins: [
      // 启用内置优化插件，禁用默认的 cleanupIds 以避免覆盖前缀
      {
        name: 'preset-default',
        params: {
          overrides: {
            cleanupIds: false,
          },
        },
      },
      // 移除 width 和 height 属性，但保留 viewBox
      {
        name: 'removeDimensions',
        active: true,
      },
      // 根据黑名单决定是否转换颜色
      {
        name: 'convertColors',
        params: preserveColors
          ? {
              // 保留原始颜色
              currentColor: false,
            }
          : {
              // 转换为 currentColor
              currentColor: true,
            },
      },
      // 移除不必要的属性
      {
        name: 'removeUnknownsAndDefaults',
        params: {
          keepDataAttrs: false,
          keepAriaAttrs: true,
          keepRoleAttr: true,
        },
      },
      // 为每个文件的所有 ID 添加唯一前缀，避免跨图标冲突
      {
        name: 'prefixIds',
        params: {
          prefix: idPrefix,
          delim: '',
          prefixIds: true,
          prefixClassNames: false,
        },
      },
      // 移除注释
      {
        name: 'removeComments',
        active: true,
      },
      // 移除 metadata
      {
        name: 'removeMetadata',
        active: true,
      },
      // 合并路径
      {
        name: 'mergePaths',
        active: true,
      },
    ],
    js2svg: {
      // 确保属性名称符合 React/JSX 要求
      pretty: false,
      indent: 0,
    },
  };
}

// 确保目标目录存在
function ensureDirectoryExists(dirPath) {
  if (!fs.existsSync(dirPath)) {
    fs.mkdirSync(dirPath, { recursive: true });
    console.log(`Created directory: ${dirPath}`);
  }
}

function removeStaleGeneratedComponents(svgFiles) {
  const expectedFiles = new Set(
    svgFiles.map(file => `${toPascalCase(path.basename(file, '.svg'))}Icon.tsx`),
  );

  for (const file of fs.readdirSync(TARGET_DIR)) {
    if (!file.endsWith('.tsx') || expectedFiles.has(file)) continue;
    fs.unlinkSync(path.join(TARGET_DIR, file));
    console.log(`🧹 Removed stale generated component: ${file}`);
  }
}

// 将 kebab-case 转换为 PascalCase
function toPascalCase(str) {
  return str
    .split('-')
    .map(word => word.charAt(0).toUpperCase() + word.slice(1))
    .join('');
}

// 使用 SVGO 优化 SVG 内容
async function optimizeSvgContent(svgContent, fileName) {
  try {
    // 根据文件名获取相应的 SVGO 配置
    const svgoConfig = getSvgoConfig(fileName);

    // 使用 SVGO 优化
    const result = optimize(svgContent, {
      ...svgoConfig,
      path: fileName, // 提供文件名用于更好的优化
    });

    let optimizedSvg = result.data;

    // 确保 SVG 支持 props 传递和 React 属性格式
    optimizedSvg = optimizedSvg
      // 添加 props 展开到 svg 标签
      .replace(/<svg([^>]*)>/, '<svg$1 {...props}>')
      // 处理 style 属性：将 CSS 字符串转换为 React 对象格式
      .replace(/style="([^"]*)"/g, (_, styleStr) => {
        // 将 CSS 属性字符串转换为对象格式
        const styleObj = styleStr
          .split(';')
          .filter(rule => rule.trim())
          .map(rule => {
            const [prop, value] = rule.split(':').map(s => s.trim());
            // 转换 CSS 属性名为 camelCase
            const camelCaseProp = prop.replace(/-([a-z])/g, g => g[1].toUpperCase());
            return `${camelCaseProp}: '${value}'`;
          })
          .join(', ');
        return `style={{${styleObj}}}`;
      })
      // 转换 SVG 属性为 React camelCase 格式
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
    console.warn(`⚠️  SVGO optimization failed for ${fileName}:`, error.message);
    console.warn('Falling back to basic cleanup...');

    // 回退到基础清理
    return (
      svgContent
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
        // 处理 style 属性：将 CSS 字符串转换为 React 对象格式（回退逻辑）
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
        // 回退情况下也要转换属性名称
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
    );
  }
}

// 生成 React 组件代码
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

// 主要转换函数
async function convertSvgToReact() {
  console.log('🚀 Starting SVG to React conversion with SVGO optimization...');

  // 确保目标目录存在
  ensureDirectoryExists(TARGET_DIR);

  // 检查源目录是否存在
  if (!fs.existsSync(SOURCE_DIR)) {
    console.error(`❌ Source directory not found: ${SOURCE_DIR}`);
    process.exit(1);
  }

  // 读取所有 SVG 文件
  const svgFiles = fs
    .readdirSync(SOURCE_DIR)
    .filter(file => file.endsWith('.svg'))
    .sort();

  if (svgFiles.length === 0) {
    console.log('⚠️  No SVG files found in source directory');
    return;
  }

  console.log(`📁 Found ${svgFiles.length} SVG files`);
  removeStaleGeneratedComponents(svgFiles);

  const componentNames = [];

  // 转换每个 SVG 文件 (使用 async/await)
  for (const file of svgFiles) {
    try {
      const filePath = path.join(SOURCE_DIR, file);
      const svgContent = fs.readFileSync(filePath, 'utf8');

      // 生成组件名称
      const baseName = path.basename(file, '.svg');
      const componentName = toPascalCase(baseName) + 'Icon';
      componentNames.push({ componentName, fileName: baseName });

      // 生成 React 组件代码 (异步)
      const reactComponent = await generateReactComponent(componentName, svgContent, file);

      // 写入文件
      const outputPath = path.join(TARGET_DIR, `${componentName}.tsx`);
      fs.writeFileSync(outputPath, reactComponent);

      console.log(`✅ Generated: ${componentName}.tsx`);
    } catch (error) {
      console.error(`❌ Failed to process ${file}:`, error.message);
    }
  }

  // 生成 index.ts 文件
  generateIndexFile(componentNames);

  console.log(`🎉 Successfully converted ${svgFiles.length} SVG files to React components!`);
  console.log(`📂 Output directory: ${TARGET_DIR}`);
}

// 生成 index.ts 文件用于统一导出
function generateIndexFile(componentNames) {
  const exports = componentNames
    .map(({ componentName }) => `export * from './${componentName}';`)
    .join('\n');

  const indexContent = `// Auto-generated file - do not edit manually
// Generated by scripts/generate-icons.js

${exports}
`;

  const indexPath = path.join(TARGET_DIR, 'index.ts');
  fs.writeFileSync(indexPath, indexContent);
  console.log('✅ Generated: index.ts');
}

// 运行脚本
// Windows 兼容：使用 fileURLToPath 比较路径
const scriptPath = fileURLToPath(import.meta.url);
const isMainModule = process.argv[1] && path.resolve(process.argv[1]) === scriptPath;

if (isMainModule) {
  convertSvgToReact().catch(error => {
    console.error('❌ Script failed:', error);
    process.exit(1);
  });
}

export { convertSvgToReact };
