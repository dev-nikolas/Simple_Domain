/**
 * Simple Domain — Snippets OpenAI SDK para el panel de integración local.
 */

export type SnippetId = 'python' | 'curl' | 'node' | 'models';

export function buildSnippets(baseUrl: string): Record<SnippetId, { label: string; language: string; code: string }> {
  return {
    python: {
      label: 'Python',
      language: 'python',
      code: `from openai import OpenAI

client = OpenAI(
    base_url="${baseUrl}",
    api_key="relic-local",  # token local / no requerido en modo local
)

# 1) Listar modelos disponibles
for m in client.models.list().data:
    print(m.id)

# 2) Chat (usa el id del modelo activo)
resp = client.chat.completions.create(
    model="tu-modelo-activo",
    messages=[{"role": "user", "content": "Hola, dame un resumen de este proyecto."}],
)

print(resp.choices[0].message.content)`,
    },
    curl: {
      label: 'cURL',
      language: 'bash',
      code: `# Listar modelos
curl ${baseUrl}/models \\
  -H "Authorization: Bearer relic-local"

# Chat completion (reemplaza el model por uno listado arriba)
curl ${baseUrl}/chat/completions \\
  -H "Content-Type: application/json" \\
  -H "Authorization: Bearer relic-local" \\
  -d '{
    "model": "tu-modelo-activo",
    "messages": [
      {"role": "user", "content": "Hola, dame un resumen de este proyecto."}
    ]
  }'`,
    },
    node: {
      label: 'Node.js',
      language: 'js',
      code: `import OpenAI from "openai";

const client = new OpenAI({
  baseURL: "${baseUrl}",
  apiKey: "relic-local", // token local / no requerido en modo local
});

// Listar modelos
const models = await client.models.list();
for (const m of models.data) console.log(m.id);

// Chat
const resp = await client.chat.completions.create({
  model: "tu-modelo-activo",
  messages: [{ role: "user", content: "Hola, dame un resumen de este proyecto." }],
});

console.log(resp.choices[0].message.content);`,
    },
    models: {
      label: 'Modelos (curl)',
      language: 'bash',
      code: `# Ver modelos y cuál está activo
curl ${baseUrl}/models -H "Authorization: Bearer relic-local"`,
    },
  };
}

export async function copyText(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // fallback below
  }
  try {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.focus();
    ta.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(ta);
    return ok;
  } catch {
    return false;
  }
}
