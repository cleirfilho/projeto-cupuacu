import { Roles } from '../common/decorators/roles.decorator';
import { Role } from '../common/enums/role.enum';

const access = {
  viewAccounts: [Role.ADMIN],
  connectAccounts: [Role.ADMIN],
  manageAccounts: [Role.ADMIN],
  disconnectAccounts: [Role.ADMIN],
  syncPosts: [Role.ADMIN],
  managePosts: [Role.ADMIN],
  manageSettings: [Role.ADMIN],
};

export function RequireInstagramPermission(permission: keyof typeof access) {
  return Roles(...access[permission]);
}
