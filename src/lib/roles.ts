export const VALID_ROLES = ['admin', 'admin_project', 'staff'] as const;

export const ADMIN_ROLES = ['admin', 'admin_project'] as const;

export function isAdminRole(role?: string | null): boolean {
  return Boolean(role && (ADMIN_ROLES as readonly string[]).includes(role));
}

export function formatRoleLabel(role?: string | null): string {
  if (role === 'admin_project') return 'ADMIN PROJECT';
  if (role === 'admin') return 'ADMIN';
  if (role === 'staff') return 'STAFF';
  return (role || '').toUpperCase();
}
