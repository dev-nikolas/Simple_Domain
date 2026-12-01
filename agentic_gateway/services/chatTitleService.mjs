// Simple Domain — Generador de Títulos Cortos por LLM (SRP)

function fallbackTitleFromPrompt(prompt) {
  const clean = String(prompt || '')
    .replace(/^(hola|hey|buenos\s+d[ií]as|buenas)\b[\s,!.:-]*/i, '')
    .replace(/\s+/g, ' ')
    .trim();
  if (!clean) return 'Conversación RELIC';
  const words = clean.split(' ').slice(0, 5).join(' ');
  return words.charAt(0).toUpperCase() + words.slice(1, 42);
}

export async function generateChatTitle({
  prompt,
  assistantReply = '',
  targetUrl,
  headers = { 'Content-Type': 'application/json' },
  model = 'relic_core',
  fetchClient = globalThis.fetch,
}) {
  const fallback = fallbackTitleFromPrompt(prompt);
  if (!targetUrl || typeof fetchClient !== 'function') return fallback;

  try {
    const resp = await fetchClient(targetUrl, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        model,
        stream: false,
        temperature: 0.2,
        max_tokens: 20,
        messages: [
          {
            role: 'system',
            content: 'Genera un título breve de 3 a 5 palabras en español para este chat. Responde solo con el título, sin comillas ni punto final.',
          },
          {
            role: 'user',
            content: `Usuario: ${String(prompt || '').slice(0, 180)}\nAsistente: ${String(assistantReply || '').slice(0, 180)}`,
          },
        ],
      }),
      signal: AbortSignal.timeout(4000),
    });
    if (!resp.ok) return fallback;
    const data = await resp.json();
    const raw = String(data?.choices?.[0]?.message?.content || '')
      .replace(/<think>[\s\S]*?<\/think>/gi, '')
      .replace(/["'«»`*\r\n]+/g, ' ')
      .trim()
      .replace(/[.!?:;]+$/, '')
      .trim();
    if (raw.length >= 3 && raw.length <= 52) return raw;
    return fallback;
  } catch {
    return fallback;
  }
}
