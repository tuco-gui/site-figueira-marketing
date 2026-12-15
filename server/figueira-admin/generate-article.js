import { SITE, supabaseUrl, supabaseKey } from './site-config.js'
import { requestAIText } from './_lib/ai.js'
import { handleError, requireConsultReader, sendJson, handleConsultCors } from './_lib/auth.js'
import { ensureSeo } from './_lib/seo.js'
import { loadTrustedSources, fetchSourceNotes, sourcesPrompt, enforceSources } from './_lib/sources.js'

const CLIENT_ID = SITE.clientId
const allowedTopics = SITE.topics

export async function requireWriter(req) {
  const user = await requireConsultReader(req)
  const base = supabaseUrl()
  const key = supabaseKey()
  const headers = { apikey: key, Authorization: req.headers.authorization }
  const [p, m] = await Promise.all([
    fetch(base + '/rest/v1/profiles?id=eq.' + encodeURIComponent(user.id) + '&select=platform_role,is_active', { headers }),
    fetch(base + '/rest/v1/client_users?user_id=eq.' + encodeURIComponent(user.id) + '&client_id=eq.' + CLIENT_ID + '&is_active=eq.true&select=role', { headers }),
  ])
  if (!p.ok || !m.ok) throw Object.assign(new Error('Não foi possível validar a permissão para gerar artigos.'), { status: 403 })
  const [profiles, memberships] = await Promise.all([p.json(), m.json()])
  const role = memberships[0]?.role
  const writer = profiles[0]?.is_active !== false && (['admin', 'staff'].includes(profiles[0]?.platform_role) || ['owner', 'manager'].includes(role))
  if (!writer) throw Object.assign(new Error('Seu usuário não tem permissão para gerar artigos.'), { status: 403 })
}

export const SEO_RULES = 'REGRAS DE SEO (obrigatórias): defina uma palavra-chave principal (primeiro item de keywords) e use-a no title, no seo_title, na seo_description (máx. 155 caracteres), no slug, no primeiro parágrafo e em pelo menos um H2. Use 4 a 6 seções H2 (e H3 quando fizer sentido), parágrafos curtos, seo_title com no máximo 60 caracteres, keywords com 5 a 8 itens, tags com 3 a 6 itens, seo_intro de 2 frases, og_title e og_description coerentes com o título e a descrição. Termine com um CTA discreto para falar com a Figueira.'

export const EDITORIAL_RULES = [
  'REGRAS DE FONTE E DADOS (obrigatórias): nunca invente número, estatística, estudo, pesquisa, lei, norma, prazo, preço, resultado de cliente ou citação. Use um dado numérico SOMENTE se ele constar no briefing/fonte fornecidos; caso contrário, descreva o tema em termos qualitativos e recomende conferir a fonte oficial atualizada. Não prometa resultado, faturamento ou ranqueamento.',
  'FONTES COM LINK: termine o artigo com a seção "## Fontes oficiais" listando, em Markdown, apenas links https que vieram no briefing (campo de fonte) ou páginas institucionais de fontes oficiais (' + SITE.officialPortals + ') em nível de portal. Formato: - [Nome da fonte ou documento](https://...). Nunca invente URL de documento específico. Se não houver fonte fornecida, liste só os portais oficiais e diga que a conferência do conteúdo vigente deve ser feita neles.',
].join('\n\n')

export async function listExistingTitles(req) {
  try {
    const base = supabaseUrl()
    const key = supabaseKey()
    const response = await fetch(base + '/rest/v1/site_posts?client_id=eq.' + CLIENT_ID + '&select=title,slug&limit=500', { headers: { apikey: key, Authorization: req.headers.authorization } })
    if (!response.ok) return []
    return (await response.json()).map(row => row.title).filter(Boolean)
  } catch { return [] }
}

