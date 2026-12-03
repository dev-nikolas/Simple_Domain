// Simple Domain — Esquemas de Herramientas de Generación de Documentos (.docx, .pdf, .xlsx)

export const DOCUMENT_TOOLS = [
  {
    type: 'function',
    category: 'documents',
    defaultEnabled: true,
    function: {
      name: 'read_document_skill',
      description: 'Lee las instrucciones y esquema JSON estricto para generar documentos (word, pdf, excel).',
      parameters: {
        type: 'object',
        properties: {
          format: {
            type: 'string',
            enum: ['word', 'pdf', 'excel', 'docx', 'xlsx'],
            description: 'Formato de documento deseado: word (docx), pdf o excel (xlsx)',
          },
        },
        required: ['format'],
      },
    },
  },
  {
    type: 'function',
    category: 'documents',
    defaultEnabled: true,
    function: {
      name: 'create_document',
      description: 'Genera un documento Word (.docx), PDF (.pdf) o Excel (.xlsx) desde una especificación JSON estructurada y devuelve un enlace de descarga temporal firmado.',
      parameters: {
        type: 'object',
        properties: {
          format: {
            type: 'string',
            enum: ['docx', 'pdf', 'xlsx'],
            description: 'Formato de salida: docx, pdf o xlsx',
          },
          spec: {
            type: 'object',
            description: 'Especificación JSON estructurada conforme a la skill del formato',
          },
        },
        required: ['format', 'spec'],
      },
    },
  },
];
