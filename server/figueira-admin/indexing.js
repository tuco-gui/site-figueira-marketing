import { SITE } from './site-config.js'
import { handleError, requireConsultReader, sendJson, handleConsultCors } from './_lib/auth.js'
import { getGoogleAccessToken } from './_lib/googleOAuth.js'

const SITE_URL = SITE.searchConsoleDomain

async function inspectUrl(accessToken, url) {
  const response = await fetch('https://searchconsole.googleapis.com/v1/urlInspection/index:inspect', {
    method: 'POST',
    headers: { Authorization: `Bearer ${accessToken}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ inspectionUrl: url, siteUrl: SITE_URL, languageCode: 'pt-BR' }),
  })
  const result = await response.json()
  if (!response.ok) return { url, status: 'error', message: result?.error?.message || 'Não foi possível inspecionar esta URL.' }
  const status = result?.inspectionResult?.indexStatusResult || {}
  return {
    url,
    status: status.verdict || 'UNKNOWN',
    coverageState: status.coverageState || '',
    indexingState: status.indexingState || '',
    pageFetchState: status.pageFetchState || '',
    inspectedAt: new Date().toISOString(),
    lastCrawlTime: status.lastCrawlTime || null,
    sitemap: status.sitemap || [],
    googleCanonical: status.googleCanonical || '',
    userCanonical: status.userCanonical || '',
    inspectionUrl: result?.inspectionResult?.inspectionResultLink || '',
  }
}

async function sitemapUrls() {
  const queue = [SITE.origin + '/sitemap.xml', SITE.origin + '/blog-sitemap.xml']
  const visited = new Set()
  const found = new Set()
  const warnings = []
  while (queue.length && visited.size < 20 && found.size < 500) {
    const sitemapUrl = queue.shift()
    if (visited.has(sitemapUrl)) continue
    visited.add(sitemapUrl)
    try {
      const response = await fetch(sitemapUrl, { headers: { Accept: 'application/xml,text/xml' }, signal: AbortSignal.timeout(10000) })
      if (!response.ok) { warnings.push('Sitemap ' + response.status + ': ' + sitemapUrl); continue }
      const xml = await response.text()
      const locations = [...xml.matchAll(/<loc>\s*([\s\S]*?)\s*<\/loc>/gi)].map(match => match[1].trim().replace(/&amp;/g, '&'))
      for (const location of locations) {
        let parsed
        try { parsed = new URL(location) } catch { continue }
        if (parsed.protocol !== 'https:' || !SITE.hosts.includes(parsed.hostname)) continue
        if (/\.xml(?:$|\?)/i.test(parsed.pathname) && !visited.has(parsed.toString())) queue.push(parsed.toString())
        else found.add(parsed.toString())
        if (found.size >= 500) break
      }
    } catch (error) { warnings.push('Não foi possível ler ' + sitemapUrl + ': ' + error.message) }
  }
  return { urls: [...found].slice(0, 50), warnings }
}

export default async function handler(req, res) {
  if (handleConsultCors(req, res)) return
  if (req.method !== 'POST') return sendJson(res, 405, { error: 'Método não permitido.' })
  try {
    await requireConsultReader(req)
    const fromSitemaps = req.body?.fromSitemaps === true
    const sitemap = fromSitemaps ? await sitemapUrls() : null
    const urls = fromSitemaps ? sitemap.urls : [...new Set((Array.isArray(req.body?.urls) ? req.body.urls : []).map(value => String(value || '').trim()))]
    if (!urls.length || urls.length > 50) return sendJson(res, 400, { error: 'Envie de 1 a 50 URLs para inspeção.' })
    const invalid = urls.find(value => {
      try {
        const url = new URL(value)
        return url.protocol !== 'https:' || !SITE.hosts.includes(url.hostname)
      } catch { return true }
    })
    if (invalid) return sendJson(res, 400, { error: 'Só podem ser inspecionadas URLs HTTPS do domínio ' + SITE.hosts[0] + '.' })
    if (fromSitemaps) return sendJson(res, 200, { property: SITE_URL, urls, warnings: sitemap.warnings })
    const token = await getGoogleAccessToken()
    const results = []
    for (let index = 0; index < urls.length; index += 5) {
      const batch = await Promise.all(urls.slice(index, index + 5).map(url => inspectUrl(token, url)))
      results.push(...batch)
    }
    return sendJson(res, 200, { generatedAt: new Date().toISOString(), property: SITE_URL, results })
  } catch (error) {
    return handleError(res, error)
  }
}
