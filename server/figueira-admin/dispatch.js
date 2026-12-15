import aiInsights from './ai-insights.js'
import aiProviders from './ai-providers.js'
import autoblog from './autoblog.js'
import generateArticle from './generate-article.js'
import generateSocialImage from './generate-social-image.js'
import generateSocial from './generate-social.js'
import indexing from './indexing.js'
import optimizeSeo from './optimize-seo.js'
import reports from './reports.js'
import reviseArticle from './revise-article.js'
import seoGaps from './seo-gaps.js'
import trends from './trends.js'

export const ACTIONS = Object.freeze({
  'ai-insights': aiInsights,
  'ai-providers': aiProviders,
  autoblog,
  'generate-article': generateArticle,
  'generate-social-image': generateSocialImage,
  'generate-social': generateSocial,
  indexing,
  'optimize-seo': optimizeSeo,
  reports,
  'revise-article': reviseArticle,
  'seo-gaps': seoGaps,
  trends,
})

export function actionFromRequest(req) {
  const fromQuery = req.query?.action
  const raw = Array.isArray(fromQuery) ? fromQuery[0] : fromQuery
  if (raw) return String(raw)
  const path = String(req.url || '').split('?')[0]
  return path.replace(/^\/api\/figueira-admin\/?/, '').replace(/\/+$/, '')
}

export async function dispatchAdminAction(req, res) {
  const name = actionFromRequest(req)
  const handler = Object.prototype.hasOwnProperty.call(ACTIONS, name) ? ACTIONS[name] : null
  if (!handler) {
    res.status(404).setHeader('Content-Type', 'application/json; charset=utf-8')
    res.setHeader('Cache-Control', 'private, no-store')
    return res.end(JSON.stringify({ error: 'Rota administrativa não encontrada.' }))
  }
  return handler(req, res)
}
