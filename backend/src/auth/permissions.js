/**
 * Role-based access control (RBAC): the single list of roles and what each may do.
 *
 * Routes check permissions (e.g. `requests:delete`), never role names, so changing
 * what a role can do only means editing ROLE_PERMISSIONS below. The API also sends
 * each user's permission list to the frontend, which uses it to hide actions the
 * user is not allowed to perform.
 */

/** Every permission the API checks. */
export const PERMISSIONS = Object.freeze({
  READ_REQUESTS: 'requests:read',
  CREATE_REQUESTS: 'requests:create',
  UPDATE_REQUESTS: 'requests:update',
  DELETE_REQUESTS: 'requests:delete',
  MANAGE_USERS: 'users:manage',
});

/**
 * Roles, from most to least privileged:
 * - admin:  everything, including deleting requests and managing user accounts
 * - staff:  day-to-day work: view, create and update requests (no deleting)
 * - viewer: read-only access to the dashboard and requests
 */
export const ROLE_PERMISSIONS = Object.freeze({
  admin: Object.values(PERMISSIONS),
  staff: [
    PERMISSIONS.READ_REQUESTS,
    PERMISSIONS.CREATE_REQUESTS,
    PERMISSIONS.UPDATE_REQUESTS,
  ],
  viewer: [PERMISSIONS.READ_REQUESTS],
});

/** Valid role names, in display order. */
export const ROLES = Object.freeze(Object.keys(ROLE_PERMISSIONS));

/**
 * Lists the permissions granted to a role (empty for unknown roles).
 * @param {string} role
 * @returns {string[]}
 */
export function permissionsFor(role) {
  return ROLE_PERMISSIONS[role] ?? [];
}

/**
 * @param {string} role
 * @param {string} permission
 * @returns {boolean}
 */
export function hasPermission(role, permission) {
  return permissionsFor(role).includes(permission);
}
