import { SITE, supabaseUrl, supabaseKey, supabaseServiceKey } from './site-config.js'
import { handleError, requireConsultReader, sendJson, handleConsultCors } from './_lib/auth.js'
import { getGoogleAccessToken } from './_lib/googleOAuth.js'
import { adsCustomerId, runAdsQuery } from './_lib/googleAds.js'

const SITE_URL = SITE.siteUrl
const GA4_PROPERTY_ID = process.env.GOOGLE_GA4_PROPERTY_ID || SITE.ga4PropertyId

function isoDate(date) {
  return date.toISOString().slice(0, 10)
}

function validDate(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(value || ''))) return false
  const date = new Date(`${value}T00:00:00Z`)
  return !Number.isNaN(date.getTime()) && isoDate(date) === value
}

function reportWindow(req) {
  const latest = new Date()
  latest.setUTCDate(latest.getUTCDate() - 1)
  const latestDate = isoDate(latest)
  const requestedEnd = req.query?.endDate
  const endDate = validDate(requestedEnd) && requestedEnd < latestDate ? requestedEnd : latestDate
  const start = new Date(`${endDate}T00:00:00Z`)
  const requestedStart = req.query?.startDate
  if (validDate(requestedStart) && requestedStart <= endDate) {
    const earliestAllowed = new Date(start)
    earliestAllowed.setUTCDate(earliestAllowed.getUTCDate() - 729)
    if (requestedStart >= isoDate(earliestAllowed)) return { startDate: requestedStart, endDate }
  }
  start.setUTCDate(start.getUTCDate() - 29)
  return { startDate: isoDate(start), endDate }
}

async function googleJson(url, token, options = {}) {
  if (token === 'figueira_gateway') {
    const base = process.env.FIGUEIRA_INTEGRATIONS_API_URL?.replace(/\/$/, '')
    const key = process.env.FIGUEIRA_INTEGRATIONS_API_KEY
    if (!base || !key) throw new Error('Integração Figueira indisponível.')
    const body = JSON.parse(options.body || '{}')
    const query = new URLSearchParams()
    const start = body.dateRanges?.[0]?.startDate || body.startDate
    const end = body.dateRanges?.[0]?.endDate || body.endDate
    if(start) query.set('start_date', start)
    if(end) query.set('end_date', end)
    let route
    let dims = []
    let metrics = []
    if(url.includes('analyticsdata.googleapis.com')) {
      route = '/v1/ga4/report'
      query.set('property_id', GA4_PROPERTY_ID)
      dims = (body.dimensions || []).map(d => d.name)
      metrics = (body.metrics || []).map(m => m.name)
      query.set('dimensions',dims.join(','))
      query.set('metrics',metrics.join(','))
    } else if (url.includes('searchAnalytics/query')) {
      route = '/v1/search-console/queries'
      query.set('site_url',SITE_URL)
      dims = body.dimensions || []
      query.set('dimensions', dims.length ? dims.join(',') : 'none')
      query.set('limit',String(Math.min(body.rowLimit || 25, 500)))
    } else throw new Error('Rota Google não suportada pelo Gateway.')
    const response = await fetch(base + route + '?' + query.toString(), {
      headers: { Authorization: 'Bearer ' + key },
      signal: AbortSignal.timeout(25000),
    })
    if (!response.ok) throw new Error('Figueira Gateway retornou HTTP ' + response.status)
    const envelope = await response.json()
    const data = envelope.data
    if(!data || typeof data !== 'object' || typeof data.message === 'string' && /^❌/.test(data.message))
      throw new Error('Relatório indisponível no Gateway.')
    if(route === '/v1/ga4/report') return {
      rows: (data.rows || []).map(row=>({
        dimensionValues:dims.map(k=>({value:String(row[k] || '')})),
        metricValues:metrics.map(k=>({value:String(row[k] || 0)})),
      }))
    }
    return {rows:(data.rows || []).map(row=>({
      keys:dims.map(k=>String(row[k] || '')),
      clicks:Number(row.clicks || 0),
      impressions:Number(row.impressions || 0),
      ctr:Number(row.ctr_pct || 0)/100,
      position:Number(row.position || 0)
    }))}
  }
  const response = await fetch(url, {
    ...options,
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json', ...(options.headers || {}) },
  })
  const payload = await response.json()
  if (!response.ok) throw new Error(payload?.error?.message || `Google API respondeu HTTP ${response.status}.`)
  return payload
}

