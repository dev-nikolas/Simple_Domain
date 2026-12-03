# Skill: Generación de Hojas de Cálculo Excel (.xlsx)

Usa esta especificación cuando generes reportes tabulares, inventarios, métricas o presupuestos con la herramienta `create_document` (`format: "xlsx"`).

## Reglas Estrictas
1. **Solo JSON estructurado**: Nunca envíes código Python ni macros VBA.
2. **Nombres de hoja válidos**: Cada hoja en `sheets` debe tener un `name` único de 1 a 31 caracteres, sin `[ ] : * ? / \`.
3. **Tipos de celda seguros**: Usa únicamente valores primitivos (`string`, `number`, `boolean`, `null`).
4. **Estructura rectangular**: Cada fila en `rows` debe corresponder a las columnas declaradas en `headers`.

## Esquema JSON (`spec`)

```json
{
  "title": "string (obligatorio, 1..200 caracteres, título del libro)",
  "sheets": [
    {
      "name": "string (obligatorio, 1..31 caracteres)",
      "headers": ["Columna 1", "Columna 2", "Columna 3"],
      "rows": [
        ["Texto", 42, true],
        ["Otro", 15.5, false]
      ]
    }
  ]
}
```

## Límites y Buenas Prácticas
- Entre 1 y 30 hojas (`sheets`) por libro.
- Usa valores numéricos (`number`) para métricas e importes en lugar de texto formateado cuando quieras preservar tipo numérico en Excel.
