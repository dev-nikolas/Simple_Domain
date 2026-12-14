// Simple Domain — System Storage Controller
import { sendJson, sendError } from '../views/jsonView.mjs';
import { getStorageBreakdown } from '../services/system/storageService.mjs';

export async function handleGetSystemStorage({ req, res, activeModelsService }) {
  try {
    const report = await getStorageBreakdown({
      modelsDir: activeModelsService?.modelsDir,
      stagingDir: activeModelsService?.stagingDir,
    });
    sendJson(res, 200, report, req);
  } catch (err) {
    console.error('[SystemController] Storage breakdown error:', err?.message || err);
    sendError(res, 500, 'Error al consultar desglose de almacenamiento');
  }
}
