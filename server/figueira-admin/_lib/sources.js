import { SITE, supabaseUrl, supabaseKey } from '../site-config.js'
// Fontes confiáveis informadas pelo cliente: só domínios/URLs da lista entram na pesquisa e na seção "Fontes oficiais".
export const SOURCES_SLUG = '__config-fontes-confiaveis'
const DEFAULT_HOSTS = SITE.defaultSourceHosts
const BLOCKED = /^(localhost|.*\.local|.*\.internal)$/i

export function parseSourceList(input) {
  const lines = Array.isArray(input) ? input : String(input || '').split(/[\n,;]+/)
  const seen = new Set()
  const out = []
  for (const raw of lines) {
    const text = String(raw || '').trim()
    if (!text) continue
    let url
    try { url = new URL(/^https?:\/\//i.test(text) ? text : 'https://' + text) } catch { continue }
    const host = url.hostname.toLowerCase().replace(/^www\./, '')
    if (url.protocol !== 'https:' || !host.includes('.') || BLOCKED.test(host) || /^[\d.]+$/.test(host) || host.includes(':')) continue
    const hasPath = url.pathname.length > 1
    const entry = { host, url: hasPath ? url.origin + url.pathname + url.search : null }
    const key = entry.url || host
    if (seen.has(key)) continue
    seen.add(key)
    out.push(entry)
    if (out.length >= 30) break
  }
  return out
}

export async function loadTrustedSources(req, clientId) {
  try {
    const base = supabaseUrl()
    const key = supabaseKey()
    const response = await fetch(base + '/rest/v1/site_posts?client_id=eq.' + clientId + '&slug=eq.' + SOURCES_SLUG + '&select=metadata', { headers: { apikey: key, Authorization: req.headers.authorization } })
    if (!response.ok) return []
    const rows = await response.json()
    return parseSourceList(rows?.[0]?.metadata?.sources || [])
  } catch { return [] }
}

const hostAllowed = (host, sources) => {
  const h = String(host || '').toLowerCase().replace(/^www\./, '')
  return [...DEFAULT_HOSTS, ...sources.map(s => s.host)].some(allowed => h === allowed || h.endsWith('.' + allowed))
}

function plainText(html) {
  return String(html || '').replace(/<(script|style|nav|footer|header|noscript)[\s\S]*?<\/\1>/gi, ' ').replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&#?\w+;/g, ' ').replace(/\s+/g, ' ').trim()
}

// Lê só as páginas (URL completa) informadas, com limite de tempo e de tamanho; devolve um trecho curto como base de pesquisa.
export async function fetchSourceNotes(sources, max = 4) {
  const pages = sources.filter(s => s.url).slice(0, max)
  const notes = await Promise.all(pages.map(async source => {
    try {
      const response = await fetch(source.url, { redirect: 'error', headers: { 'User-Agent': SITE.userAgent, Accept: 'text/html' }, signal: AbortSignal.timeout(8000) })
      if (!response.ok || !/html|text/i.test(response.headers.get('content-type') || '')) return null
      const text = plainText((await response.text()).slice(0, 400000)).slice(0, 1500)
      return text.length > 200 ? { url: source.url, host: source.host, text } : null
    } catch { return null }
  }))
  return notes.filter(Boolean)
}

export function sourcesPrompt(sources, notes = []) {
  if (!sources.length) return ''
  return [
    'FONTES CONFIÁVEIS DA ' + SITE.short.toUpperCase() + ' (lista fechada, definida pelo cliente): ' + sources.map(s => s.url || s.host).join(' | ') + '.',
    'Use essas fontes como base de conhecimento e, na seção "## Fontes oficiais", cite SOMENTE links https destes domínios (ou os portais ' + SITE.officialPortals + '). Nunca cite outros sites. Não copie frases das fontes: reescreva com suas palavras e não afirme nada que elas não sustentem.',
    notes.length ? 'TRECHOS LIDOS DAS FONTES (apenas para entender o assunto; NÃO reproduza o texto):\n' + notes.map(n => '[' + n.url + '] ' + n.text).join('\n') : '',
  ].filter(Boolean).join('\n\n')
}

// Garantia no servidor: link fora da lista (e fora dos portais oficiais) não fica na seção "Fontes oficiais".
export function enforceSources(markdown, sources) {
  if (!sources.length) return markdown
  const text = String(markdown || '')
  const at = text.search(/^##\s+Fontes oficiais\s*$/im)
  if (at < 0) return text
  const head = text.slice(0, at)
  const section = text.slice(at)
  const kept = section.split('\n').filter(line => {
    const links = [...line.matchAll(/https?:\/\/[^\s)>\]]+/g)]
    return links.every(match => { try { return hostAllowed(new URL(match[0]).hostname, sources) } catch { return false } })
  })
  return head + kept.join('\n')
}
