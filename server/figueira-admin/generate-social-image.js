import { SITE } from './site-config.js'
import { handleError, sendJson, handleConsultCors } from './_lib/auth.js'
import { requireWriter } from './generate-article.js'

function restrictPrompt(value) {
  const prompt = String(value || '').trim().slice(0, 1400)
  if (!prompt || prompt.length < 10) throw Object.assign(new Error('Informe uma descrição visual de pelo menos 10 caracteres.'), { status: 422 })
  return [
    'Generate an original, realistic, professional photographic visual for ' + SITE.name + ', a Brazilian marketing, sales and technology consultancy.',
    'Scene: ' + prompt,
    'No words, no labels, no typography, no logos, no watermark, no recognizable people.',
    'Square composition for Instagram. Clean premium composition, natural lighting, neutral palette with subtle red accents.',
  ].join('\n')
}

async function geminiImage(prompt) {
  const key = process.env.FIGUEIRA_BLOG_GEMINI_API_KEY || process.env.GEMINI_API_KEY
  const model = process.env.FIGUEIRA_BLOG_IMAGE_MODEL || 'gemini-2.5-flash-image'
  if (!/^gemini-[a-z0-9.-]+$/i.test(model)) throw Object.assign(new Error('Modelo de imagens inválido.'), { status: 503 })
  let response
  for (let i = 0; i < 3; i++) {
    response = await fetch('https://generativelanguage.googleapis.com/v1beta/models/' + model + ':generateContent', {
      method: 'POST', headers: { 'x-goog-api-key': key, 'Content-Type': 'application/json' },
      body: JSON.stringify({ contents: [{ parts: [{ text: prompt }] }], generationConfig: { responseModalities: ['IMAGE'], imageConfig: { aspectRatio: '1:1' } } }),
      signal: AbortSignal.timeout(60000),
    })
    if (response.ok || ![429, 500, 503].includes(response.status)) break
    await new Promise(resolve => setTimeout(resolve, 2000 * (i + 1)))
  }
  if (!response.ok) throw Object.assign(new Error('O gerador de imagens não respondeu (HTTP ' + response.status + ').'), { status: 502 })
  const data = await response.json()
  const part = (data.candidates || []).flatMap(c => c.content?.parts || []).map(x => x.inlineData).find(x => x?.data)
  if (!part) throw Object.assign(new Error('O gerador de imagens não retornou uma imagem.'), { status: 502 })
  return { bytes: Uint8Array.from(Buffer.from(part.data, 'base64')), mime: part.mimeType || 'image/png' }
}

async function openaiImage(prompt) {
  const key = (process.env.OPENAI_API_KEY || process.env.OPEN_AI_KEY)
  if (!key && (process.env.FIGUEIRA_BLOG_GEMINI_API_KEY || process.env.GEMINI_API_KEY)) return geminiImage(prompt)
  if (!key) throw Object.assign(new Error('Chave OpenAI não configurada no servidor.'), { status: 503 })
  const response = await fetch('https://api.openai.com/v1/images/generations', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + key },
    body: JSON.stringify({ model: process.env.OPENAI_IMAGE_MODEL || 'gpt-image-2.5-flare', prompt, n: 1, size: '1024x1024', quality: 'medium' }),
    signal: AbortSignal.timeout(60000),
  })
  const result = await response.json()
  if (!response.ok) throw Object.assign(new Error(result.error?.message || 'A OpenAI não gerou a imagem.'), { status: 502 })
  const b64 = result.data?.[0]?.b64_json
  if (!b64) throw Object.assign(new Error('A OpenAI não retornou uma imagem.'), { status: 502 })
  return { bytes: Uint8Array.from(Buffer.from(b64, 'base64')), mime: 'image/png' }
}

export default async function handler(req, res) {
  if (handleConsultCors(req, res)) return
  if (req.method !== 'POST') return sendJson(res, 405, { error: 'Método não permitido.' })
  try {
    await requireWriter(req)
    const prompt = restrictPrompt(req.body?.prompt)
    const image = await openaiImage(prompt)
    res.statusCode = 200
    res.setHeader('Content-Type', image.mime)
    res.setHeader('Cache-Control', 'no-store, private')
    res.setHeader('Content-Length', String(image.bytes.length))
    res.end(Buffer.from(image.bytes))
  } catch(error) { return handleError(res, error) }
}