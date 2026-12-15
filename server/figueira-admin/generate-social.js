import { SITE } from './site-config.js'
import { handleError, sendJson, handleConsultCors } from './_lib/auth.js'
import { requireWriter, requestOpenAI } from './generate-article.js'

const allowed = SITE.topics

export default async function handler(req, res) {
  if (handleConsultCors(req, res)) return
  if (req.method !== 'POST') return sendJson(res, 405, { error: 'Método não permitido.' })
  try {
    await requireWriter(req)
    const theme = String(req.body?.theme || '').trim().slice(0, 280)
    if (!theme || !allowed.test(theme)) return sendJson(res, 422, { error: 'Informe um tema relacionado à Figueira (marketing, vendas, growth, mídia paga, CRM, automação ou IA para negócios).' })
    const count = Math.max(1, Math.min(8, Number(req.body?.slideCount) || 1))
    const article = String(req.body?.article || '').trim().slice(0, 400)
    const provider = 'openai'
    const prompt = [
      'Você cria carrosséis educativos para a ' + SITE.name + ' no Brasil.',
      'Tema: ' + theme,
      'Artigo vinculado: ' + (article || 'não informado'),
      'Crie EXATAMENTE ' + count + ' slides para Instagram em português brasileiro. Retorne SOMENTE JSON com slides (array de headline, tag, cta, image_prompt) e caption.',
      'headline: 2 a 6 palavras impactantes e objetivas, tag: 3 a 10 palavras de apoio, cta: convite curto para ler o blog ou falar com a Figueira.',
      'image_prompt: em inglês, descrição fotográfica realista de ambiente profissional brasileiro de escritório, reunião de negócios, equipe comercial ou análise de resultados; iluminação natural, composição limpa, sem textos, logos, marcas, pessoas identificáveis ou marcas d’água.',
      'caption: 2 a 5 frases com chamadas e hashtags relevantes, sem inventar estatísticas, promessas de resultado, citações de leis ou promessas de serviço não confirmadas.',
      'O material é um rascunho para revisão técnica humana. Não solicite publicação.'
    ].join('\n')
    const raw = await requestOpenAI(prompt)
    let data
    try {
      const text = String(raw || '')
      data = JSON.parse(text.slice(text.indexOf('{'), text.lastIndexOf('}') + 1))
    } catch { throw Object.assign(new Error('A IA retornou um formato inválido. Tente novamente.'), { status: 502 }) }
    if (!Array.isArray(data.slides) || data.slides.length !== count) throw Object.assign(new Error('Quantidade de slides inesperada. Tente novamente.'), { status: 502 })
    const slides = data.slides.map(s => ({
      headline: String(s.headline || '').slice(0, 120),
      tag: String(s.tag || '').slice(0, 160),
      cta: String(s.cta || 'Leia no blog da Figueira').slice(0, 120),
      image_prompt: String(s.image_prompt || '').slice(0, 700),
      image_url: '',
    }))
    return sendJson(res, 200, { slides, caption: String(data.caption || '').slice(0, 3000), provider, note: 'Conteúdo criado como rascunho. Revise antes de utilizar.' })
  } catch (error) { return handleError(res, error) }
}
