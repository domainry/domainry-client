import type { MermaidConfig } from 'mermaid';
import React, {
  forwardRef,
  useCallback,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
} from 'react';
import type svgPanZoom from 'svg-pan-zoom';

import { WarnLineIcon } from '../../icons';
import { fixMermaidNodeTextContrast, getMermaidThemeConfig } from './getMermaidThemeConfig';
import './index.less';

// Lazily load mermaid + svg-pan-zoom only when a diagram is actually rendered.
// Both are heavy (mermaid ~700KB, svg-pan-zoom ~70KB) and not needed unless the
// user opens content containing a mermaid block.
type MermaidModule = typeof import('mermaid');
// `svg-pan-zoom` ships as a CJS `export =` callable; the dynamic-import
// namespace itself is the function, so we narrow to the call signature here.
type SvgPanZoomFn = typeof svgPanZoom;

let mermaidModulePromise: Promise<MermaidModule> | null = null;
let svgPanZoomModulePromise: Promise<SvgPanZoomFn> | null = null;

const loadMermaid = (): Promise<MermaidModule> => {
  if (!mermaidModulePromise) {
    mermaidModulePromise = import('mermaid');
  }
  return mermaidModulePromise;
};

const isSvgPanZoomFn = (value: unknown): value is SvgPanZoomFn => typeof value === 'function';

const hasDefault = (value: unknown): value is { default: unknown } =>
  !!value && typeof value === 'object' && 'default' in value;

const loadSvgPanZoom = (): Promise<SvgPanZoomFn> => {
  if (!svgPanZoomModulePromise) {
    // The namespace returned by `import('svg-pan-zoom')` may be the callable
    // itself (`export = svgPanZoom`) or wrap it in `.default` depending on the
    // bundler interop. Probe both shapes via type predicates.
    svgPanZoomModulePromise = import('svg-pan-zoom').then(mod => {
      const candidate: unknown = mod;
      if (isSvgPanZoomFn(candidate)) {
        return candidate;
      }
      if (hasDefault(candidate) && isSvgPanZoomFn(candidate.default)) {
        return candidate.default;
      }
      throw new Error('svg-pan-zoom module did not export a callable');
    });
  }
  return svgPanZoomModulePromise;
};

export interface MermaidViewerProps {
  /**
   * Mermaid diagram code
   */
  code: string;

  /**
   * Whether to use dark theme
   * @default false
   */
  isDark?: boolean;

  /**
   * Custom height for the diagram container
   * @default '100%'
   */
  height?: number | string;

  /**
   * Custom width for the diagram container
   * @default '100%'
   */
  width?: number | string;

  /**
   * Additional CSS class name
   */
  className?: string;

  /**
   * Additional inline styles
   */
  style?: React.CSSProperties;

  /**
   * Callback when diagram renders successfully
   */
  onSuccess?: (svg: string) => void;

  /**
   * Callback when diagram fails to render
   */
  onError?: (error: Error) => void;

  /**
   * Custom mermaid configuration
   * If not provided, will use theme-aware defaults
   */
  mermaidConfig?: Partial<MermaidConfig>;

  /**
   * Error message to display when rendering fails
   * If provided, will show error UI; if not provided, will only show empty container
   */
  errorMessage?: string;
}

export interface MermaidViewerRef {
  /**
   * Get the current SVG string
   */
  getSvg: () => string | null;

  /**
   * Get the container element
   */
  getContainer: () => HTMLDivElement | null;

  /**
   * Get the SVG element
   */
  getSvgElement: () => SVGSVGElement | null;

  /**
   * Zoom in
   */
  zoomIn: () => void;

  /**
   * Zoom out
   */
  zoomOut: () => void;

  /**
   * Reset zoom to fit
   */
  resetZoom: () => void;

  /**
   * Get current zoom level
   */
  getZoom: () => number;

  /**
   * Set zoom level
   * @param zoom - Zoom level (0.05 - 4)
   */
  setZoom: (zoom: number) => void;

  /**
   * Re-render the diagram
   */
  refresh: () => Promise<void>;
}

/**
 * MermaidViewer - A lightweight mermaid diagram renderer
 *
 * This component only handles rendering logic. UI controls (buttons, toolbar)
 * should be implemented by the consumer using the exposed ref methods.
 *
 * @example
 * ```tsx
 * const mermaidRef = useRef<MermaidViewerRef>(null);
 *
 * <MermaidViewer
 *   ref={mermaidRef}
 *   code="graph TD; A-->B;"
 *   onSuccess={(svg) => console.log('Rendered')}
 *   onError={(error) => console.error(error)}
 * />
 *
 * // Use exposed methods
 * <button onClick={() => mermaidRef.current?.zoomIn()}>Zoom In</button>
 * <button onClick={() => mermaidRef.current?.zoomOut()}>Zoom Out</button>
 * ```
 */
function sanitizeMermaidCode(code: string): string {
  return code.replace(/^(\s*subgraph\s+.*?)<br\s*\/?>/gim, '$1 ');
}

