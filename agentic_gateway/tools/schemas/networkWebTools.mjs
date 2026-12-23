// Simple Domain — Esquemas de Herramientas de Red y Web/Memoria

export const NETWORK_WEB_TOOLS = [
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
    defaultEnabled: false,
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
    defaultEnabled: false,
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
    defaultEnabled: false,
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
