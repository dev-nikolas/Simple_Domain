/**
 * Simple Domain — Utilidad de Sanitización Markdown y Normalización LaTeX/KaTeX
 * - Normaliza delimitadores LaTeX (\[...\], \(...\)) a ($$...$$ / $...$) fuera de bloques/inline code.
 * - Auto-cierra fences y bloques matemáticos durante streaming SSE para evitar renders rotos.
 */

function transformOutsideCode(text: string, transform: (segment: string) => string): string {
  // Divide por fences cerrados ```...``` e inline code `...` para no tocar código.
  // Si hay un fence sin cerrar al final (streaming), se trata como código.
  const fenceRe = /```[\s\S]*?```/g;
  let result = '';
  let lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = fenceRe.exec(text)) !== null) {
    const before = text.slice(lastIndex, match.index);
    result += transformInlineCodeSegments(before, transform);
    result += match[0]; // bloque de código intacto
    lastIndex = match.index + match[0].length;
  }

  const rest = text.slice(lastIndex);
  // Fence abierto sin cerrar: todo lo que sigue al ``` inicial es código
  const openFence = rest.indexOf('```');
  if (openFence !== -1) {
    result += transformInlineCodeSegments(rest.slice(0, openFence), transform);
    result += rest.slice(openFence); // código sin cerrar, intacto
  } else {
    result += transformInlineCodeSegments(rest, transform);
  }

  return result;
}

function transformInlineCodeSegments(text: string, transform: (segment: string) => string): string {
  const parts = text.split(/(`[^`\n]+`)/g);
  return parts
    .map((part) => (part.startsWith('`') && part.endsWith('`') ? part : transform(part)))
    .join('');
}

function normalizeLatexSegment(segment: string): string {
  let out = segment;

  // Normalizar \[ ... \] a $$ ... $$ (bloque)
  out = out.replace(/\\\[([\s\S]*?)\\\]/g, (_m, body) => `\n$$\n${String(body).trim()}\n$$\n`);

  // Normalizar \( ... \) a $ ... $ (inline), evitando pegarse a palabras
  out = out.replace(/([A-Za-zÁÉÍÓÚáéíóúñÑ0-9])\\\(/g, '$1 \\(');
  out = out.replace(/\\\)([A-Za-zÁÉÍÓÚáéíóúñÑ0-9])/g, '\\) $1');
  out = out.replace(/\\\(([\s\S]*?)\\\)/g, (_m, body) => `$${String(body).trim()}$`);

  // Normalizar (\boxed{...}) a $\boxed{...}$
  out = out.replace(/\(\s*(\\boxed\{[^{}\n]+\})\s*\)/g, (_m, boxed) => `$${boxed}$`);

  // Envolver \boxed{...} sueltos que no estén ya dentro de $...$
  out = out.replace(/(^|[^$\\])(\\boxed\{[^{}\n]+\})(?!\$)/gm, (_m, prefix, boxed) => `${prefix}$${boxed}$`);

  return out;
}

export function normalizeLatexMath(text: string): string {
  if (!text) return text;
  return transformOutsideCode(text, normalizeLatexSegment);
}

function closeUnfinishedDelimiters(text: string): string {
  let result = text;

  // Cierre temporal de \[ ... \] sin cerrar (streaming)
  const openBracketMath = (result.match(/\\\[/g) || []).length;
  const closeBracketMath = (result.match(/\\\]/g) || []).length;
  if (openBracketMath > closeBracketMath) {
    result += '\n\\]';
  }

  // Cierre temporal de \( ... \) sin cerrar (streaming)
  const openParenMath = (result.match(/\\\(/g) || []).length;
  const closeParenMath = (result.match(/\\\)/g) || []).length;
  if (openParenMath > closeParenMath) {
    result += '\\)';
  }

  return result;
}

export function sanitizeStreamingMarkdown(content: string, isStreaming: boolean): string {
  if (!content) return content;

  let result = isStreaming ? closeUnfinishedDelimiters(content) : content;
  result = normalizeLatexMath(result);

  if (!isStreaming) return result;

  // Auto-cerrar fence ``` incompleto
  const fenceMatches = result.match(/```/g);
  if (fenceMatches && fenceMatches.length % 2 !== 0) {
    result += '\n```';
  }

  // Auto-cerrar bloque $$ incompleto (solo fuera de code fences, conteo simple sobre texto normalizado)
  const withoutFences = result.replace(/```[\s\S]*?```/g, '');
  const mathBlockMatches = withoutFences.match(/\$\$/g);
  if (mathBlockMatches && mathBlockMatches.length % 2 !== 0) {
    result += '\n$$';
  }

  return result;
}
