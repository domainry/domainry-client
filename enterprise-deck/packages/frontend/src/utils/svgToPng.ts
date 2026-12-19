import { ipcService } from '@/services/IPCService';

export interface SvgToPngOptions {
  svgString: string;
  filePath: string;
  theme?: 'light' | 'dark';
  scale?: number;
}

export interface SvgToBase64Options {
  svgString: string;
  theme?: 'light' | 'dark';
  scale?: number;
}

function parseSvgDimensions(svgString: string): { width: number; height: number } {
  const parser = new DOMParser();
  const svgDoc = parser.parseFromString(svgString, 'image/svg+xml');
  const svgElement = svgDoc.documentElement;

  let width = parseFloat(svgElement.getAttribute('width') || '0');
  let height = parseFloat(svgElement.getAttribute('height') || '0');

  if (!width || !height) {
    const viewBox = svgElement.getAttribute('viewBox');
    if (viewBox) {
      const parts = viewBox.split(/\s+|,/);
      if (parts.length === 4) {
        width = parseFloat(parts[2]);
        height = parseFloat(parts[3]);
      }
    }
  }

  if (!width || !height) {
    width = 800;
    height = 600;
  }

  return { width, height };
}

function sanitizeSvgForXml(svg: string): string {
  return svg.replace(/<br\s*(?!\/)\s*>/gi, '<br/>');
}

export function convertSvgToBase64(options: SvgToBase64Options): Promise<string> {
  const { svgString, theme = 'light', scale = 2 } = options;

  const sanitizedSvg = sanitizeSvgForXml(svgString);
  const { width, height } = parseSvgDimensions(sanitizedSvg);

  const base64Svg = btoa(unescape(encodeURIComponent(sanitizedSvg)));
  const dataUrl = `data:image/svg+xml;base64,${base64Svg}`;

  return new Promise((resolve, reject) => {
    const img = new Image();
    const canvas = document.createElement('canvas');

    const cleanup = () => {
      img.onload = null;
      img.onerror = null;
      img.src = '';
      canvas.width = 0;
      canvas.height = 0;
    };

    img.onload = () => {
      canvas.width = width * scale;
      canvas.height = height * scale;

      const ctx = canvas.getContext('2d');
      if (!ctx) {
        cleanup();
        reject(new Error('Failed to get canvas context'));
        return;
      }

      ctx.fillStyle = theme === 'dark' ? '#000000' : '#ffffff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      ctx.scale(scale, scale);
      ctx.drawImage(img, 0, 0, width, height);

      const pngDataUrl = canvas.toDataURL('image/png');
      const base64Data = pngDataUrl.replace(/^data:image\/png;base64,/, '');
      cleanup();
      resolve(base64Data);
    };

    img.onerror = event => {
      const svgLength = sanitizedSvg.length;
      const dataUrlLength = dataUrl.length;
      console.error('SVG load failed:', {
        event,
        svgLength,
        dataUrlLength,
        svgSnippet: sanitizedSvg.slice(0, 500),
      });
      cleanup();
      reject(
        new Error(
          `Failed to load SVG for PNG conversion (svgLength=${svgLength}, dataUrlLength=${dataUrlLength})`,
        ),
      );
    };

    img.src = dataUrl;
  });
}

export async function saveSvgAsPng(options: SvgToPngOptions): Promise<void> {
  const { svgString, filePath, theme = 'light', scale = 2 } = options;

  const base64Data = await convertSvgToBase64({ svgString, theme, scale });

  await ipcService.file.saveBase64ToFile(filePath, base64Data);
}