const norm = value => String(value || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim()
const STOPWORDS = new Set(['de','da','do','das','dos','e','em','para','com','na','no','a','o','as','os','por','um','uma','que','ao'])
const words = value => new Set(norm(value).split(' ').filter(w => w.length > 2 && !STOPWORDS.has(w)))

// Assunto central: se dois títulos têm o mesmo assunto e mais 2 palavras em comum, é o mesmo tema reescrito.
const CORE_TERMS = SITE.coreTerms

export function findSimilarTitle(title, existing = []) {
  const a = words(title)
  if (a.size < 2) return null
  for (const other of existing) {
    const b = words(other)
    const common = [...a].filter(w => b.has(w))
    if (common.length / Math.min(a.size, b.size) >= 0.7) return other
    if (common.length >= 3 && common.some(w => CORE_TERMS.includes(w))) return other
  }
  return null
}

export const MIN_WORDS = 650
export const countWords = markdown => (String(markdown || '').match(/[\p{L}\p{N}]+/gu) || []).length

// A IA costuma entregar menos do que o pedido: se ficou curto, pede uma única expansão e só troca se melhorar.
export async function expandIfShort(article, prompt, parse) {
  const before = countWords(article.content_markdown)
  if (before >= MIN_WORDS) return article
  try {
    const raw = await requestOpenAI([
      prompt,
      'O rascunho abaixo ficou com ' + before + ' palavras, curto demais. Reescreva e EXPANDA o artigo para 750 a 950 palavras, aprofundando cada seção com explicações práticas, SEM inventar normas, números, estudos ou links. Mantenha as regras de fonte e a seção "## Fontes oficiais" no final, o mesmo tema e o mesmo formato JSON.',
      'RASCUNHO: ' + JSON.stringify(article),
    ].join('\n\n'))
    const bigger = parse(raw)
    return countWords(bigger.content_markdown) > before ? { ...article, ...bigger } : article
  } catch { return article }
}

function promptFor(insight, existingTitles = [], sourcesBlock = '') {
  return [
    'Você é o motor editorial da ' + SITE.name + ', ' + SITE.company + '. Contexto da marca: ' + SITE.editorialBrief,
    'Escreva em português brasileiro um artigo informativo, preciso e original SOMENTE sobre esse nicho: ' + SITE.nicheLabel + '.',
    'O insight de origem é: ' + insight.title,
    'Resumo/fonte/contexto: ' + [insight.excerpt, insight.source_url, insight.context].filter(Boolean).join(' | '),
    'Palavras-chave fornecidas: ' + (Array.isArray(insight.keywords) ? insight.keywords.join(', ') : ''),
    'Não mude para assuntos fora do nicho. Não invente estatísticas, estudos, leis, datas, citações ou URLs. Se a fonte não sustentar um dado, não o afirme. Não dê promessas de resultado. Não reproduza texto da fonte. O artigo será revisado por humanos.',
    'Crie um artigo útil com 750 a 950 palavras (nunca menos de 650), título claro, introdução e subtítulos Markdown (não use H1), orientação prática moderada e conclusão. Não alegue que a Figueira oferece um serviço que não esteja no briefing. Não publique nem diga que está publicado.',
    EDITORIAL_RULES,
    sourcesBlock,
    SEO_RULES,
    existingTitles.length ? 'TEMAS JÁ EXISTENTES NO BLOG (não repita nem reescreva o mesmo assunto; escolha um ângulo claramente diferente): ' + existingTitles.slice(0, 200).join(' | ') : '',
    'Responda APENAS JSON válido com estas chaves: title, slug, excerpt, seo_intro, content_markdown, seo_title, seo_description, keywords (array), tags (array), category. seo_title até 60 caracteres e seo_description até 160. Use uma destas categorias: Growth Marketing, SEO e Sites, Mídia Paga, CRM e Vendas, Automação e IA, Dados e BI, Gestão e Propósito.'
  ].filter(Boolean).join('\n\n')
}

export async function requestOpenAI(prompt) {
  return requestAIText(prompt)
}

function cleanSlug(value, fallback) {
  const slug = String(value || fallback || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 110)
  return slug || 'artigo-figueira'
}

export default async function handler(req, res) {
  if (handleConsultCors(req, res)) return
  if (req.method !== 'POST') return sendJson(res, 405, { error: 'Método não permitido.' })
  try {
    await requireWriter(req)
    const provider = 'openai'
    const insight = req.body?.insight || {}
    const title = String(insight.title || '').trim().slice(0, 300)
    if (!title || !allowedTopics.test([title, insight.category, ...(insight.keywords || [])].join(' '))) {
      return sendJson(res, 422, { error: 'O insight precisa estar relacionado a marketing, vendas, growth, mídia, CRM, automação, IA ou gestão de negócios da Figueira.' })
    }
    const existingTitles = await listExistingTitles(req)
    const similar = findSimilarTitle(title, existingTitles)
    if (similar) return sendJson(res, 409, { error: 'Já existe um artigo sobre esse tema: “' + similar + '”. Escolha outro assunto ou outro ângulo.' })
    const trusted = await loadTrustedSources(req, CLIENT_ID)
    const sourcesBlock = sourcesPrompt(trusted, trusted.length ? await fetchSourceNotes(trusted) : [])
    const prompt = promptFor({ ...insight, title }, existingTitles, sourcesBlock)
    const raw = await requestOpenAI(prompt)
    let article
    try { article = JSON.parse(String(raw || '').replace(/^\s*`{3}(?:json)?\s*/i, '').replace(/\s*`{3}\s*$/, '')) }
    catch { throw Object.assign(new Error('O provedor retornou um formato inesperado. Tente novamente.'), { status: 502 }) }
    if (!article.title || !article.content_markdown || !article.excerpt) throw Object.assign(new Error('O artigo gerado veio incompleto. Tente novamente.'), { status: 502 })
    article = await expandIfShort(article, prompt, text => JSON.parse(String(text || '').replace(/^\s*`{3}(?:json)?\s*/i, '').replace(/\s*`{3}\s*$/, '')))
    if (!allowedTopics.test([article.title, article.category, ...(article.keywords || [])].join(' '))) throw Object.assign(new Error('O tema gerado saiu do nicho da Figueira. Ajuste o insight e tente novamente.'), { status: 422 })
    const base = {
      title: String(article.title).slice(0, 180),
      slug: cleanSlug(article.slug, article.title),
      excerpt: String(article.excerpt).slice(0, 600),
      seo_intro: String(article.seo_intro || article.excerpt).slice(0, 1200),
      content_markdown: enforceSources(String(article.content_markdown), trusted).slice(0, 30000),
      seo_title: String(article.seo_title || article.title).slice(0, 60),
      seo_description: String(article.seo_description || article.excerpt).slice(0, 155),
      og_title: article.og_title,
      og_description: article.og_description,
      keywords: Array.isArray(article.keywords) ? article.keywords.slice(0, 15).map(String) : [],
      tags: Array.isArray(article.tags) ? article.tags.slice(0, 15).map(String) : [],
      category: String(article.category || SITE.defaultCategory).slice(0, 100),
    }
    const { article: finished, optimized } = await ensureSeo(base, requestOpenAI)
    finished.content_markdown = enforceSources(finished.content_markdown, trusted)
    return sendJson(res, 200, { article: finished, provider, seo: { score: finished.seo_score, optimized } })
  } catch (error) {
    return handleError(res, error)
  }
}