async function searchAnalytics(token, window, dimensions, limit = 25) {
  const payload = await googleJson('https://searchconsole.googleapis.com/webmasters/v3/sites/' + encodeURIComponent(SITE_URL) + '/searchAnalytics/query', token, {
    method: 'POST',
    body: JSON.stringify({ ...window, dimensions, rowLimit: limit, type: 'web' }),
  })
  return (payload.rows || []).map(row => ({
    key: row.keys?.[0] || '',
    clicks: Number(row.clicks || 0),
    impressions: Number(row.impressions || 0),
    ctr: Number(row.ctr || 0),
    position: Number(row.position || 0),
  }))
}

async function ga4Report(token, window, dimensions = []) {
  const metrics = ['sessions', 'totalUsers', 'screenPageViews', 'engagedSessions', 'keyEvents', 'newUsers', 'averageSessionDuration']
  const payload = await googleJson(`https://analyticsdata.googleapis.com/v1beta/properties/${encodeURIComponent(GA4_PROPERTY_ID)}:runReport`, token, {
    method: 'POST',
    body: JSON.stringify({
      dateRanges: [{ startDate: window.startDate, endDate: window.endDate }],
      dimensions: dimensions.map(name => ({ name })),
      metrics: metrics.map(name => ({ name })),
      limit: 400,
      orderBys: dimensions.length
        ? ['date', 'yearMonth'].includes(dimensions[0])
          ? [{ dimension: { dimensionName: dimensions[0] } }]
          : [{ metric: { metricName: dimensions[0] === 'pagePath' ? 'screenPageViews' : 'sessions' }, desc: true }]
        : [],
    }),
  })
  const toRow = row => ({
    key: row.dimensionValues?.[0]?.value || 'Total',
    secondaryKey: row.dimensionValues?.[1]?.value || '',
    sessions: Number(row.metricValues?.[0]?.value || 0),
    users: Number(row.metricValues?.[1]?.value || 0),
    pageViews: Number(row.metricValues?.[2]?.value || 0),
    engagedSessions: Number(row.metricValues?.[3]?.value || 0),
    keyEvents: Number(row.metricValues?.[4]?.value || 0),
    newUsers: Number(row.metricValues?.[5]?.value || 0),
    avgSessionDuration: Number(row.metricValues?.[6]?.value || 0),
  })
  return { total: toRow(payload.rows?.[0] || {}), rows: (payload.rows || []).map(toRow) }
}

async function sourceCall(fn) {
  try { return { status: 'available', data: await fn() } }
  catch (error) { return { status: 'unavailable', error: error.message || 'Falha na consulta.' } }
}

async function adsReport(window) {
  const customerId = adsCustomerId()
  const query = "SELECT campaign.id, campaign.name, campaign.status, metrics.impressions, metrics.clicks, metrics.cost_micros, metrics.conversions FROM campaign WHERE segments.date BETWEEN '" + window.startDate + "' AND '" + window.endDate + "' AND campaign.status != 'REMOVED' ORDER BY metrics.impressions DESC LIMIT 50"
  const campaigns = await runAdsQuery(query)
  const rows = campaigns.map(row => ({
    key: row.campaign?.name || String(row.campaign?.id || ''),
    status: row.campaign?.status || '',
    impressions: Number(row.metrics?.impressions || 0),
    clicks: Number(row.metrics?.clicks || 0),
    cost: Number(row.metrics?.costMicros || 0) / 1000000,
    conversions: Number(row.metrics?.conversions || 0),
  }))
  const totals = rows.reduce((sum, row) => ({
    impressions: sum.impressions + row.impressions,
    clicks: sum.clicks + row.clicks,
    cost: sum.cost + row.cost,
    conversions: sum.conversions + row.conversions,
  }), { impressions: 0, clicks: 0, cost: 0, conversions: 0 })
  return { customerId, rows, totals }
}

const CACHE_CLIENT_ID = '0b88061b-676d-48fb-846a-2483b0cf8284'
const CACHE_PROJECT_ID = '6bf62bce-b7ff-46f1-84e9-07c54689a8e4'

