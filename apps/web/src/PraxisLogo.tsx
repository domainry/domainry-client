import { praxisBranding } from './branding.js';

export function PraxisLogo({ className }: { className?: string }) {
  return <img src={praxisBranding.logoUrl} alt="" width="48" height="48" className={className} />;
}

export { PraxisLogo as ZCodeAboutLogo, PraxisLogo as ZCodeAppLogo };

export function ZCodeWordmarkLogo({ className }: { className?: string }) {
  return <span className={className}>{praxisBranding.applicationName}</span>;
}
