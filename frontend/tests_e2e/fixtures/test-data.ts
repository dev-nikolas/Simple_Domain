/**
 * Datos sintéticos deterministas para la suite Playwright E2E (@mock).
 */

export const MARKDOWN_GFM_PAYLOAD = [
  '## Resumen de verificación',
  '',
  'Texto con **negrita**, *cursiva* y `código inline`.',
  '',
  '| Servicio | Estado | Latencia |',
  '| :--- | :--- | ---: |',
  '| Gateway | activo | 12 ms |',
  '| Control Plane | activo | 18 ms |',
  '',
  '- [x] Streaming incremental',
  '- [ ] Exportación pendiente',
  '',
  '> Nota técnica de ejemplo.',
  '',
  '```bash',
  'echo "ok"',
  '```',
  '',
  'Enlace válido: [Documentación](https://example.com/docs)',
].join('\n');

export const KATEX_VALID_PAYLOAD = [
  'Ecuación en línea: $E = mc^2$ y bloque:',
  '',
  '$$',
  '\\int_{0}^{\\infty} e^{-x^2}\\,dx = \\frac{\\sqrt{\\pi}}{2}',
  '$$',
].join('\n');

/**
 * Dos bloques >= 6 líneas con el mismo nombre de archivo (`contar.py`)
 * enviados en mensajes distintos del asistente para verificar no-colisión.
 */
export const ARTIFACT_CONTAR_V1 = [
  'Primera versión del script:',
  '',
  '```python',
  '# contar.py',
  'def contar_hasta(n):',
  '    total = 0',
  '    for i in range(1, n + 1):',
  '        total += i',
  '    return total',
  '',
  'print("v1", contar_hasta(5))',
  '```',
].join('\n');

export const ARTIFACT_CONTAR_V2 = [
  'Segunda versión del script:',
  '',
  '```python',
  '# contar.py',
  'def contar_hasta(n):',
  '    valores = [i for i in range(1, n + 1)]',
  '    etiqueta = "v2"',
  '    return etiqueta, sum(valores)',
  '',
  'print(contar_hasta(10))',
  '```',
].join('\n');

export const XSS_PAYLOADS = [
  '<img src=x onerror=window.__xss=1>',
  '<script>window.__xss=1</script>',
  '[click](javascript:window.__xss=1)',
  '[payload](data:text/html,<script>window.__xss=1</script>)',
];

export const XSS_MARKDOWN_RESPONSE = [
  'Prueba de sanitización de contenido:',
  '',
  ...XSS_PAYLOADS,
  '',
  'Texto posterior seguro.',
].join('\n');

export const TOOL_SIMULATION = {
  readDocs: {
    id: 'call_docs_01',
    name: 'doc_search',
    input: { query: 'arquitectura', path: '/workspace/docs' },
    output: 'Coincidencias encontradas en README.md (líneas 1-12).',
    status: 'done' as const,
    ms: 42,
  },
  pathTraversal: {
    id: 'call_sec_traversal',
    name: 'read_file',
    input: { path: '../../etc/passwd' },
    output: 'Acceso denegado: la ruta solicitada está fuera del directorio permitido.',
    status: 'error' as const,
    ms: 8,
  },
  ssrfBlocked: {
    id: 'call_sec_ssrf',
    name: 'relic_web_search',
    input: { query: 'http://169.254.169.254/latest/meta-data/' },
    output: 'Solicitud bloqueada: destino interno no permitido por política de red.',
    status: 'error' as const,
    ms: 6,
  },
};

export const MOCK_FS_BROWSE = {
  root: {
    currentPath: '/workspace/user',
    parentPath: null,
    roots: [{ label: 'Espacio de trabajo', path: '/workspace/user' }],
    entries: [
      { name: 'proyectos', path: '/workspace/user/proyectos', isDirectory: true },
      { name: 'notas.md', path: '/workspace/user/notas.md', isDirectory: false, size: 1024 },
    ],
  },
  nested: {
    currentPath: '/workspace/user/proyectos',
    parentPath: '/workspace/user',
    roots: [{ label: 'Espacio de trabajo', path: '/workspace/user' }],
    entries: [
      { name: 'demo.py', path: '/workspace/user/proyectos/demo.py', isDirectory: false, size: 512 },
    ],
  },
};