// Sempre consulta o histórico verificado no Supabase ANTES das APIs Google.
// Não transforma erros HTTP 400/403 em métricas zeradas.
const BACKING_SOURCES = new Set(['ga4','search_console','google_ads'])
const matchesSource = (source, data) => {
  if (!data || typeof data !== 'object') return false
  if (source === 'search_console') return data.status === 'available' && data.siteUrl === SITE_URL && Array.isArray(data.daily) && data.totals
  if (source === 'ga4') return data.ga4?.status === 'available' && data.ga4?.total && Array.isArray(data.dailyTraffic)
  if (source === 'google_ads') return Array.isArray(data.rows) && data.totals
  return false
}
async function getStoredSnapshot(source, window, authorization = '', allowOlder = true) {
  if (!BACKING_SOURCES.has(source)) return null
  const base=supabaseUrl().replace(/\/$/,'')
  const apikey=supabaseKey()
  const userToken=String(authorization||'').replace(/^Bearer\s+/i,'').trim()
  const serviceKey=supabaseServiceKey()
  const key=serviceKey||apikey
  const bearer=serviceKey||userToken
  if(!base||!key||!bearer)return null
  const params=new URLSearchParams({
    select:'metrics,status,generated_at,period_start,period_end',
    client_id:'eq.'+CACHE_CLIENT_ID,
    project_id:'eq.'+CACHE_PROJECT_ID,
    source:'eq.'+source,
    status:'eq.available',
    order:'generated_at.desc',
    limit:'100',
  })
  try{
    const response=await fetch(base+'/rest/v1/analytics_snapshots?'+params,{
      headers:{apikey:key,Authorization:'Bearer '+bearer},
      signal:AbortSignal.timeout(6500),
    })
    if(!response.ok)return null
    const all=await response.json()
    const valid=all.filter(row=>matchesSource(source,row.metrics))
    const exact=valid.find(row=>row.period_start===window.startDate&&row.period_end===window.endDate)
    const row=exact||(allowOlder?valid[0]:null)
    if(!row)return null
    return {status:'available',data:row.metrics,cached:true,stale:!exact,
      actualWindow:{startDate:row.period_start,endDate:row.period_end},
      generatedAt:row.generated_at}
  }catch{return null}
}
async function writeStoredSnapshot(source,window,data,authorization='') {
  if(!matchesSource(source,data))return false
  const base=supabaseUrl().replace(/\/$/,'')
  const apikey=supabaseKey()
  const userToken=String(authorization||'').replace(/^Bearer\s+/i,'').trim()
  const serviceKey=supabaseServiceKey()
  const key=serviceKey||apikey,bearer=serviceKey||userToken
  if(!base||!key||!bearer)return false
  try{
    const response=await fetch(base+'/rest/v1/analytics_snapshots',{
      method:'POST',
      headers:{apikey:key,Authorization:'Bearer '+bearer,'Content-Type':'application/json',Prefer:'return=minimal'},
      body:JSON.stringify({
        client_id:CACHE_CLIENT_ID,project_id:CACHE_PROJECT_ID,
        source,period_start:window.startDate,period_end:window.endDate,
        status:'available',metrics:data,dimensions:{},insights:[],generated_at:new Date().toISOString(),
      }),
      signal:AbortSignal.timeout(6500),
    })
    return response.ok
  }catch{return false}
}
async function cachedSource(source,window,loader,force=false,authorization='') {
  const stored=await getStoredSnapshot(source,window,authorization,true)
  // Visualização sempre lê o banco; o cron ou o botão Atualizar tentam sincronizar.
  if(stored&&!force)return stored
  const fresh=await sourceCall(loader)
  if(fresh.status==='available'&&matchesSource(source,fresh.data)){
    await writeStoredSnapshot(source,window,fresh.data,authorization)
    return fresh
  }
  // Em uma falha de sincronização, mantém o último registro verificado.
  if(stored)return {...stored,syncError:fresh.error||'Coleta de dados indisponível'}
  return {status:'unavailable',error:fresh.error||'Sem coleta disponível no banco'}
}


// Em caso de falha temporária do Gateway, recupera a última consulta real
// permitida ao próprio usuário. Nunca confundir esse histórico com dados atuais.
async function lastSuccessfulSearchSnapshot(authorization) {
  const base = supabaseUrl().replace(/\/$/, '')
  const key = supabaseKey()
  const token = String(authorization || '').replace(/^Bearer\s+/i, '').trim()
  if (!base || !key || !token) return null
  const params = new URLSearchParams({
    select: 'metrics,period_start,period_end,generated_at',
    client_id: 'eq.' + CACHE_CLIENT_ID,
    project_id: 'eq.' + CACHE_PROJECT_ID,
    source: 'eq.search_console',
    status: 'eq.available',
    order: 'generated_at.desc',
    limit: '40',
  })
  try {
    const response = await fetch(base + '/rest/v1/analytics_snapshots?' + params, {
      headers: { apikey: key, Authorization: 'Bearer ' + token },
      signal: AbortSignal.timeout(6500),
    })
    if (!response.ok) return null
    const rows = await response.json()
    const saved = rows.find(row => row.metrics?.status === 'available' && row.metrics?.siteUrl === SITE_URL && row.metrics?.totals)
    if (!saved) return null
    return {
      status: 'stale',
      data: saved.metrics,
      actualWindow: { startDate: saved.period_start, endDate: saved.period_end },
      generatedAt: saved.generated_at,
    }
  } catch {
    return null
  }
}

