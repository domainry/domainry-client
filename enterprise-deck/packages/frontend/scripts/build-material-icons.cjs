#!/usr/bin/env node

const { generateManifest } = require('material-icon-theme');
const { optimize } = require('svgo');
const fs = require('fs/promises');
const path = require('path');

/* ───── 路径常量 ─────────────────────────────────────────── */
const ROOT = path.resolve(__dirname, '..');
const SRC_MANIFEST = path.join(ROOT, 'src/generated/file-icons.manifest.json');
const VERDENT_ICONS_SRC_DIR = path.join(ROOT, 'src/assets/verdent-file-icons');
const MATERIAL_ICONS_SRC_DIR = path.join(
  path.dirname(require.resolve('material-icon-theme/package.json')),
  'icons',
);
const DEST_ICONS_DIR = path.join(ROOT, 'public/file-icons');

/* ───── 帮助函数 ─────────────────────────────────────────── */
async function ensureDir(dir) {
  await fs.mkdir(dir, { recursive: true });
}

async function getVerdentIcons() {
  try {
    const entries = await fs.readdir(VERDENT_ICONS_SRC_DIR, { withFileTypes: true });
    return new Set(
      entries
        .filter(e => e.isFile() && e.name.endsWith('.svg'))
        .map(e => e.name.replace('.svg', '')),
    );
  } catch (error) {
    console.warn('⚠ Verdent icons directory not found, creating it...');
    await ensureDir(VERDENT_ICONS_SRC_DIR);
    return new Set();
  }
}

async function copyMaterialIcon(iconName) {
  const srcPath = path.join(MATERIAL_ICONS_SRC_DIR, `${iconName}.svg`);
  const destPath = path.join(DEST_ICONS_DIR, `${iconName}.svg`);

  try {
    const svg = await fs.readFile(srcPath, 'utf8');

    // 优化 SVG
    const { data: optimised } = optimize(svg, {
      multipass: true,
      plugins: ['preset-default'],
    });

    await fs.writeFile(destPath, optimised, 'utf8');
    return true;
  } catch (error) {
    console.warn(`⚠ Could not copy material icon: ${iconName} - ${error.message}`);
    return false;
  }
}

async function copyVerdentIcon(iconName) {
  const srcPath = path.join(VERDENT_ICONS_SRC_DIR, `${iconName}.svg`);
  const destPath = path.join(DEST_ICONS_DIR, `${iconName}.svg`);

  try {
    const svg = await fs.readFile(srcPath, 'utf8');

    // 优化 SVG
    const { data: optimised } = optimize(svg, {
      multipass: true,
      plugins: ['preset-default'],
    });

    await fs.writeFile(destPath, optimised, 'utf8');
    return true;
  } catch (error) {
    console.warn(`⚠ Could not copy verdent icon: ${iconName} - ${error.message}`);
    return false;
  }
}

function shouldExcludeIcon(iconName, iconPath) {
  // 排除 folder open 类型的图标
  if (iconName.includes('folder') && iconName.includes('open')) {
    return true;
  }

  // 可以在这里添加其他排除规则
  return false;
}

function updateIconPaths(manifest) {
  // 更新所有 iconDefinitions 的路径
  if (manifest.iconDefinitions) {
    Object.keys(manifest.iconDefinitions).forEach(key => {
      const iconDef = manifest.iconDefinitions[key];
      if (iconDef.iconPath) {
        // 从路径中提取文件名
        const fileName = path.basename(iconDef.iconPath);
        // 更新为 file-icons 路径
        iconDef.iconPath = `./file-icons/${fileName}`;
      }
    });
  }

  // 更新 light 主题的 iconDefinitions（如果存在）
  if (manifest.light && manifest.light.iconDefinitions) {
    Object.keys(manifest.light.iconDefinitions).forEach(key => {
      const iconDef = manifest.light.iconDefinitions[key];
      if (iconDef.iconPath) {
        const fileName = path.basename(iconDef.iconPath);
        iconDef.iconPath = `./file-icons/${fileName}`;
      }
    });
  }
}

/* ───── 主流程 ───────────────────────────────────────────── */
async function build() {
  console.log('🚀 Starting icon build process...');

  // 1. 获取 verdent 现有图标
  const verdentIcons = await getVerdentIcons();
  console.log(`✔ Found ${verdentIcons.size} existing verdent icons`);

  // 2. 生成 material manifest
  const manifest = generateManifest();

  // 3. 手动添加缺失的重要文件扩展映射
  const missingExtensions = {
    js: 'javascript',
    ts: 'typescript',
    cjs: 'javascript',
    cts: 'typescript',
    mts: 'typescript',
    yml: 'yaml',
  };

  // 确保 fileExtensions 存在
  if (!manifest.fileExtensions) {
    manifest.fileExtensions = {};
  }

  // 添加缺失的扩展，但不覆盖已存在的映射
  Object.entries(missingExtensions).forEach(([ext, icon]) => {
    if (!manifest.fileExtensions[ext]) {
      manifest.fileExtensions[ext] = icon;
    }
  });

  // 4. 收集所有需要的图标
  const neededIcons = new Set();

  // 从 iconDefinitions 收集
  if (manifest.iconDefinitions) {
    Object.keys(manifest.iconDefinitions).forEach(key => {
      const iconDef = manifest.iconDefinitions[key];
      if (iconDef.iconPath && !shouldExcludeIcon(key, iconDef.iconPath)) {
        const iconName = path.basename(iconDef.iconPath, '.svg');
        neededIcons.add(iconName);
      }
    });
  }

  // 从 light 主题收集
  if (manifest.light && manifest.light.iconDefinitions) {
    Object.keys(manifest.light.iconDefinitions).forEach(key => {
      const iconDef = manifest.light.iconDefinitions[key];
      if (iconDef.iconPath && !shouldExcludeIcon(key, iconDef.iconPath)) {
        const iconName = path.basename(iconDef.iconPath, '.svg');
        neededIcons.add(iconName);
      }
    });
  }

  console.log(`📊 Total icons needed: ${neededIcons.size}`);

  // 5. 确保目标目录存在
  await ensureDir(DEST_ICONS_DIR);

  // 6. 复制所有需要的图标（verdent 优先，然后 material）
  let verdentCopiedCount = 0;
  let materialCopiedCount = 0;
  let failedCount = 0;

  const copyTasks = Array.from(neededIcons).map(async iconName => {
    if (verdentIcons.has(iconName)) {
      // 优先使用 verdent 图标
      const success = await copyVerdentIcon(iconName);
      if (success) {
        verdentCopiedCount++;
      } else {
        failedCount++;
      }
    } else {
      // 从 material 复制
      const success = await copyMaterialIcon(iconName);
      if (success) {
        materialCopiedCount++;
      } else {
        failedCount++;
      }
    }
  });

  await Promise.all(copyTasks);

  console.log(
    `✔ Icons processed: ${verdentCopiedCount} from verdent, ${materialCopiedCount} from material${failedCount > 0 ? `, ${failedCount} failed` : ''}`,
  );

  // 7. 更新所有 iconPath 指向 file-icons
  updateIconPaths(manifest);

  // 8. 写入 manifest
  await ensureDir(path.dirname(SRC_MANIFEST));
  await fs.writeFile(SRC_MANIFEST, JSON.stringify(manifest, null, 2));
  console.log('✔ Manifest generated and updated →', path.relative(ROOT, SRC_MANIFEST));

  console.log('🎉 Icon build completed successfully!');
}

/* ───── CLI 执行 ────────────────────────────────────────── */
build().catch(err => {
  console.error('❌ Build failed:', err);
  process.exit(1);
});
