// Simple Domain — Rutas de cartuchos (import HF + gestión banco MoC por modelo)
import {
  handleImportHfCartridge,
  handleActivateCartridgeForModel,
  handleDeactivateCartridgeForModel,
  handleToggleCartridgeForModel,
  handleGetMocBank,
} from '../controllers/cartridgeController.mjs';
import { requireAdminRole } from '../controllers/modelsController.mjs';

export async function handleCartridgeImportRoute(req, res, cartridgeService = null) {
  const parsedUrl = new URL(req.url, `http://${req.headers?.host || 'localhost'}`);
  const pathname = parsedUrl.pathname.replace(/\/+$/, '') || '/';

  if (pathname === '/v1/cartridges/import' && req.method === 'POST') {
    if (await requireAdminRole(req, res)) {
      await handleImportHfCartridge(req, res);
    }
    return true;
  }

  // Admin: toggle cartucho (enabled true/false) en banco MoC por modelo
  const toggleMatch = pathname.match(/^\/v1\/cartridges\/([^/]+)\/toggle$/);
  if (toggleMatch && req.method === 'PATCH') {
    if (!cartridgeService) return false;
    if (await requireAdminRole(req, res)) {
      await handleToggleCartridgeForModel(cartridgeService, decodeURIComponent(toggleMatch[1]), req, res);
    }
    return true;
  }

  // Admin: activar/desactivar cartucho en banco MoC por modelo (regenera moc_bank.json atómicamente)
  const activateMatch = pathname.match(/^\/v1\/cartridges\/([^/]+)\/activate$/);
  if (activateMatch && req.method === 'POST') {
    if (!cartridgeService) return false;
    if (await requireAdminRole(req, res)) {
      await handleActivateCartridgeForModel(cartridgeService, decodeURIComponent(activateMatch[1]), req, res);
    }
    return true;
  }

  const deactivateMatch = pathname.match(/^\/v1\/cartridges\/([^/]+)\/deactivate$/);
  if (deactivateMatch && req.method === 'POST') {
    if (!cartridgeService) return false;
    if (await requireAdminRole(req, res)) {
      await handleDeactivateCartridgeForModel(cartridgeService, decodeURIComponent(deactivateMatch[1]), req, res);
    }
    return true;
  }

  // Admin: consultar banco MoC por modelo
  const bankMatch = pathname.match(/^\/v1\/cartridges\/bank\/([^/]+)$/);
  if (bankMatch && req.method === 'GET') {
    if (!cartridgeService) return false;
    if (await requireAdminRole(req, res)) {
      await handleGetMocBank(cartridgeService, decodeURIComponent(bankMatch[1]), res, req);
    }
    return true;
  }

  return false;
}
