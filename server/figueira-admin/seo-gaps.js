import { SITE, supabaseUrl, supabaseKey } from './site-config.js'
import { handleError, requireConsultReader, sendJson, handleConsultCors } from './_lib/auth.js'
import { getGoogleAccessToken } from './_lib/googleOAuth.js'
import { adsCustomerId, runAdsQuery } from './_lib/googleAds.js'

const CLIENT_ID = '0b88061b-676d-48fb-846a-2483b0cf8284'
const PROJECT_ID = '6bf62bce-b7ff-46f1-84e9-07c54689a8e4'
const SITE_URL = SITE.siteUrl
const TOPIC = SITE.topics

const normalize = value => String(value || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase('pt-BR').replace(/[^a-z0-9]+/g, ' ').trim()

async function gscQueries(token, startDate, endDate) {
  if (token === 'figueira_gateway') {
    const base = process.env.FIGUEIRA_INTEGRATIONS_API_URL?.replace(/\/$/, '')
    const key = process.env.FIGUEIRA_INTEGRATIONS_API_KEY
    if (!base || !key) throw Object.assign(new Error('Gateway Figueira indisponível para Search Console.'), { status: 503 })
    const params = new URLSearchParams({
      site_url: SITE.searchConsoleDomain,
      start_date: startDate, end_date: endDate,
      dimensions: 'query', limit: '250'
    })
    const response = await fetch(base + '/v1/search-console/queries?' + params, {
      headers: { Authorization: 'Bearer ' + key },
      signal: AbortSignal.timeout(25000),
    })
    if (!response.ok) throw Object.assign(new Error('Gateway Search Console retornou HTTP ' + response.status), { status: 502 })
    const payload = await response.json()
    if (!Array.isArray(payload.data?.rows)) throw Object.assign(new Error('Gateway não retornou consultas orgânicas válidas.'), { status: 502 })
    return payload.data.rows.map(row => ({
      keys: [String(row.query || '')],
      impressions: Number(row.impressions || 0),
      clicks: Number(row.clicks || 0),
      ctr: Number(row.ctr_pct || 0) / 100,
      position: Number(row.position || 0)
    }))
  }
  const response = await fetch('https://searchconsole.googleapis.com/webmasters/v3/sites/' + encodeURIComponent(SITE_URL) + '/searchAnalytics/query', {
    method: 'POST',
    headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
    body: JSON.stringify({ startDate, endDate, dimensions: ['query'], rowLimit: 250, type: 'web' }),
  })
  const data = await response.json()
  if (!response.ok) throw Object.assign(new Error(data?.error?.message || 'Search Console não retornou consultas orgânicas.'), { status: 502 })
  return data.rows || []
}

async function existingPosts(req) {
  const base = supabaseUrl()
  const key = supabaseKey()
  const url = base + '/rest/v1/site_posts?client_id=eq.' + CLIENT_ID + '&project_id=eq.' + PROJECT_ID + '&select=title,slug,status,metadata&limit=500'
  const response = await fetch(url, { headers: { apikey: key, Authorization: req.headers.authorization } })
  if (!response.ok) throw Object.assign(new Error('Não foi possível verificar pautas já cadastradas.'), { status: 502 })
  return response.json()
}

function topicMatch(query, rows) {
  const q = normalize(query)
  return rows.some(row => {
    const organic = normalize(row.keys?.[0])
    return organic === q || (q.length > 6 && (organic.includes(q) || q.includes(organic)))
  })
}

export default async function handler(req, res) {
  if (handleConsultCors(req, res)) return
  if (req.method !== 'POST') return sendJson(res, 405, { error: 'Método não permitido.' })
  try {
    await requireConsultReader(req)
    const customerId = adsCustomerId()
    const query = "SELECT search_term_view.search_term, metrics.impressions, metrics.clicks, metrics.cost_micros, metrics.conversions FROM search_term_view WHERE segments.date DURING LAST_30_DAYS AND metrics.impressions > 0 ORDER BY metrics.clicks DESC LIMIT 200"
    const end = new Date()
    end.setUTCDate(end.getUTCDate() - 3)
    const start = new Date(end)
    start.setUTCDate(start.getUTCDate() - 27)
    const [adsResult, token, posts] = await Promise.all([
      runAdsQuery(query).then(data => ({ data, error: null })).catch(error => ({ data: [], error: error.message })),
      getGoogleAccessToken({ gatewayAllowed: true }),
      existingPosts(req),
    ])
    const organic = await gscQueries(token, start.toISOString().slice(0, 10), end.toISOString().slice(0, 10))
    const existingTerms = new Set((posts || []).flatMap(post => [
      post.title, post.slug, ...(post.metadata?.keywords || []), ...(post.metadata?.tags || []),
    ]).map(normalize).filter(Boolean))
    const ads = adsResult.data
    const paidGaps = ads.map(row => {
      const term = row.searchTermView?.searchTerm || ''
      const metrics = row.metrics || {}
      return {
        term, source: 'google_ads',
        impressions: Number(metrics.impressions || 0),
        clicks: Number(metrics.clicks || 0),
        costMicros: Number(metrics.costMicros || 0),
        conversions: Number(metrics.conversions || 0),
      }
    }).filter(row => row.term && TOPIC.test(row.term) && !topicMatch(row.term, organic) && !existingTerms.has(normalize(row.term)))
      .sort((a, b) => (b.clicks * 10 + b.impressions) - (a.clicks * 10 + a.impressions))
      .slice(0, 20)
    // O acesso à conta Ads pode existir sem acesso à consulta de search_term_view.
    // Nesse caso, permitir pautas orgânicas reais, sem inventar termos pagos.
    const organicGaps = organic.map(row => ({
      term: String(row.keys?.[0] || ''),
      source: 'search_console',
      impressions: Number(row.impressions || 0),
      clicks: Number(row.clicks || 0),
      ctr: Number(row.ctr || 0),
      position: Number(row.position || 0),
      conversions: 0,
      costMicros: 0,
    })).filter(row => row.term && TOPIC.test(row.term) && row.impressions >= 20 && row.ctr < 0.04 && !existingTerms.has(normalize(row.term)))
      .sort((a, b) => b.impressions - a.impressions)
      .slice(0, 20)
    const gaps = paidGaps.length ? paidGaps : organicGaps
    const mode = paidGaps.length ? 'paid_organic' : 'organic_only'
    return sendJson(res, 200, {
      generatedAt: new Date().toISOString(),
      window: 'Últimos 30 dias',
      adsCustomerId: customerId,
      searchTermsChecked: ads.length,
      mode,
      adsError: adsResult.error || null,
      organicQueriesChecked: organic.length,
      gaps,
      message: gaps.length ? (mode === 'organic_only' ? 'Oportunidades identificadas apenas no Search Console. Sem comparação com termos pagos do Google Ads.' : null) : 'Nenhuma oportunidade nova foi encontrada com os dados disponíveis neste período.',
    })
  } catch (error) {
    return handleError(res, error)
  }
}
