const ENTERPRISE_LANDING_ROUTES: ReadonlyArray<{
  path: string;
  permissions: readonly string[];
}> = [
  { path: '/overview', permissions: ['enterprise.usage.read_all'] },
  { path: '/identity/users', permissions: ['identity.users.list'] },
  { path: '/identity/organizations', permissions: ['identity.organization_units.list'] },
  { path: '/identity/roles', permissions: ['identity.roles.list'] },
  { path: '/identity/authentication', permissions: ['auth.providers.setup'] },
  { path: '/models', permissions: ['enterprise.models.read'] },
  { path: '/quotas/query', permissions: ['identity.users.list', 'enterprise.quotas.view'] },
  { path: '/quotas/me', permissions: ['enterprise.quotas.view'] },
  { path: '/quotas/requests', permissions: ['quota_credit_request.read'] },
  { path: '/skills', permissions: ['enterprise.skills.read'] },
];

export function enterpriseLandingPath(permissions: readonly string[]): string {
  const granted = new Set(permissions);
  return (
    ENTERPRISE_LANDING_ROUTES.find(route =>
      route.permissions.every(permission => granted.has(permission)),
    )?.path ?? '/overview'
  );
}
