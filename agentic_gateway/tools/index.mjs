// Simple Domain — Módulo Unificado de Herramientas
// Exporta el catálogo de esquemas, estado activo/inactivo y el despachador de ejecución

export {
  LOCAL_TOOLS,
  ADMIN_ONLY_TOOLS,
  getToolCategory,
  isToolEnabled,
  setToolEnabled,
  getEnabledChatTools,
} from './catalog.mjs';
export { executeTool } from './executors.mjs';
export {
  pingTool,
  lsTool,
  readFileTool,
  findPathTool,
  portScanTool,
  resolvePortScanApproval,
  sshTool,
  resolveSshApproval,
  truncateOutput,
  MAX_TOOL_OUTPUT_CHARS,
} from './namedTools.mjs';
export {
  runCodeTool,
  editFileTool,
  resolveCodeApproval,
  listActiveProcesses,
  killActiveProcess,
} from './codeTools.mjs';
export { writeFileTool, createFolderTool } from './fileTools.mjs';
export {
  createDocumentInSandbox,
  verifyAndResolveDocument,
  cleanupExpiredDocuments,
} from './documentSandbox.mjs';
