import { aiConfigured } from './_lib/ai.js'
import { handleError, requireConsultReader, sendJson, handleConsultCors } from './_lib/auth.js'

export default async function handler(req, res) {
  if (handleConsultCors(req, res)) return
  if (req.method !== 'GET') return sendJson(res, 405, { error: 'Método não permitido.' })
  try {
    await requireConsultReader(req)
    return sendJson(res, 200, {
      providers: {
        openai: aiConfigured(),
      },
      defaultProvider: 'openai',
    })
  } catch (error) {
    return handleError(res, error)
  }
}
