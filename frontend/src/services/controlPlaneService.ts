import { controlPlaneAdminMethods } from './controlPlaneAdmin';
import { controlPlaneAuthApi } from './controlPlaneAuthApi';
import { controlPlaneUserApi } from './controlPlaneUserApi';
import { buildServersWsUrl } from './controlPlaneWs';

export * from './controlPlaneTypes';
export {
  clearSession,
  getControlPlaneUrl,
  getStoredToken,
  getStoredUser,
  parseJwtPayload,
  saveSession,
} from './controlPlaneAuth';
export { buildServersWsUrl };

export const controlPlaneService = {
  ...controlPlaneAdminMethods,
  ...controlPlaneAuthApi,
  ...controlPlaneUserApi,
};
