// Simple Domain — Catálogo de Esquemas de Herramientas Locales y MCP
// Definición concisa de esquemas (optimizada para modelos pequeños 1.5B) + estado activo/inactivo.

export const LOCAL_TOOLS = [
  {
    type: 'function',
    category: 'network',
    defaultEnabled: true,
    function: {
      name: 'ping',
      description: 'Ejecuta ping ICMP real a un host o IP.',
      parameters: {
        type: 'object',
        properties: {
          host: { type: 'string', description: 'Dominio o IP (ej. linkedin.com, 8.8.8.8)' },
          count: { type: 'number', description: 'Cantidad de paquetes (1-5, opcional)' },
        },
        required: ['host'],
      },
    },
  },
  {
    type: 'function',
    category: 'network',
    defaultEnabled: false,
    function: {
      name: 'port_scan',
      description: 'Escanea puertos TCP de un host. Sin ports usa los comunes.',
      parameters: {
        type: 'object',
        properties: {
          host: { type: 'string', description: 'Host o IP a escanear' },
          ports: { type: 'string', description: 'Opcional, ej. "22,80,8000-8100"' },
        },
        required: ['host'],
      },
    },
  },
  {
    type: 'function',
    category: 'console',
    defaultEnabled: true,
    function: {
      name: 'ls',
      description: 'Lista archivos y carpetas dentro del workspace.',
      parameters: {
        type: 'object',
        properties: {
          path: { type: 'string', description: 'Ruta relativa (opcional, por defecto ".")' },
        },
        required: [],
      },
    },
  },
  {
    type: 'function',
    category: 'console',
    defaultEnabled: true,
    function: {
      name: 'find_path',
      description: 'Busca una carpeta o archivo por nombre y devuelve su ruta real y comando cd.',
      parameters: {
        type: 'object',
        properties: {
          name: { type: 'string', description: 'Nombre de la carpeta o archivo (ej. Desktop)' },
        },
        required: ['name'],
      },
    },
  },
  {
    type: 'function',
    category: 'console',
    defaultEnabled: true,
    function: {
      name: 'read_file',
      description: 'Lee el contenido de un archivo dentro del workspace.',
      parameters: {
        type: 'object',
        properties: {
          path: { type: 'string', description: 'Ruta relativa del archivo' },
        },
        required: ['path'],
      },
    },
  },
  {
    type: 'function',
    category: 'console',
    defaultEnabled: true,
    function: {
      name: 'write_file',
      description: 'Crea o sobrescribe un archivo (texto, Python, JS, etc.) dentro de las carpetas permitidas.',
      parameters: {
        type: 'object',
        properties: {
          path: { type: 'string', description: 'Nombre o ruta relativa del archivo (ej. pares.py, notas.txt)' },
          content: { type: 'string', description: 'Contenido completo del archivo' },
        },
        required: ['path', 'content'],
      },
    },
  },
  {
    type: 'function',
    category: 'console',
    defaultEnabled: true,
    function: {
      name: 'create_folder',
      description: 'Crea una carpeta o subcarpetas dentro de las carpetas permitidas.',
      parameters: {
        type: 'object',
        properties: {
          path: { type: 'string', description: 'Nombre o ruta relativa de la carpeta a crear (ej. pruebas/src)' },
        },
        required: ['path'],
      },
    },
  },
  {
    type: 'function',
    category: 'network',
    defaultEnabled: false,
    function: {
      name: 'ssh',
      description: 'Ejecuta un comando por SSH en un host de red local/privada (requiere aprobación).',
      parameters: {
        type: 'object',
        properties: {
          host: { type: 'string', description: 'Host o IP privada (ej. 192.168.1.10)' },
          user: { type: 'string', description: 'Usuario SSH' },
          command: { type: 'string', description: 'Comando remoto a ejecutar' },
          port: { type: 'number', description: 'Puerto SSH (opcional, default 22)' },
        },
        required: ['host', 'user', 'command'],
      },
    },
  },
  {
    type: 'function',
    category: 'console',
    defaultEnabled: false,
    function: {
      name: 'run_code',
      description: 'Ejecuta código en cualquier lenguaje instalado (Python, Node, Go, C, Rust, Bash, PowerShell, etc.) previa aprobación.',
      parameters: {
        type: 'object',
        properties: {
          language: { type: 'string', description: 'Lenguaje (python, node, bash, powershell, go, c, rust, etc.)' },
          code: { type: 'string', description: 'Código fuente a ejecutar' },
        },
        required: ['language', 'code'],
      },
    },
  },
  {
    type: 'function',
    category: 'console',
    defaultEnabled: false,
    function: {
      name: 'edit_file',
      description: 'Edita un archivo de código dentro de las carpetas permitidas mostrando diff previo y pidiendo aprobación.',
      parameters: {
        type: 'object',
        properties: {
          path: { type: 'string', description: 'Ruta del archivo' },
          search: { type: 'string', description: 'Texto exacto a reemplazar' },
          replace: { type: 'string', description: 'Nuevo texto' },
        },
        required: ['path', 'search', 'replace'],
      },
    },
  },
  {
    type: 'function',
    category: 'console',
    defaultEnabled: false,
    function: {
      name: 'doc_search',
      description: 'Busca fragmentos relevantes en un documento con BM25 sin leerlo entero.',
      parameters: {
        type: 'object',
        properties: {
          path: { type: 'string', description: 'Ruta relativa del documento' },
          query: { type: 'string', description: 'Palabras clave a buscar' },
          top_k: { type: 'number', description: 'Máximo de fragmentos (1-5)' },
        },
        required: ['path', 'query'],
      },
    },
  },
  {
    type: 'function',
    category: 'console',
    defaultEnabled: false,
    function: {
      name: 'doc_read_section',
      description: 'Lee un rango exacto de líneas de un documento.',
      parameters: {
        type: 'object',
        properties: {
          path: { type: 'string', description: 'Ruta relativa del documento' },
          start_line: { type: 'number', description: 'Línea inicial (1-based)' },
          end_line: { type: 'number', description: 'Línea final' },
        },
        required: ['path', 'start_line'],
      },
    },
  },
  {
    type: 'function',
    category: 'console',
    defaultEnabled: false,
    function: {
      name: 'doc_stats',
      description: 'Obtiene líneas, tamaño y encabezados de un documento sin consumir LLM.',
      parameters: {
        type: 'object',
        properties: {
          path: { type: 'string', description: 'Ruta relativa del documento' },
        },
        required: ['path'],
      },
    },
  },
  {
    type: 'function',
    category: 'console',
    defaultEnabled: false,
    function: {
      name: 'relic_shell_exec',
      description: 'Ejecuta un comando en consola local (Nivel 2 requiere aprobación).',
      parameters: {
        type: 'object',
        properties: {
          command: { type: 'string', description: 'Comando de consola a ejecutar' },
        },
        required: ['command'],
      },
    },
  },
  {
    type: 'function',
    category: 'console',
    defaultEnabled: false,
    function: {
      name: 'read_code_file',
      description: 'Lee el contenido de un archivo de código fuente local en el proyecto.',
      parameters: {
        type: 'object',
        properties: {
          path: { type: 'string', description: 'Ruta relativa o absoluta del archivo a leer' },
        },
        required: ['path'],
      },
    },
  },
  {
    type: 'function',
    category: 'console',
    defaultEnabled: false,
    function: {
      name: 'relic_fs_modify',
      description: 'Operaciones en el sistema de archivos en directorio de cuarentena.',
      parameters: {
        type: 'object',
        properties: {
          path: { type: 'string', description: 'Ruta relativa del archivo o carpeta' },
          action: {
            type: 'string',
            enum: ['read', 'create', 'write', 'delete', 'mkdir', 'list'],
            description: 'Acción a ejecutar',
          },
          content: { type: 'string', description: 'Contenido para escritura o creación' },
        },
        required: ['path', 'action'],
      },
    },
  },
  {
    type: 'function',
    category: 'web_memory',
    defaultEnabled: false,
    function: {
      name: 'relic_web_search',
      description: 'Busca documentación técnica en la web sin requerir API key.',
      parameters: {
        type: 'object',
        properties: {
          query: { type: 'string', description: 'Consulta a buscar' },
        },
        required: ['query'],
      },
    },
  },
  {
    type: 'function',
    category: 'web_memory',
    defaultEnabled: true,
    function: {
      name: 'relic_memorize',
      description: 'Guarda un hallazgo técnico en memoria episódica persistente.',
      parameters: {
        type: 'object',
        properties: {
          topic: { type: 'string', description: 'Tema o componente analizado' },
          conclusion: { type: 'string', description: 'Conclusión técnica' },
        },
        required: ['topic', 'conclusion'],
      },
    },
  },
  {
    type: 'function',
    category: 'web_memory',
    defaultEnabled: true,
    function: {
      name: 'github_clone_repo',
      description: 'Clona un repositorio de GitHub o GitLab en el servidor (shallow clone --depth 1).',
      parameters: {
        type: 'object',
        properties: {
          url: { type: 'string', description: 'URL del repositorio (https://github.com/usuario/repo.git)' },
          destination: { type: 'string', description: 'Ruta destino opcional (por defecto /app/data/repos/<repo>)' },
          branch: { type: 'string', description: 'Rama opcional a clonar' },
        },
        required: ['url'],
      },
    },
  },
  {
    type: 'function',
    category: 'web_memory',
    defaultEnabled: true,
    function: {
      name: 'github_download_file',
      description: 'Descarga un archivo directo desde GitHub (acepta URLs /blob/ o raw) o cualquier URL HTTPS.',
      parameters: {
        type: 'object',
        properties: {
          url: { type: 'string', description: 'URL del archivo en GitHub o HTTPS' },
          destination: { type: 'string', description: 'Ruta destino opcional (por defecto /app/data/downloads/<archivo>)' },
        },
        required: ['url'],
      },
    },
  },
];

const toolEnabledOverrides = new Map();

export function getToolCategory(toolName) {
  const local = LOCAL_TOOLS.find((t) => t.function.name === toolName);
  if (local?.category) return local.category;
  return 'internal';
}

export function isToolEnabled(toolName) {
  if (toolEnabledOverrides.has(toolName)) {
    return toolEnabledOverrides.get(toolName);
  }
  const local = LOCAL_TOOLS.find((t) => t.function.name === toolName);
  return local ? local.defaultEnabled !== false : false;
}

export function setToolEnabled(toolName, enabled) {
  toolEnabledOverrides.set(String(toolName), Boolean(enabled));
  return isToolEnabled(toolName);
}

export function getEnabledChatTools() {
  return LOCAL_TOOLS
    .filter((t) => isToolEnabled(t.function.name))
    .map((t) => ({ type: 'function', function: t.function }));
}
