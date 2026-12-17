import type { Access } from 'payload'

type StaffIdentity = { collection?: string; id?: number | string; role?: string | null } | null | undefined

export const isAdministrator = (user: StaffIdentity): boolean =>
  user?.collection === 'users' && user.role === 'admin'

export const isApprovedStaff = (user: StaffIdentity): boolean =>
  user?.collection === 'users' && (user.role === 'admin' || user.role === 'editor')

export const approvedStaff: Access = ({ req }) => isApprovedStaff(req.user)

export const administrators: Access = ({ req }) => isAdministrator(req.user)

export const administratorOrSelf: Access = ({ req }) => {
  if (isAdministrator(req.user)) return true
  if (!isApprovedStaff(req.user)) return false
  return { id: { equals: req.user!.id } }
}

// Deleting with the trash on (https://payloadcms.com/docs/trash/overview): Payload calls delete access with
// data.deletedAt set when a document is moved to the trash, and with no data for a permanent delete.
// Editors can move things to the trash (and restore them, which is an update); only administrators can
// delete permanently or empty the trash.
export const trashOrAdministrator: Access = ({ req, data }) =>
  isAdministrator(req.user) || (isApprovedStaff(req.user) && Boolean(data?.deletedAt))

// Reused by content collections (each has `trash: true`): editors create, edit, publish and trash;
// pending accounts (including old sessions) cannot change content.
export const staffWrites = {
  create: approvedStaff,
  update: approvedStaff,
  delete: trashOrAdministrator,
}
