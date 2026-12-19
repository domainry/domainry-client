import type { Manifest } from 'material-icon-theme';
import React from 'react';

import manifestJson from '../generated/file-icons.manifest.json';

/**
 * build 脚本生成的完整 manifest
 * - verdent 图标优先，material 图标补充
 * - 所有图标都在 public/file-icons/ 目录
 * - 已排除 folder open 类型图标
 */
const manifest = manifestJson as Manifest;

/** 兜底 icon 名（若主题自身未提供） */
const FALLBACK_FILE = 'file';
const FALLBACK_FOLDER = 'folder';

/* ---------------- 辅助：把文件路径映射到 iconName ---------------- */
function resolveIconName(path: string, isDirectory: boolean): string {
  // 防御性检查：path 可能为 null/undefined
  if (!path) {
    return isDirectory ? (manifest.folder ?? FALLBACK_FOLDER) : (manifest.file ?? FALLBACK_FILE);
  }
  // 移除路径末尾的分隔符（统一处理）
  const cleanPath = path.replace(/[\\/]+$/, '');
  const seg = cleanPath.split(/[\\/]/).pop() || cleanPath;

  if (isDirectory) {
    // 文件夹图标逻辑
    const folderIcon = manifest.folderNames?.[seg] ?? manifest.rootFolderNames?.[seg];
    if (folderIcon) return folderIcon;
    return manifest.folder ?? FALLBACK_FOLDER;
  }

  // 文件图标逻辑：先检查完整文件名
  if (manifest.fileNames?.[seg]) return manifest.fileNames[seg];

  // 处理文件扩展名
  const dotIx = seg.lastIndexOf('.');
  if (dotIx > 0) {
    const ext = seg.slice(dotIx + 1).toLowerCase();
    const fileIcon = manifest.fileExtensions?.[ext] ?? manifest.languageIds?.[ext];
    if (fileIcon) return fileIcon;
  }

  // 返回默认文件图标
  return manifest.file ?? FALLBACK_FILE;
}

/* ---------------- 辅助：iconName → 运行期 URL ---------------- */
function resolveIconUrl(iconName: string): string {
  // 从 manifest 获取图标路径，新格式为 "./file-icons/xxx.svg"
  const iconPath = manifest.iconDefinitions?.[iconName]?.iconPath;

  if (iconPath) {
    // manifest 中的路径是相对于 manifest 位置的，但在运行时我们需要相对于 public 目录的路径
    // "./file-icons/xxx.svg" → "./file-icons/xxx.svg" (直接使用)
    return iconPath;
  }

  // 兜底：如果 iconDefinitions 中没有该图标，使用默认路径
  return `./file-icons/${iconName}.svg`;
}

/* --------------------------------------------------------------------------
 * React 组件
 * ------------------------------------------------------------------------ */
export interface FileIconProps {
  /** 文件或文件夹路径（绝对 / 相对 / 仅文件名皆可） */
  path: string;
  /** 是否为文件夹（必需） */
  isDirectory: boolean;
  /** 尺寸：数字 = px，字符串 = 任意 CSS 单位；默认 16 */
  size?: number | string;
  /** 是否显示文件夹图标；默认 true */
  showFolder?: boolean;
  /** Use the icon shape as a mask so it inherits the surrounding text color. */
  useCurrentColor?: boolean;
  className?: string;
}

export const FileIcon: React.FC<FileIconProps> = ({
  path,
  isDirectory,
  size = 16,
  showFolder = true,
  useCurrentColor = false,
  className,
}) => {
  // 根据 showFolder 参数决定是否显示文件夹图标
  if (isDirectory && !showFolder) return null;

  const iconName = resolveIconName(path, isDirectory);
  const src = resolveIconUrl(iconName);

  if (useCurrentColor) {
    return (
      <span
        aria-hidden
        className={className}
        style={{
          display: 'inline-block',
          width: size,
          height: size,
          backgroundColor: 'currentColor',
          WebkitMaskImage: `url("${src}")`,
          maskImage: `url("${src}")`,
          WebkitMaskPosition: 'center',
          maskPosition: 'center',
          WebkitMaskRepeat: 'no-repeat',
          maskRepeat: 'no-repeat',
          WebkitMaskSize: 'contain',
          maskSize: 'contain',
        }}
      />
    );
  }

  return (
    <img
      src={src}
      width={size}
      height={size}
      draggable={false}
      alt={iconName}
      className={className}
    />
  );
};
