# Skill: Generación de Documentos PDF (.pdf)

Usa esta especificación cuando generes informes formales, resúmenes o entregables portables con la herramienta `create_document` (`format: "pdf"`).

## Reglas de Diseño y Layout
1. **Solo JSON estructurado**: Prohibido enviar código, LaTeX, HTML o PostScript. El renderizador aplica tipografía y paginación automática.
2. **Paginación y márgenes**: El motor ajusta saltos de línea y saltos de página automáticamente usando tamaño `A4` (por defecto) o `LETTER`.
3. **Jerarquía tipográfica**:
   - `title`: Encabezado principal en negrita (18 pt).
   - `subtitle`: Subtítulo secundario (12 pt).
   - `sections[].heading`: Subtítulos de sección en negrita (14 pt).
   - `sections[].paragraphs`: Párrafos de cuerpo con ajuste automático de línea.
   - `sections[].bullets`: Listas con viñetas (`-`).
   - `tables`: Tablas estructuradas con fila de cabecera destacada.

## Esquema JSON (`spec`)

```json
{
  "title": "string (obligatorio, 1..200 caracteres)",
  "subtitle": "string (opcional, máx 300 caracteres)",
  "author": "string (opcional, máx 120 caracteres)",
  "pageSize": "A4 | LETTER (opcional, por defecto A4)",
  "sections": [
    {
      "heading": "string (obligatorio)",
      "paragraphs": [
        "string (párrafo de texto plano)"
      ],
      "bullets": [
        "string (punto de lista)"
      ]
    }
  ],
  "tables": [
    {
      "headers": ["Campo", "Detalle"],
      "rows": [
        ["Estado", "Operativo"]
      ]
    }
  ]
}
```

## Límites y Buenas Prácticas
- Máximo 100 secciones y 50 tablas.
- Evita cadenas extremadamente largas sin espacios dentro de celdas de tabla para preservar la legibilidad horizontal.
