/**
 * Device viewport presets for the browser preview panel.
 * Desktop fills the container; Mobile renders a fixed-size centered frame.
 */

export type DeviceViewport = 'desktop' | 'mobile';

export interface DeviceViewportSpec {
  id: DeviceViewport;
  /** English label; wrap with `t\`...\`` at the call site for i18n. */
  label: string;
  /** null = stretch to container. */
  width: number | null;
  height: number | null;
}

export const DEVICE_VIEWPORTS: Record<DeviceViewport, DeviceViewportSpec> = {
  desktop: { id: 'desktop', label: 'Desktop', width: null, height: null },
  mobile: { id: 'mobile', label: 'Mobile', width: 375, height: 812 },
};

export const DEFAULT_VIEWPORT: DeviceViewport = 'desktop';

export function isDeviceViewport(value: unknown): value is DeviceViewport {
  return value === 'desktop' || value === 'mobile';
}