async function loadGa4(token, window) {
  const calls = await Promise.all([
    sourceCall(() => ga4Report(token, window)),
    sourceCall(() => ga4Report(token, window, ['sessionDefaultChannelGroup'])),
    sourceCall(() => ga4Report(token, window, ['yearMonth'])),
    sourceCall(() => ga4Report(token, window, ['yearMonth', 'sessionDefaultChannelGroup'])),
    sourceCall(() => ga4Report(token, window, ['date'])),
    sourceCall(() => ga4Report(token, window, ['pagePath'])),
    sourceCall(() => ga4Report(token, window, ['sessionSource'])),
  ])
  const [ga4, channels, monthlyTraffic, monthlyOrganic, dailyTraffic, pages, sources] = calls
  if ([ga4, channels, monthlyTraffic].every(item => item.status === 'unavailable')) {
    throw new Error('Google Analytics indisponível: ' + (ga4.error || channels.error || monthlyTraffic.error || 'falha ao consultar o Google.'))
  }
  return {
    ga4: ga4.status === 'available' ? { status: 'available', ...ga4.data } : ga4,
    channels: channels.status === 'available' ? channels.data.rows : [],
    dailyTraffic: dailyTraffic.status === 'available' ? dailyTraffic.data.rows : [],
    pages: pages.status === 'available' ? pages.data.rows : [],
    sources: sources.status === 'available' ? sources.data.rows : [],
    monthlyTraffic: monthlyTraffic.status === 'available'
      ? monthlyTraffic.data.rows.map(row => ({
          ...row,
          organicSessions: monthlyOrganic.status === 'available'
            ? Number(monthlyOrganic.data.rows.find(item => item.key === row.key && /organic search/i.test(item.secondaryKey))?.sessions || 0)
            : null,
        }))
      : [],
    error: [ga4, channels, monthlyTraffic].find(item => item.status === 'unavailable')?.error || null,
  }
}

async function loadSearch(token, window) {
  // O Gateway recusa a dimensão artificial "none". Para o total real da
  // propriedade URL, agregamos todos os dias retornados no mesmo período.
  // Isso torna KPIs e gráfico diário matematicamente consistentes.
  const [queries, pages, daily] = await Promise.all([
    sourceCall(() => searchAnalytics(token, window, ['query'], 250)),
    sourceCall(() => searchAnalytics(token, window, ['page'], 250)),
    sourceCall(() => searchAnalytics(token, window, ['date'], 500)),
  ])
  if (daily.status === 'unavailable' && queries.status === 'unavailable' && pages.status === 'unavailable') {
    throw new Error('Search Console indisponível: ' + (daily.error || queries.error || pages.error || 'falha de conexão'))
  }
  const dates = daily.status === 'available' ? daily.data : []
  const impressions = dates.reduce((n, x) => n + Number(x.impressions || 0), 0)
  const clicks = dates.reduce((n, x) => n + Number(x.clicks || 0), 0)
  const weightedPosition = dates.reduce((n, x) => n + Number(x.position || 0) * Number(x.impressions || 0), 0)
  return {
    status: 'available',
    siteUrl: SITE_URL,
    totals: daily.status === 'available' ? {
      clicks, impressions, ctr: impressions ? clicks / impressions : 0,
      position: impressions ? weightedPosition / impressions : 0,
    } : null,
    queries: queries.status === 'available' ? queries.data : [],
    pages: pages.status === 'available' ? pages.data : [],
    daily: dates,
    totalsError: daily.error || null,
    queryError: queries.error || null,
    pageError: pages.error || null,
  }
}

