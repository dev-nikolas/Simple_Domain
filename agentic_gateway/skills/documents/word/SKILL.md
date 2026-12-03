# Skill: Generación de Documentos Word (.docx)

Usa esta especificación cuando generes documentos ejecutivos, reportes o actas con la herramienta `create_document` (`format: "docx"`).

## Reglas Estrictas
1. **Solo JSON estructurado**: Nunca envíes código Python, XML crudo ni HTML. Todo el contenido debe expresarse en el objeto `spec`.
2. **Texto UTF-8 limpio**: Sin etiquetas HTML (`<b>`, `<br>`, etc.) ni secuencias de control.
3. **Jerarquía clara**: Usa `title` para el título principal, `subtitle` opcional, y divide el contenido en `sections` ordenadas.
4. **Tablas consistentes**: Cada fila en `rows` debe tener el mismo número de columnas que `headers`.

## Esquema JSON (`spec`)

```json
{
  "title": "string (obligatorio, 1..200 caracteres)",
  "subtitle": "string (opcional, máx 300 caracteres)",
  "sections": [
    {
      "heading": "string (obligatorio, encabezado de sección)",
      "paragraphs": [
        "string (párrafos descriptivos)"
      ],
      "bullets": [
        "string (elementos de lista con viñetas)"
      ]
    }
  ],
  "tables": [
    {
      "headers": ["Columna 1", "Columna 2"],
      "rows": [
        ["Valor A", "Valor B"]
      ]
    }
  ]
}
```

## Límites y Buenas Prácticas
- Máximo 100 secciones y 50 tablas por documento.
- Mantén los encabezados concisos y las celdas de tabla con valores primitivos (`string`, `number`, `boolean`).
- Si no necesitas tablas, omite `tables` o envía `[]`.
