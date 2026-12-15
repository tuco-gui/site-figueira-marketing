import { SITE } from './site-config.js'
import { handleError, sendJson, handleConsultCors } from './_lib/auth.js'
import { requireWriter, requestOpenAI } from './generate-article.js'
export default async function handler(req,res) {
  if (handleConsultCors(req, res)) return
  if (req.method!=='POST') return sendJson(res,405,{error:'Método não permitido.'})
  try {
    await requireWriter(req)
    const title=String(req.body?.title||'').trim().slice(0,180)
    const content=String(req.body?.content_markdown||'').trim().slice(0,30000)
    const instruction=String(req.body?.instruction||'').trim().slice(0,1000)
    if(!title||content.length<100||instruction.length<5) return sendJson(res,422,{error:'Informe um título, conteúdo e o ajuste solicitado.'})
    const prompt=[
      'Você é um revisor de artigos da ' + SITE.name + ', Brasil.',
      'O artigo está sob revisão humana. Siga somente as instruções do revisor, preserve o restante, não invente legislação, estatísticas, fontes ou serviços.',
      'Mantenha conteúdo em Markdown, subtítulos H2/H3, listas e os links já existentes. Não publique.',
      'Instrução do revisor: '+instruction,
      'Título: '+title,
      'Resumo: '+String(req.body?.excerpt||'').slice(0,700),
      'Introdução SEO: '+String(req.body?.seo_intro||'').slice(0,600),
      'Conteúdo original: '+content,
      'Responda APENAS JSON válido com title, excerpt, seo_intro e content_markdown.'
    ].join('\n\n')
    const raw=String(await requestOpenAI(prompt))
    let article
    try{article=JSON.parse(raw.slice(raw.indexOf('{'),raw.lastIndexOf('}')+1))}
    catch{throw Object.assign(new Error('Resposta da OpenAI inválida; texto original preservado.'),{status:502})}
    if(!article?.content_markdown||String(article.content_markdown).length<100)throw Object.assign(new Error('Revisão incompleta; texto original preservado.'),{status:502})
    return sendJson(res,200,{title:String(article.title||title).slice(0,180),excerpt:String(article.excerpt||'').slice(0,700),seo_intro:String(article.seo_intro||'').slice(0,600),content_markdown:String(article.content_markdown).slice(0,30000)})
  }catch(error){return handleError(res,error)}
}