export default async function handler(req, res) {
  if (handleConsultCors(req, res)) return
  if (req.method !== 'GET') return sendJson(res, 405, { error: 'Método não permitido.' })
  try {
    const source = String(req.query?.source || 'overview').toLowerCase()
    const isCron = source === 'sync'
    if (isCron) {
      const expected = process.env.CRON_SECRET
      const supplied = (req.headers.authorization || '').replace(/^Bearer\s+/i, '')
      if (!expected || supplied !== expected) return sendJson(res, 401, { error: 'Não autorizado.' })
    } else {
      await requireConsultReader(req)
    }
    const window = reportWindow(req)
    const tokenResult = await sourceCall(() => getGoogleAccessToken({ gatewayAllowed: true }))
    const token = tokenResult.data
    const requested = isCron ? ['ga4', 'search', 'ads'] : ['overview', 'insights'].includes(source) ? ['ga4', 'search', 'ads'] : [source]
    if (requested.some(item => !['ga4', 'search', 'ads'].includes(item))) return sendJson(res, 400, { error: 'Fonte de relatório inválida.' })
    const [ga4Result, initialSearchResult, adsResult] = await Promise.all([
      requested.includes('ga4')
        ? token ? cachedSource('ga4', window, () => loadGa4(token, window), isCron || req.query?.refresh === '1', isCron ? '' : req.headers.authorization) : Promise.resolve({ status: 'unavailable', error: tokenResult.error })
        : Promise.resolve(null),
      requested.includes('search')
        ? token ? cachedSource('search_console', window, () => loadSearch(token, window), isCron || req.query?.refresh === '1', isCron ? '' : req.headers.authorization) : Promise.resolve({ status: 'unavailable', error: tokenResult.error })
        : Promise.resolve(null),
      requested.includes('ads')
        ? cachedSource('google_ads', window, () => adsReport(window), isCron || req.query?.refresh === '1', isCron ? '' : req.headers.authorization)
        : Promise.resolve(null),
    ])
    let searchResult = initialSearchResult
    if (!isCron && requested.includes('search') && searchResult?.status === 'unavailable') {
      const fallback = await lastSuccessfulSearchSnapshot(req.headers.authorization)
      if (fallback) searchResult = { ...fallback, error: searchResult.error }
    }
    if (isCron) return sendJson(res, 200, { ok: true, window, sources: { ga4: ga4Result?.status, searchConsole: searchResult?.status, ads: adsResult?.status }, generatedAt: new Date().toISOString() })
    const ga4 = ga4Result?.status === 'available' ? { status: 'available', ...ga4Result.data.ga4, ...(ga4Result.stale ? { historicalWindow: ga4Result.actualWindow } : {}) } : ga4Result || null
    const channels = ga4Result?.status === 'available' ? ga4Result.data.channels : []
    const dailyTraffic = ga4Result?.status === 'available' ? ga4Result.data.dailyTraffic : []
    const pages = ga4Result?.status === 'available' ? ga4Result.data.pages : []
    const sources = ga4Result?.status === 'available' ? ga4Result.data.sources : []
    const monthlyTraffic = ga4Result?.status === 'available' ? ga4Result.data.monthlyTraffic : []
    const searchConsole = searchResult?.status === 'available' ? { ...searchResult.data, ...(searchResult.stale ? { historicalWindow: searchResult.actualWindow } : {}) } : searchResult?.status === 'stale' ? { ...searchResult.data, status: 'stale', actualWindow: searchResult.actualWindow, historicalGeneratedAt: searchResult.generatedAt, liveError: searchResult.error } : searchResult ? { status: 'unavailable', totals: null, queries: [], pages: [], daily: [], totalsError: searchResult.error, queryError: searchResult.error, pageError: searchResult.error } : null
    const ads = adsResult?.status === 'available'
      ? { status: 'available', ...adsResult.data, message: adsResult.data.rows.length ? null : 'Conta Figueira consultada; não há campanhas com dados no período selecionado.' }
      : adsResult ? { status: 'unavailable', customerId: adsCustomerId(), message: adsResult.error } : null
    return sendJson(res, 200, {
      generatedAt: new Date().toISOString(),
      cached: Boolean(ga4Result?.cached || searchResult?.cached),
      historicalSources: {ga4:ga4Result?.stale?ga4Result.actualWindow:null,searchConsole:searchResult?.stale?searchResult.actualWindow:null,ads:adsResult?.stale?adsResult.actualWindow:null},
      syncErrors:{ga4:ga4Result?.syncError||null,searchConsole:searchResult?.syncError||null,ads:adsResult?.syncError||null},
      window,
      ga4,
      channels,
      dailyTraffic,
      pages,
      sources,
      monthlyTraffic,
      monthlyTrafficError: ga4Result?.error || null,
      searchConsole,
      ads,
    })
  } catch (error) {
    return handleError(res, error)
  }
}
