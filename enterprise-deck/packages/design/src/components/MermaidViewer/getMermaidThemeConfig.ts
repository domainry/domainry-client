import type { MermaidConfig } from 'mermaid';

/**
 * Get CSS variable value from document with fallback
 */
function getCssVar(name: string, fallback: string): string {
  const value = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  return value || fallback;
}

/**
 * Parse a hex color string (#rgb / #rrggbb) to [r, g, b] (0-255).
 * Returns null if the format is not recognised.
 */
function parseHex(hex: string): [number, number, number] | null {
  const s = hex.trim().replace(/^#/, '');
  if (s.length === 3) {
    const r = parseInt(s[0] + s[0], 16);
    const g = parseInt(s[1] + s[1], 16);
    const b = parseInt(s[2] + s[2], 16);
    return [r, g, b];
  }
  if (s.length === 6) {
    return [parseInt(s.slice(0, 2), 16), parseInt(s.slice(2, 4), 16), parseInt(s.slice(4, 6), 16)];
  }
  return null;
}

/**
 * Relative luminance per WCAG 2 formula.
 */
function luminance(r: number, g: number, b: number): number {
  const toLinear = (c: number) => {
    const v = c / 255;
    return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * toLinear(r) + 0.7152 * toLinear(g) + 0.0722 * toLinear(b);
}

const LIGHT_PIE_COLORS = [
  '#5BCFA6',
  '#5BA8F5',
  '#9184F4',
  '#F2B15E',
  '#F07B88',
  '#56C4D8',
  '#8CCF5B',
  '#D77ED8',
  '#F49A63',
  '#7E91EF',
  '#D0A568',
  '#5CC0AF',
];

const DARK_PIE_COLORS = [
  '#21865F',
  '#2F73AA',
  '#5E4BB8',
  '#A85F1D',
  '#A93746',
  '#1C7686',
  '#4B7E25',
  '#853589',
  '#9E4C20',
  '#3E52A4',
  '#7B5925',
  '#237265',
];

/**
 * After mermaid renders an SVG, walk every text node inside a shape
 * (rect / circle / polygon / path used as node fill) and, when the
 * shape fill is a light colour while the text colour is also light
 * (e.g. white from the dark theme), override the text to a dark colour
 * so it remains readable.
 *
 * This is a post-render fixup that does NOT touch global theme variables,
 * so it only corrects nodes whose fill and text colour clash.
 */
export function fixMermaidNodeTextContrast(svgElement: SVGSVGElement): void {
  const DARK_TEXT = '#1f2937';
  const LIGHT_TEXT = '#f9fafb';
  const LUMINANCE_THRESHOLD = 0.4;

  const shapeSelectors = ['rect', 'circle', 'ellipse', 'polygon', 'path'];

  svgElement.querySelectorAll<SVGElement>('.node, .cluster').forEach(node => {
    const shape = shapeSelectors
      .map(sel => node.querySelector<SVGElement>(sel))
      .find(el => el !== null);
    if (!shape) return;

    const rawFill =
      shape.getAttribute('fill') ?? getComputedStyle(shape).fill ?? '';

    const fillRgb = parseHex(rawFill);
    if (!fillRgb) return;

    const fillLum = luminance(...fillRgb);

    const textEls = Array.from(node.querySelectorAll<SVGElement>('text, tspan'));
    textEls.forEach(textEl => {
      const rawColor =
        textEl.getAttribute('fill') ?? getComputedStyle(textEl).fill ?? '';
      const colorRgb = parseHex(rawColor);
      if (!colorRgb) return;

      const textLum = luminance(...colorRgb);
      const contrastOnFill =
        (Math.max(fillLum, textLum) + 0.05) / (Math.min(fillLum, textLum) + 0.05);

      if (contrastOnFill < 3) {
        const fixedColor = fillLum > LUMINANCE_THRESHOLD ? DARK_TEXT : LIGHT_TEXT;
        textEl.setAttribute('fill', fixedColor);
        textEl.style.fill = fixedColor;
      }
    });
  });
}

/**
 * Generate mermaid theme configuration based on current theme
 * @param isDark - Whether to use dark theme
 * @param customConfig - Custom mermaid configuration to merge
 * @returns Complete mermaid configuration object
 */
export function getMermaidThemeConfig(
  isDark: boolean,
  customConfig?: Partial<MermaidConfig>,
): MermaidConfig {
  // Get CSS variables with fallback values
  const bgColor = getCssVar('--color-reverse-8', isDark ? '#1e1e1e' : '#ffffff');
  const borderColor = getCssVar('--color-1', isDark ? '#e0e0e0' : '#333333');
  const lineColor = getCssVar('--color-3', isDark ? '#888888' : '#666666');
  const textColor = getCssVar('--color-1', isDark ? '#e0e0e0' : '#333333');
  const secondaryBg = getCssVar('--color-reverse-6', isDark ? '#2a2a2a' : '#f5f5f5');
  const diagramBackground = getCssVar(
    '--color-background-deck-module-background-v2',
    isDark ? '#242426' : '#f9f9fa',
  );
  const pieColors = isDark ? DARK_PIE_COLORS : LIGHT_PIE_COLORS;

  const defaultConfig: MermaidConfig = {
    startOnLoad: false,
    theme: 'base',
    themeVariables: {
      darkMode: isDark,
      primaryColor: bgColor,
      primaryTextColor: textColor,
      primaryBorderColor: borderColor,
      lineColor,
      secondaryColor: secondaryBg,
      tertiaryColor: bgColor,
      background: bgColor,
      mainBkg: bgColor,
      secondaryBkg: secondaryBg,
      tertiaryBkg: bgColor,
      textColor,
      border1: borderColor,
      border2: borderColor,
      nodeBorder: borderColor,
      clusterBkg: secondaryBg,
      clusterBorder: borderColor,
      defaultLinkColor: lineColor,
      titleColor: textColor,
      edgeLabelBackground: bgColor,
      nodeTextColor: textColor,
      // Sequence diagram
      actorBkg: bgColor,
      actorBorder: borderColor,
      actorTextColor: textColor,
      actorLineColor: lineColor,
      signalColor: textColor,
      signalTextColor: textColor,
      labelBoxBkgColor: bgColor,
      labelBoxBorderColor: borderColor,
      labelTextColor: textColor,
      loopTextColor: textColor,
      noteBkgColor: secondaryBg,
      noteTextColor: textColor,
      noteBorderColor: borderColor,
      activationBorderColor: borderColor,
      activationBkgColor: secondaryBg,
      sequenceNumberColor: textColor,
      // Pie chart
      pie1: pieColors[0],
      pie2: pieColors[1],
      pie3: pieColors[2],
      pie4: pieColors[3],
      pie5: pieColors[4],
      pie6: pieColors[5],
      pie7: pieColors[6],
      pie8: pieColors[7],
      pie9: pieColors[8],
      pie10: pieColors[9],
      pie11: pieColors[10],
      pie12: pieColors[11],
      pieTitleTextColor: textColor,
      pieSectionTextColor: isDark ? '#f9fafb' : '#1f2937',
      pieLegendTextColor: textColor,
      pieStrokeColor: diagramBackground,
      pieStrokeWidth: '1px',
      pieOuterStrokeColor: lineColor,
      pieOuterStrokeWidth: '1px',
      pieOpacity: '1',
      // Git graph
      commitLabelColor: textColor,
      commitLabelBackground: secondaryBg,
      commitLabelFontSize: '12px',
      tagLabelColor: textColor,
      tagLabelBackground: secondaryBg,
      tagLabelBorder: borderColor,
      tagLabelFontSize: '12px',
      gitBranchLabel0: textColor,
      gitBranchLabel1: textColor,
      gitBranchLabel2: textColor,
      gitBranchLabel3: textColor,
      gitBranchLabel4: textColor,
      gitBranchLabel5: textColor,
      gitBranchLabel6: textColor,
      gitBranchLabel7: textColor,
      git0: lineColor,
      git1: lineColor,
      git2: lineColor,
      git3: lineColor,
      git4: lineColor,
      git5: lineColor,
      git6: lineColor,
      git7: lineColor,
      gitInv0: bgColor,
      gitInv1: bgColor,
      gitInv2: bgColor,
      gitInv3: bgColor,
      gitInv4: bgColor,
      gitInv5: bgColor,
      gitInv6: bgColor,
      gitInv7: bgColor,
      // Mindmap / Timeline / Radar
      cScale0: lineColor,
      cScale1: lineColor,
      cScale2: lineColor,
      cScale3: lineColor,
      cScale4: lineColor,
      cScale5: lineColor,
      cScale6: lineColor,
      cScale7: lineColor,
      cScale8: lineColor,
      cScale9: lineColor,
      cScale10: lineColor,
      cScale11: lineColor,
      cScaleLabel0: textColor,
      cScaleLabel1: textColor,
      cScaleLabel2: textColor,
      cScaleLabel3: textColor,
      cScaleLabel4: textColor,
      cScaleLabel5: textColor,
      cScaleLabel6: textColor,
      cScaleLabel7: textColor,
      cScaleLabel8: textColor,
      cScaleLabel9: textColor,
      cScaleLabel10: textColor,
      cScaleLabel11: textColor,
    },
  };

  // Merge custom config with defaults
  return {
    ...defaultConfig,
    ...customConfig,
    themeVariables: {
      ...defaultConfig.themeVariables,
      ...customConfig?.themeVariables,
    },
  };
}
