// Provedor de IA do admin padrao. Comportamento da Consult (texto JSON a partir de um prompt),
// mas usando o provedor que a Figueira ja tem: Gemini (modelo em FIGUEIRA_BLOG_GEMINI_MODEL), ou OpenAI se houver chave.
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms))
const RETRY = new Set([429, 500, 502, 503, 504])

export function aiConfigured(env = process.env) {
  return Boolean(env.FIGUEIRA_BLOG_GEMINI_API_KEY || env.GEMINI_API_KEY || env.OPENAI_API_KEY || env.OPEN_AI_KEY)
}

async function withRetry(call, attempts = 4) {
  let last
  for (let i = 0; i < attempts; i++) {
    const response = await call()
    if (response.ok || !RETRY.has(response.status)) return response
    last = response
    await sleep(1500 * (i + 1))
  }
  return last
}

async function gemini(prompt, env) {
  const key = env.FIGUEIRA_BLOG_GEMINI_API_KEY || env.GEMINI_API_KEY
  const model = env.FIGUEIRA_BLOG_GEMINI_MODEL || env.GEMINI_MODEL || 'gemini-3.5-flash'
  if (!/^gemini-[a-z0-9.-]+$/i.test(model)) throw Object.assign(new Error('Modelo de IA inválido.'), { status: 503 })
  const response = await withRetry(() => fetch('https://generativelanguage.googleapis.com/v1beta/models/' + model + ':generateContent', {
    method: 'POST',
    headers: { 'x-goog-api-key': key, 'Content-Type': 'application/json' },
    body: JSON.stringify({ contents: [{ role: 'user', parts: [{ text: prompt }] }], generationConfig: { responseMimeType: 'application/json', temperature: 0.4, maxOutputTokens: 12000 } }),
    signal: AbortSignal.timeout(100000),
  }))
  const data = await response.json().catch(() => ({}))
  if (!response.ok) throw Object.assign(new Error(data?.error?.message ? 'A IA respondeu: ' + String(data.error.message).slice(0, 160) : 'A IA não conseguiu gerar o conteúdo (HTTP ' + response.status + ').'), { status: 502 })
  return (data.candidates?.[0]?.content?.parts || []).filter(part => !part.thought).map(part => part.text || '').join('')
}

async function openai(prompt, env) {
  const key = env.OPENAI_API_KEY || env.OPEN_AI_KEY
  const response = await withRetry(() => fetch('https://api.openai.com/v1/responses', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + key },
    body: JSON.stringify({ model: env.OPENAI_MODEL || 'gpt-4.1-mini', input: [{ role: 'user', content: [{ type: 'input_text', text: prompt }] }], text: { format: { type: 'json_object' } }, max_output_tokens: 6000 }),
    signal: AbortSignal.timeout(100000),
  }))
  const data = await response.json().catch(() => ({}))
  if (!response.ok) throw Object.assign(new Error(data?.error?.message || 'A IA não conseguiu gerar o conteúdo.'), { status: 502 })
  return (data.output || []).flatMap(item => item.content || []).map(part => part.text || '').join('')
}

export async function requestAIText(prompt, env = process.env) {
  if (env.FIGUEIRA_BLOG_GEMINI_API_KEY || env.GEMINI_API_KEY) return gemini(prompt, env)
  if (env.OPENAI_API_KEY || env.OPEN_AI_KEY) return openai(prompt, env)
  throw Object.assign(new Error('Chave de IA não configurada no servidor.'), { status: 503 })
}
