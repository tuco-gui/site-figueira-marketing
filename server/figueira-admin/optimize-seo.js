import { SITE } from './site-config.js'
import { handleError, sendJson, handleConsultCors } from './_lib/auth.js'
import { requireWriter, requestOpenAI } from './generate-article.js'

function truncate(str, max) {
  const value = String(str || '').trim().replace(/\s+/g, ' ')
  if (value.length <= max) return value
  const last = value.slice(0, max + 1).lastIndexOf(' ')
  return value.slice(0, last >= max * 0.6 ? last : max).replace(/[,;:\s-]+$/, '')
}
function baseDraft(body) {
  const title = truncate(body.title, 180)
  const excerpt = String(body.excerpt || '').trim().slice(0, 750)
  const content = String(body.content_markdown || '').trim().slice(0, 30000)
  const metadata = body.metadata && typeof body.metadata === 'object' ? body.metadata : {}
  const words = Array.isArray(metadata.keywords) ? metadata.keywords : []
  const keywords = [...new Set(words.map(x => truncate(x, 90)).filter(Boolean))].slice(0, 15)
  const description = truncate(body.seo_description || excerpt || title, 155)
  const seoTitle = truncate(body.seo_title || title, 60)
  return {
    seo_title: seoTitle,
    seo_description: description,
    seo_intro: truncate(metadata.seo_intro || excerpt, 600),
    keywords,
    tags: [...new Set((Array.isArray(metadata.tags) ? metadata.tags : []).map(x => truncate(x, 90)).filter(Boolean))].slice(0, 15),
    og_title: truncate(metadata.og_title || title, 90),
    og_description: truncate(metadata.og_description || description, 200),
    content_markdown: content,
    observations: [
      ...(!description ? ['Escreva um resumo sobre o tema para criar uma meta descrição.'] : []),
      ...(content.split(/\s+/).length < 300 ? ['O artigo está curto. Amplie as explicações técnicas antes de publicar.'] : []),
      ...(!/^##\s+/m.test(content) ? ['Organize o artigo em seções usando subtítulos H2.'] : []),
    ],
  }
}
export default async function handler(req, res) {
  if (handleConsultCors(req, res)) return
  if(req.method !== 'POST')return sendJson(res,405,{error:'Método não permitido.'})
  try {
    await requireWriter(req)
    const body = req.body || {}
    const title = String(body.title || '').trim()
    if (!title || title.length > 180) return sendJson(res,422,{error:'Informe um título de até 180 caracteres.'})
    const fallback = baseDraft(body)
    const provider = 'openai'
    if (body.useAI === false) return sendJson(res,200,{suggestions:fallback,provider:'rules',note:'Otimização básica sem reescrever conteúdo.'})
    const prompt = [
      'Você é um editor SEO da ' + SITE.name + ', ' + SITE.company + '. Analise, melhore e devolva APENAS JSON válido.',
      'Sem inventar dados científicos, legislação, fontes, serviços ou referências. Não remova alertas técnicos. Não prometa tratamentos.',
      'Título: '+title,
      'Resumo: '+String(body.excerpt || '').slice(0,750),
      'Artigo original (Markdown): '+String(body.content_markdown || '').slice(0,16000),
      'Palavras-chave: '+fallback.keywords.join(', '),
      'Retorne JSON: seo_title (máximo 60 caracteres), seo_description (até 155), seo_intro (até 600), keywords (array até 15), tags (array até 15), og_title, og_description, observations (array de alertas), content_markdown (artigo revisado com H2 e informação original preservada).',
      'Nunca publique o conteúdo, apenas recomende uma versão para revisão humana.',
    ].join('\n\n')
    let raw
    try { raw=await requestOpenAI(prompt) }
    catch (error) {
      if(error.status===503) return sendJson(res,200,{suggestions:fallback,provider:'rules',note:'IA indisponível: realizada otimização básica, sem reescrever o artigo.'})
      throw error
    }
    let parsed
    try { const text=String(raw);parsed=JSON.parse(text.slice(text.indexOf('{'),text.lastIndexOf('}')+1)) }
    catch { throw Object.assign(new Error('A IA retornou um formato inválido.'),{status:502}) }
    const suggestions={
      ...fallback,
      seo_title:truncate(parsed.seo_title||fallback.seo_title,60),
      seo_description:truncate(parsed.seo_description||fallback.seo_description,155),
      seo_intro:truncate(parsed.seo_intro||fallback.seo_intro,600),
      keywords:Array.isArray(parsed.keywords)?parsed.keywords.slice(0,15).map(x=>truncate(x,90)):fallback.keywords,
      tags:Array.isArray(parsed.tags)?parsed.tags.slice(0,15).map(x=>truncate(x,90)):fallback.tags,
      og_title:truncate(parsed.og_title||fallback.og_title,90),
      og_description:truncate(parsed.og_description||fallback.og_description,200),
      observations:Array.isArray(parsed.observations)?parsed.observations.slice(0,8).map(x=>String(x).slice(0,240)):fallback.observations,
      content_markdown:String(parsed.content_markdown||fallback.content_markdown).slice(0,30000),
    }
    return sendJson(res,200,{suggestions,provider,note:'Sugestões geradas. Revise antes de salvar ou publicar.'})
  }catch(error){return handleError(res,error)}
}