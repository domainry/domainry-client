type CreateTransportProxyChild = (segment: string) => unknown;

/**
 * Preserves the target's JavaScript object contract while resolving transport paths.
 * Only non-native string properties are interpreted as remote path segments.
 */
export function resolveTransportProxyProperty(
  target: object,
  property: string | symbol,
  receiver: object,
  createChild: CreateTransportProxyChild,
): unknown {
  // Transport proxies must not participate in Promise/thenable assimilation.
  if (property === 'then') {
    return undefined;
  }

  if (typeof property === 'symbol' || property in target) {
    return Reflect.get(target, property, receiver);
  }

  return createChild(property);
}
