interface IntegrationNetworkConnection {
  effectiveType?: string;
  saveData?: boolean;
}

export interface IntegrationNetworkNavigator {
  onLine: boolean;
  connection?: IntegrationNetworkConnection;
}

export function isWeakIntegrationNetwork(
  navigatorLike: IntegrationNetworkNavigator = navigator as IntegrationNetworkNavigator,
): boolean {
  if (!navigatorLike.onLine) return true;
  if (navigatorLike.connection?.saveData === true) return true;
  return ['slow-2g', '2g'].includes(
    navigatorLike.connection?.effectiveType?.toLowerCase() ?? '',
  );
}