export const MOCK_MODELS_OVERVIEW = {
  engineOnline: true,
  engineWarmedUp: true,
  activeModelId: 'relic-local-7b',
  activeDraftModelId: null,
  speculativeActive: false,
  installed: [
    {
      id: 'relic-local-7b',
      modelId: 'relic-local-7b',
      name: 'Relic Local 7B',
      displayName: 'Relic Local 7B',
      slug: 'relic-local-7b',
      origin: 'local',
      sizeBytes: 4_294_967_296,
      quant: 'q4_0_4x4',
    },
  ],
  recommended: [],
  staging: [],
};

export const MOCK_AVAILABLE_MODELS = {
  enabledModels: ['relic-local-7b'],
  recommended: ['relic-local-7b'],
  managedCloudModels: [
    {
      id: 'gemini:gemini-2.5-pro',
      provider: 'gemini',
      label: 'Gemini 2.5 Pro',
      cloudScope: 'managed',
    },
  ],
  personalCloudModels: [],
  airgapped: false,
};

export const MOCK_SERVERS_OVERVIEW = {
  services: {
    postgres: { name: 'PostgreSQL', status: 'ok', latencyMs: 4 },
    redis: { name: 'Redis', status: 'ok', latencyMs: 2 },
    controlPlane: { name: 'Control Plane', status: 'ok', latencyMs: 11 },
    gateway: { name: 'Gateway', status: 'ok', latencyMs: 8 },
    engine: { name: 'Engine', status: 'ok', latencyMs: 15 },
  },
  nodes: [
    {
      id: 'node-primary-01',
      name: 'gpu-worker-01',
      host: '10.0.1.10',
      port: 3100,
      role: 'worker',
      status: 'online',
      cpuPercent: 34,
      memoryUsedMb: 4096,
      memoryTotalMb: 16384,
      latencyMs: 12,
    },
  ],
  dockerContainers: [],
  timestamp: '2026-12-23T19:00:00.000Z',
};

export const MOCK_CREATED_NODE = {
  node: {
    id: 'node-gpu-02',
    name: 'gpu-worker-02',
    host: '10.0.1.24',
    port: 3100,
    role: 'worker',
    status: 'offline',
    nodeToken: 'ntk_e2e_synthetic_token_9f8a7b6c5d',
  },
  nodeToken: 'ntk_e2e_synthetic_token_9f8a7b6c5d',
};

export const MOCK_ADMIN_USERS = [
  {
    id: 'usr-admin-01',
    email: 'admin@simpledomain.test',
    name: 'Admin Principal',
    role: 'admin',
    activeAccount: true,
    cloudAccess: true,
    tokenLimit: null,
  },
  {
    id: 'usr-std-01',
    email: 'usuario@simpledomain.test',
    name: 'Usuario Estándar',
    role: 'user',
    activeAccount: true,
    cloudAccess: false,
    tokenLimit: 100_000,
  },
];

export const MOCK_CONNECTORS = {
  connectors: [
    {
      name: 'doc_search',
      description: 'Busca fragmentos dentro de documentos permitidos.',
      category: 'documents',
      enabled: true,
    },
    {
      name: 'relic_web_search',
      description: 'Consulta pública de referencias en la web.',
      category: 'web_memory',
      enabled: true,
    },
  ],
};

export const MOCK_SKILLS = {
  skills: [
    {
      id: 'skill-def-01',
      slug: 'resumen-ejecutivo',
      name: 'Resumen Ejecutivo',
      description: 'Genera respuestas breves y estructuradas.',
      instructionsMd: '# Instrucciones\nResponder de forma concisa.',
      allowedModels: ['*'],
      isDefault: true,
      enabled: true,
    },
    {
      id: 'skill-usr-01',
      slug: 'revision-codigo',
      name: 'Revisión de Código',
      description: 'Detecta errores lógicos y mejoras de seguridad.',
      instructionsMd: '# Instrucciones\nPriorizar claridad y seguridad.',
      allowedModels: ['*'],
      isDefault: false,
      enabled: true,
    },
  ],
};
