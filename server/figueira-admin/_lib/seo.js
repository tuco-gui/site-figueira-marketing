import { SITE } from '../site-config.js'
// Nota de SEO do painel (mesmas regras de SitePostsAdmin.jsx) e acabamento automatico dos artigos gerados por IA.
export const SEO_MIN_SCORE = 80
export const DEFAULT_AUTHOR = SITE.defaultAuthor
export const DEFAULT_OG_IMAGE = SITE.ogImage

export function truncate(str, max) {
  const value = String(str || '').trim().replace(/\s+/g, ' ')
  if (value.length <= max) return value
  const last = value.slice(0, max + 1).lastIndexOf(' ')
  return value.slice(0, last >= max * 0.6 ? last : max).replace(/[,;:\s-]+$/, '')
}

export function seoScore(post) {
  const m = post.metadata || {}
  let score = 0
  if (post.seo_title && post.seo_title.length <= 60) score += 15
  if (post.seo_description && post.seo_description.length <= 155) score += 15
  if (post.slug) score += 10
  if ((m.keywords || []).length > 0) score += 10
  if (m.og_image || post.cover_url) score += 10
  if (m.og_title) score += 10
  if (m.og_description) score += 10
  if (post.author) score += 5
  if (m.seo_intro) score += 10
  if ((m.tags || []).length > 0) score += 5
  return score
}

const flat = value => String(value || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()

// Boas praticas alem da nota: palavra-chave no titulo/descricao, H2 suficientes, tamanho.
export function seoIssues(post) {
  const issues = []
  const md = String(post.content_markdown || '')
  const key = flat((post.keywords || [])[0] || '')
  if (key && !flat(post.seo_title).includes(key.split(' ')[0].slice(0, 6))) issues.push('palavra-chave principal fora do titulo SEO')
  if ((md.match(/^##\s+/gm) || []).length < 3) issues.push('menos de 3 secoes H2')
  if ((md.match(/[\p{L}\p{N}]+/gu) || []).length < 650) issues.push('artigo curto')
  return issues
}

// Completa so o que falta, sem sobrescrever o que a IA ja entregou. Devolve campos planos + metadata.
export function finishSeo(article) {
  const title = String(article.title || '').trim()
  const seoTitle = truncate(article.seo_title || title, 60)
  const seoDescription = truncate(article.seo_description || article.excerpt || title, 155)
  const keywords = (Array.isArray(article.keywords) ? article.keywords : []).map(x => truncate(x, 90)).filter(Boolean).slice(0, 15)
  const tags = (Array.isArray(article.tags) ? article.tags : []).map(x => truncate(x, 90)).filter(Boolean).slice(0, 15)
  const out = {
    ...article,
    seo_title: seoTitle,
    seo_description: seoDescription,
    keywords: keywords.length ? keywords : [truncate(title, 90)],
    tags: tags.length ? tags : (keywords.length ? keywords.slice(0, 3) : [truncate(title, 90)]),
    seo_intro: truncate(article.seo_intro || article.excerpt || seoDescription, 600),
    og_title: truncate(article.og_title || seoTitle, 90),
    og_description: truncate(article.og_description || seoDescription, 200),
    author: String(article.author || DEFAULT_AUTHOR),
    og_image: article.og_image || DEFAULT_OG_IMAGE,
  }
  out.seo_score = seoScore({ ...out, cover_url: article.cover_url, metadata: { keywords: out.keywords, tags: out.tags, seo_intro: out.seo_intro, og_title: out.og_title, og_description: out.og_description, og_image: out.og_image } })
  return out
}

// Se a nota ficar abaixo de 80 (ou houver problema de boas praticas), roda a otimizacao por IA antes de salvar.
export async function ensureSeo(article, requestOpenAI) {
  let out = finishSeo(article)
  if (out.seo_score >= SEO_MIN_SCORE && !seoIssues(out).length) return { article: out, optimized: false }
  try {
    const raw = await requestOpenAI([
      'Você é um editor SEO da ' + SITE.name + ', ' + SITE.company + '. Melhore o SEO do artigo e devolva APENAS JSON válido.',
      'Sem inventar normas, números, fontes ou serviços. Preserve o conteúdo e a seção "## Fontes oficiais".',
      'Regras: seo_title até 60 caracteres com a palavra-chave principal; seo_description até 155 caracteres com a palavra-chave; keywords (5-8); tags (3-6); seo_intro até 600; og_title; og_description; content_markdown com pelo menos 3 seções H2 (e H3 quando fizer sentido) e a palavra-chave principal na introdução.',
      'Título: ' + out.title,
      'Resumo: ' + String(out.excerpt || '').slice(0, 600),
      'Palavras-chave atuais: ' + out.keywords.join(', '),
      'Artigo (Markdown): ' + String(out.content_markdown || '').slice(0, 16000),
      'Retorne JSON: seo_title, seo_description, seo_intro, keywords, tags, og_title, og_description, content_markdown.',
    ].join('\n\n'))
    const text = String(raw)
    const parsed = JSON.parse(text.slice(text.indexOf('{'), text.lastIndexOf('}') + 1))
    const keepBody = String(parsed.content_markdown || '').length >= String(out.content_markdown || '').length * 0.9
    out = finishSeo({
      ...out,
      seo_title: parsed.seo_title || out.seo_title,
      seo_description: parsed.seo_description || out.seo_description,
      seo_intro: parsed.seo_intro || out.seo_intro,
      keywords: Array.isArray(parsed.keywords) && parsed.keywords.length ? parsed.keywords : out.keywords,
      tags: Array.isArray(parsed.tags) && parsed.tags.length ? parsed.tags : out.tags,
      og_title: parsed.og_title || out.og_title,
      og_description: parsed.og_description || out.og_description,
      content_markdown: keepBody && parsed.content_markdown ? String(parsed.content_markdown).slice(0, 30000) : out.content_markdown,
    })
    return { article: out, optimized: true }
  } catch {
    return { article: out, optimized: false }
  }
}