export const MermaidViewer = forwardRef<MermaidViewerRef, MermaidViewerProps>(
  (
    {
      code,
      isDark = false,
      height = '100%',
      width = '100%',
      className,
      style,
      onSuccess,
      onError,
      mermaidConfig,
      errorMessage,
    },
    ref,
  ) => {
    const containerRef = useRef<HTMLDivElement>(null);
    const panZoomRef = useRef<ReturnType<typeof svgPanZoom> | null>(null);
    const svgStringRef = useRef<string>('');
    const renderGenerationRef = useRef(0);
    const previousRenderRef = useRef<{
      code: string;
      isDark: boolean;
      mermaidConfig: Partial<MermaidConfig> | undefined;
    } | null>(null);
    const onSuccessRef = useRef(onSuccess);
    const onErrorRef = useRef(onError);
    const [hasError, setHasError] = useState(false);

    onSuccessRef.current = onSuccess;
    onErrorRef.current = onError;

    /**
     * Safely destroy panZoom instance, catching SVGMatrix errors
     */
    const safeDestroyPanZoom = useCallback(() => {
      if (panZoomRef.current) {
        try {
          panZoomRef.current.destroy();
        } catch {
          // Ignore SVGMatrix inverse errors during destroy
        }
        panZoomRef.current = null;
      }
    }, []);

    /**
     * Initialize mermaid diagram
     */
    const initMermaid = useCallback(
      async (diagramCode: string, generation: number) => {
        const container = containerRef.current;
        if (!container || !diagramCode) return;

        const sanitizedCode = sanitizeMermaidCode(diagramCode);

        // Get theme configuration
        const themeConfig = getMermaidThemeConfig(isDark, mermaidConfig);

        const [{ default: mermaid }, svgPanZoomFn] = await Promise.all([
          loadMermaid(),
          loadSvgPanZoom(),
        ]);

        if (renderGenerationRef.current !== generation || containerRef.current !== container) {
          return;
        }

        // Initialize mermaid with theme config
        mermaid.initialize(themeConfig);

        // Clean up previous panZoom instance
        safeDestroyPanZoom();

        // Clear container
        container.innerHTML = '';

        const id = `mermaid-${Math.random().toString(36).substr(2, 9)}`;

        try {
          const { svg } = await mermaid.render(id, sanitizedCode);

          if (
            renderGenerationRef.current !== generation ||
            containerRef.current !== container
          ) {
            return;
          }

          container.innerHTML = svg;
          svgStringRef.current = svg;

          const svgElement = container.querySelector('svg');
          if (svgElement) {
            // Reset SVG styles
            svgElement.setAttribute('style', '');
            svgElement.style.width = '100%';
            svgElement.style.height = '100%';

            // Fix text contrast on nodes with light fill + light text
            fixMermaidNodeTextContrast(svgElement);

            // Initialize pan-zoom
            panZoomRef.current = svgPanZoomFn(svgElement, {
              zoomEnabled: true,
              controlIconsEnabled: false,
              dblClickZoomEnabled: false,
              fit: true,
              contain: true,
              center: true,
              minZoom: 0.05,
              maxZoom: 4,
            });
          }

          setHasError(false);
          onSuccessRef.current?.(svg);
        } catch (error) {
          const body = document.querySelector('body');
          const svgErrElement = body?.querySelector(`#d${id}`);
          if (svgErrElement) {
            body?.removeChild(svgErrElement);
          }

          if (
            renderGenerationRef.current !== generation ||
            containerRef.current !== container
          ) {
            return;
          }

          setHasError(true);
          onErrorRef.current?.(error as Error);
        }
      },
      [isDark, mermaidConfig, safeDestroyPanZoom],
    );

    /**
     * Update mermaid diagram (preserves pan-zoom state)
     */
    const updateMermaid = useCallback(
      async (diagramCode: string, generation: number) => {
        const container = containerRef.current;
        if (!container || !diagramCode) return;

        const sanitizedCode = sanitizeMermaidCode(diagramCode);
        const svgElement = container.querySelector('svg');
        const viewportElement = svgElement?.querySelector('.svg-pan-zoom_viewport');

        if (!svgElement || !viewportElement) {
          await initMermaid(diagramCode, generation);
          return;
        }

        const { default: mermaid } = await loadMermaid();

        if (renderGenerationRef.current !== generation || containerRef.current !== container) {
          return;
        }

        const id = `mermaid-${Math.random().toString(36).substr(2, 9)}`;

        try {
          const { svg } = await mermaid.render(id, sanitizedCode);

          if (
            renderGenerationRef.current !== generation ||
            containerRef.current !== container ||
            !svgElement.isConnected
          ) {
            return;
          }

          svgStringRef.current = svg;

          const tempDiv = document.createElement('div');
          tempDiv.innerHTML = svg;

          if (viewportElement) {
            // Remove old children except styles
            Array.from(viewportElement.children).forEach((child: Element) => {
              if (child.tagName.toLowerCase() !== 'style') {
                child.remove();
              }
            });

            // Append new children except styles
            Array.from(tempDiv.querySelector('svg')?.children || []).forEach((child: Element) => {
              if (child.tagName.toLowerCase() !== 'style') {
                viewportElement.appendChild(child.cloneNode(true));
              }
            });
          }

          setHasError(false);
          fixMermaidNodeTextContrast(svgElement);
          onSuccessRef.current?.(svg);
        } catch (error) {
          const body = document.querySelector('body');
          const svgErrElement = body?.querySelector(`#d${id}`);
          if (svgErrElement) {
            body?.removeChild(svgErrElement);
          }

          if (
            renderGenerationRef.current !== generation ||
            containerRef.current !== container
          ) {
            return;
          }

          setHasError(true);
          onErrorRef.current?.(error as Error);
        }
      },
      [initMermaid],
    );

    /**
     * Get zoom step based on current zoom level
     */
    const getZoomStep = (zoom: number): number => {
      const zoomPercent = zoom * 100;
      if (zoomPercent < 20) return 0.05;
      if (zoomPercent < 50) return 0.1;
      return 0.25;
    };

    /**
     * Expose methods via ref
     */
    useImperativeHandle(
      ref,
      () => ({
        getSvg: () => svgStringRef.current || null,
        getContainer: () => containerRef.current,
        getSvgElement: () => containerRef.current?.querySelector('svg') || null,
        zoomIn: () => {
          if (!panZoomRef.current) return;
          try {
            const currentZoom = panZoomRef.current.getZoom();
            const step = getZoomStep(currentZoom);
            const newZoom = Math.min(currentZoom + step, 4);
            panZoomRef.current.zoom(newZoom);
          } catch {
            // Ignore SVGMatrix errors when SVG is hidden or detached
          }
        },
        zoomOut: () => {
          if (!panZoomRef.current) return;
          try {
            const currentZoom = panZoomRef.current.getZoom();
            const step = getZoomStep(currentZoom);
            const newZoom = Math.max(currentZoom - step, 0.05);
            panZoomRef.current.zoom(newZoom);
          } catch {
            // Ignore SVGMatrix errors when SVG is hidden or detached
          }
        },
        resetZoom: () => {
          if (!panZoomRef.current) return;
          try {
            panZoomRef.current.fit();
            panZoomRef.current.center();
          } catch {
            // Ignore SVGMatrix errors when SVG is hidden or detached
          }
        },
        getZoom: () => {
          return panZoomRef.current?.getZoom() || 1;
        },
        setZoom: (zoom: number) => {
          if (!panZoomRef.current) return;
          try {
            const clampedZoom = Math.min(Math.max(zoom, 0.05), 4);
            panZoomRef.current.zoom(clampedZoom);
          } catch {
            // Ignore SVGMatrix errors when SVG is hidden or detached
          }
        },
        refresh: async () => {
          const generation = ++renderGenerationRef.current;
          previousRenderRef.current = { code, isDark, mermaidConfig };
          await initMermaid(code, generation);
        },
      }),
      [code, initMermaid, isDark, mermaidConfig],
    );

    // Render exactly once for each code/theme/config change. Code-only updates
    // preserve pan/zoom state; theme/config changes rebuild the diagram.
    useEffect(() => {
      if (!code) return;

      const previousRender = previousRenderRef.current;
      const canUpdateInPlace =
        panZoomRef.current !== null &&
        previousRender !== null &&
        previousRender.isDark === isDark &&
        previousRender.mermaidConfig === mermaidConfig;
      const generation = ++renderGenerationRef.current;
      previousRenderRef.current = { code, isDark, mermaidConfig };

      if (canUpdateInPlace) {
        void updateMermaid(code, generation);
      } else {
        void initMermaid(code, generation);
      }

      return () => {
        if (renderGenerationRef.current === generation) {
          renderGenerationRef.current += 1;
        }
      };
    }, [code, initMermaid, isDark, mermaidConfig, updateMermaid]);

    // Cleanup
    useEffect(() => {
      return () => {
        renderGenerationRef.current += 1;
        safeDestroyPanZoom();
      };
    }, [safeDestroyPanZoom]);

    return (
      <div
        className={`mermaid-viewer-wrapper ${className || ''}`}
        style={{ height, width, ...style }}
      >
        {hasError && errorMessage && (
          <div className='mermaid-viewer-error-banner'>
            <WarnLineIcon size={16} className='mermaid-viewer-error-icon' />
            <span className='mermaid-viewer-error-text'>{errorMessage}</span>
          </div>
        )}
        <div
          ref={containerRef}
          className='mermaid-viewer-container'
          style={{ display: hasError && errorMessage ? 'none' : 'block' }}
          data-testid='mermaid-viewer'
        />
        {hasError && errorMessage && (
          <div className='mermaid-viewer-code-fallback'>
            <pre className='mermaid-viewer-code-content'>{code}</pre>
          </div>
        )}
      </div>
    );
  },
);

MermaidViewer.displayName = 'MermaidViewer';
