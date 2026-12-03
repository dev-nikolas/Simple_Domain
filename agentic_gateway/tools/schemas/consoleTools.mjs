// Simple Domain — Esquemas de Herramientas de Consola y Archivos

export const CONSOLE_TOOLS = [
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
];
