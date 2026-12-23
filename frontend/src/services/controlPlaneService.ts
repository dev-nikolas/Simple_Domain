import { controlPlaneAdminMethods } from './controlPlaneAdmin';
import { controlPlaneAuthApi } from './controlPlaneAuthApi';
import { controlPlaneUserApi } from './controlPlaneUserApi';
import { buildServersWsUrl } from './controlPlaneWs';

export * from './controlPlaneTypes';
export {
  AUTH_BROADCAST_CHANNEL,
  TOKEN_KEY,
  USER_KEY,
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
