import { handleError, requireConsultReader, sendJson, handleConsultCors } from './_lib/auth.js'
import { collectSectorTrends } from './_lib/trends.js'

export default async function handler(req, res) {
  if (handleConsultCors(req, res)) return
  if (req.method !== 'GET') return sendJson(res, 405, { error: 'Método não permitido.' })
  try {
    await requireConsultReader(req)
    return sendJson(res, 200, await collectSectorTrends())
  } catch (error) {
    return handleError(res, error)
  }
}
