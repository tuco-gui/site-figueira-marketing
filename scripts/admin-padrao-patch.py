#!/usr/bin/env python3
"""Aplica o TEMA Figueira sobre a copia do backend da Consult (server/figueira-admin).
Reexecutavel: parte sempre de uma copia limpa de ~/consult-cutover/site-consult/api/consult."""
import os, re, shutil, sys
SRC = os.path.expanduser('~/consult-cutover/site-consult/api/consult')
DST = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'server', 'figueira-admin')
KEEP = {'site-config.js', '_lib/ai.js'}
for root, _, files in os.walk(SRC):
    for f in files:
        rel = os.path.relpath(os.path.join(root, f), SRC)
        if rel in KEEP: continue
        os.makedirs(os.path.dirname(os.path.join(DST, rel)), exist_ok=True)
        shutil.copy(os.path.join(root, f), os.path.join(DST, rel))

def rd(p): return open(os.path.join(DST, p), encoding='utf8').read()
def wr(p, s): open(os.path.join(DST, p), 'w', encoding='utf8').write(s)
def sub(p, old, new, count=1, regex=False):
    s = rd(p)
    if regex:
        s2, n = re.subn(old, new, s, count=0 if count == 0 else count, flags=re.M)
    else:
        n = s.count(old); s2 = s.replace(old, new) if count == 0 else s.replace(old, new, count)
    if n == 0: print('AVISO: nada trocado em', p, '->', old[:60]); return
    wr(p, s2)
def line(p, marker, new):
    """Troca a linha inteira que contem marker."""
    s = rd(p); out = []; hit = 0
    for l in s.split('\n'):
        if marker in l: out.append(new); hit += 1
        else: out.append(l)
    if not hit: print('AVISO: linha nao achada em', p, '->', marker[:60])
    wr(p, '\n'.join(out))

IMP = "import { SITE } from '%s'\n"
# ---------- _lib/auth.js
p = '_lib/auth.js'
sub(p, "const CLIENT_ID = '0b88061b-676d-48fb-846a-2483b0cf8284'", IMP % '../site-config.js' + "const CLIENT_ID = SITE.clientId")
sub(p, "Entre novamente no portal Consult.", "Entre novamente no painel da Figueira.")
sub(p, "espaço da Consult", "espaço da Figueira", 0)
sub(p, "const CONSULT_WEB_ORIGINS = new Set(['https://consult.med.br', 'https://www.consult.med.br'])", "const CONSULT_WEB_ORIGINS = { has: origin => SITE.webOrigins.includes(origin) || SITE.previewOrigin.test(String(origin || '')) }")
# ---------- _lib/seo.js
p = '_lib/seo.js'
s = rd(p); wr(p, IMP % '../site-config.js' + s)
sub(p, "export const DEFAULT_AUTHOR = 'Consult'", "export const DEFAULT_AUTHOR = SITE.defaultAuthor")
sub(p, "export const DEFAULT_OG_IMAGE = 'https://consult.med.br/consult/logo-oficial.png?v=20261110'", "export const DEFAULT_OG_IMAGE = SITE.ogImage")
sub(p, "Você é um editor SEO técnico da Consult Radiometria e Qualidade.", "Você é um editor SEO da ' + SITE.name + ', ' + SITE.company + '.")
# ---------- _lib/sources.js
p = '_lib/sources.js'
s = rd(p); wr(p, IMP % '../site-config.js' + s)
sub(p, "informadas pela Consult:", "informadas pelo cliente:")
sub(p, "const DEFAULT_HOSTS = ['gov.br', 'iaea.org']", "const DEFAULT_HOSTS = SITE.defaultSourceHosts")
sub(p, "'ConsultContentRadar/1.0 (+https://www.consult.med.br)'", "SITE.userAgent")
sub(p, "'FONTES CONFIÁVEIS DA CONSULT (lista fechada, definida pela cliente): '", "'FONTES CONFIÁVEIS DA ' + SITE.short.toUpperCase() + ' (lista fechada, definida pelo cliente): '")
sub(p, "(ou os portais gov.br/anvisa, gov.br/cnen, iaea.org)", "(ou os portais ' + SITE.officialPortals + ')")
# ---------- _lib/trends.js
p = '_lib/trends.js'
s = rd(p)
i = s.index("export const NEWS_TERMS"); j = s.index("function normalizeText")
s = s[:i] + IMP.replace('%s', '../site-config.js') + "export const NEWS_TERMS = SITE.newsTerms\n\nconst NICHE_TERMS = SITE.nicheTerms\n\n" + s[j:]
k = s.index("function isConsultNiche"); l = s.index("function decodeXml")
s = s[:k] + "function isConsultNiche(title = '') {\n  const normalized = normalizeText(title)\n  return NICHE_TERMS.some(term => normalized.includes(term))\n}\n\n" + s[l:]
s = s.replace("'ConsultContentRadar/1.0 (+https://www.consult.med.br)'", "SITE.userAgent")
wr(p, s)
# ---------- _lib/googleAds.js
p = '_lib/googleAds.js'
s = rd(p); wr(p, IMP % '../site-config.js' + s)
sub(p, "'9614110878'", "SITE.adsCustomerId", 0)
# ---------- ai-providers.js
p = 'ai-providers.js'
sub(p, "import { handleError", "import { aiConfigured } from './_lib/ai.js'\nimport { handleError")
sub(p, "openai: Boolean((process.env.OPENAI_API_KEY || process.env.OPEN_AI_KEY)),", "openai: aiConfigured(),")
# ---------- generate-article.js
p = 'generate-article.js'
sub(p, "import { handleError", IMP % './site-config.js' + "import { requestAIText } from './_lib/ai.js'\nimport { handleError")
sub(p, "const CLIENT_ID = '0b88061b-676d-48fb-846a-2483b0cf8284'", "const CLIENT_ID = SITE.clientId")
line(p, "const allowedTopics = ", "const allowedTopics = SITE.topics")
line(p, "const CORE_TERMS = ", "const CORE_TERMS = SITE.coreTerms")
sub(p, "Termine com um CTA discreto para falar com a Consult.", "Termine com um CTA discreto para falar com a Figueira.")
line(p, "'REGRAS DE FONTE E NORMAS (obrigatórias)", "  'REGRAS DE FONTE E DADOS (obrigatórias): nunca invente número, estatística, estudo, pesquisa, lei, norma, prazo, preço, resultado de cliente ou citação. Use um dado numérico SOMENTE se ele constar no briefing/fonte fornecidos; caso contrário, descreva o tema em termos qualitativos e recomende conferir a fonte oficial atualizada. Não prometa resultado, faturamento ou ranqueamento.',")
line(p, "'FONTES COM LINK: termine o artigo", "  'FONTES COM LINK: termine o artigo com a seção \"## Fontes oficiais\" listando, em Markdown, apenas links https que vieram no briefing (campo de fonte) ou páginas institucionais de fontes oficiais (' + SITE.officialPortals + ') em nível de portal. Formato: - [Nome da fonte ou documento](https://...). Nunca invente URL de documento específico. Se não houver fonte fornecida, liste só os portais oficiais e diga que a conferência do conteúdo vigente deve ser feita neles.',")
line(p, "'Você é o motor editorial da Consult", "    'Você é o motor editorial da ' + SITE.name + ', ' + SITE.company + '. Contexto da marca: ' + SITE.editorialBrief,")
line(p, "'Escreva em português brasileiro um artigo informativo, preciso e original SOMENTE", "    'Escreva em português brasileiro um artigo informativo, preciso e original SOMENTE sobre esse nicho: ' + SITE.nicheLabel + '.',")
sub(p, "Não alegue que a Consult oferece um serviço", "Não alegue que a Figueira oferece um serviço")
sub(p, "Não dê aconselhamento médico individual. ", "Não dê promessas de resultado. ")
sub(p, "Não mude para assuntos de outros mercados.", "Não mude para assuntos fora do nicho.")
sub(p, "Use categoria coerente com o nicho.", "Use uma destas categorias: Growth Marketing, SEO e Sites, Mídia Paga, CRM e Vendas, Automação e IA, Dados e BI, Gestão e Propósito.")
# requestOpenAI -> provedor configurado (Gemini)
s = rd(p); i = s.index("export async function requestOpenAI(prompt) {"); j = s.index("function cleanSlug")
s = s[:i] + "export async function requestOpenAI(prompt) {\n  return requestAIText(prompt)\n}\n\n" + s[j:]
wr(p, s)
sub(p, "'artigo-consult'", "'artigo-figueira'")
sub(p, "O insight precisa estar relacionado à radiologia, proteção radiológica, qualidade ou tecnologia em saúde da Consult.", "O insight precisa estar relacionado a marketing, vendas, growth, mídia, CRM, automação, IA ou gestão de negócios da Figueira.")
sub(p, "O tema gerado saiu do nicho da Consult.", "O tema gerado saiu do nicho da Figueira.")
sub(p, "article.category || 'Diagnóstico por Imagem'", "article.category || SITE.defaultCategory")
sub(p, "const provider = 'openai'", "const provider = 'openai'")
# ---------- generate-social.js
p = 'generate-social.js'
sub(p, "import { handleError", IMP % './site-config.js' + "import { handleError")
line(p, "const allowed = ", "const allowed = SITE.topics")
sub(p, "Informe um tema técnico relacionado à Consult (radiometria, radiologia, física médica ou engenharia clínica).", "Informe um tema relacionado à Figueira (marketing, vendas, growth, mídia paga, CRM, automação ou IA para negócios).")
sub(p, "Você cria carrosséis educativos para Consult Radiometria e Qualidade no Brasil.", "Você cria carrosséis educativos para a ' + SITE.name + ' no Brasil.")
sub(p, "ou consultar a Consult.", "ou falar com a Figueira.")
line(p, "'image_prompt: em inglês", "      'image_prompt: em inglês, descrição fotográfica realista de ambiente profissional brasileiro de escritório, reunião de negócios, equipe comercial ou análise de resultados; iluminação natural, composição limpa, sem textos, logos, marcas, pessoas identificáveis ou marcas d’água.',")
sub(p, "recomendações clínicas personalizadas, citações de leis", "promessas de resultado, citações de leis")
sub(p, "'Leia no blog da Consult'", "'Leia no blog da Figueira'")
# ---------- optimize-seo.js / revise-article.js
sub('optimize-seo.js', "import { handleError", IMP % './site-config.js' + "import { handleError")
sub('optimize-seo.js', "Você é um editor SEO técnico da Consult Radiometria e Qualidade.", "Você é um editor SEO da ' + SITE.name + ', ' + SITE.company + '.")
sub('revise-article.js', "import { handleError", IMP % './site-config.js' + "import { handleError")
sub('revise-article.js', "Você é um revisor de artigos técnicos da Consult Radiometria e Qualidade, Brasil.", "Você é um revisor de artigos da ' + SITE.name + ', Brasil.")
# ---------- ai-insights.js
p = 'ai-insights.js'
sub(p, "import { handleError", IMP % './site-config.js' + "import { handleError")
line(p, "Você é analista sênior de marketing digital da Consult", "   'Você é analista sênior de marketing digital da ' + SITE.name + ', ' + SITE.company + '.',")
sub(p, "temas técnicos baseados em consultas observadas", "temas editoriais baseados em consultas observadas")
# ---------- seo-gaps.js / reports.js / indexing.js
p = 'seo-gaps.js'
sub(p, "import { handleError", IMP % './site-config.js' + "import { handleError")
sub(p, "const SITE_URL = 'https://consult.med.br/'", "const SITE_URL = SITE.siteUrl")
line(p, "const TOPIC = ", "const TOPIC = SITE.topics")
sub(p, "'sc-domain:consult.med.br'", "SITE.searchConsoleDomain")
p = 'reports.js'
sub(p, "import { handleError", IMP % './site-config.js' + "import { handleError")
sub(p, "const SITE_URL = 'https://consult.med.br/'", "const SITE_URL = SITE.siteUrl")
sub(p, "process.env.GOOGLE_GA4_PROPERTY_ID || '559383890'", "process.env.GOOGLE_GA4_PROPERTY_ID || SITE.ga4PropertyId")
sub(p, "Conta Consult consultada", "Conta Figueira consultada")
p = 'indexing.js'
sub(p, "import { handleError", IMP % './site-config.js' + "import { handleError")
sub(p, "const SITE_URL = 'sc-domain:consult.med.br'", "const SITE_URL = SITE.searchConsoleDomain")
sub(p, "['https://consult.med.br/sitemap.xml', 'https://consult.med.br/sitemap_index.xml']", "[SITE.origin + '/sitemap.xml', SITE.origin + '/blog-sitemap.xml']")
sub(p, "['consult.med.br','www.consult.med.br']", "SITE.hosts", 0)
sub(p, "['consult.med.br', 'www.consult.med.br']", "SITE.hosts", 0)
sub(p, "do domínio consult.med.br.", "do domínio ' + SITE.hosts[0] + '.")
# ---------- autoblog.js
p = 'autoblog.js'
sub(p, "import { requireWriter", IMP % './site-config.js' + "import { requireWriter")
line(p, "const VALID=", "const VALID=SITE.topics")
line(p, "const STOP=", "const STOP=SITE.stopTerms")
line(p, "const edge=()=>", "const edge=()=>((process.env.SUPABASE_URL||process.env.VITE_SUPABASE_URL||'').replace(/\\/$/,'')+'/functions/v1/figueira-site-autostore')")
line(p, "const EDGE_ALLOWED=", "const EDGE_ALLOWED=SITE.topics")
line(p, "const CLINICAL_ENG=", "const CLINICAL_ENG=SITE.priorityTerms")
sub(p, "const NOISE=/vagas?", "const NOISE=SITE.noiseTerms;const NOISE_OLD=/vagas?")
sub(p, "x-consult-cron-secret", "x-figueira-cron-secret")
sub(p, "'https://consult.med.br/'", "SITE.siteUrl")
sub(p, "Falha ao acessar o banco da Consult.", "Falha ao acessar o banco da Figueira.")
sub(p, "Você é redator SEO e especialista em comunicação técnica da Consult Radiometria e Qualidade, Brasil.", "Você é redator SEO e especialista em comunicação de negócios da ' + SITE.name + ', Brasil. Contexto da marca: ' + SITE.editorialBrief + '")
sub(p, "Escreva um artigo ORIGINAL, útil e tecnicamente correto em português do Brasil para gestores de clínicas, hospitais e radiodiagnóstico.", "Escreva um artigo ORIGINAL, útil e correto em português do Brasil para empresários, gestores e lideranças comerciais.")
sub(p, "Aborde apenas física médica, proteção radiológica, controle de qualidade, diagnóstico por imagem ou engenharia clínica pertinentes ao termo.", "Aborde apenas ' + SITE.nicheLabel + ' pertinentes ao termo.")
sub(p, "para gestores de clínicas e hospitais.", "para empresários e gestores.")
sub(p, "Não invente fontes, legislação, valores, números de normas, certificados, serviços, estatísticas ou resultados clínicos. Se houver incerteza normativa, indique a necessidade de conferência na fonte oficial sem citar número de ato duvidoso.", "Não invente fontes, legislação, valores, certificados, serviços, estatísticas, benchmarks ou resultados de clientes. Se houver incerteza, indique a necessidade de conferência na fonte oficial.")
sub(p, "CTA discreto para entrar em contato com a Consult.", "CTA discreto para entrar em contato com a Figueira.")
sub(p, "ultrassom e norma CNEN 3.01 já estão saturados, só use se o ângulo for claramente novo", "não repita temas já tratados; só use se o ângulo for claramente novo")
sub(p, "Resposta da OpenAI não é JSON válido.", "Resposta da IA não é JSON válido.")
sub(p, "Nenhuma pauta nova no nicho", "Nenhuma pauta nova no nicho")
# autoblog: cron do Vercel (GET + Bearer) ou segredo dedicado; interruptor FIGUEIRA_BLOG_AUTOMATION_ENABLED
sub(p, "const expected='Bearer '+(process.env.CRON_SECRET||'')\n const isCron=req.method==='GET'&&process.env.CRON_SECRET&&req.headers.authorization===expected",
    "const bearers=['CRON_SECRET','FIGUEIRA_BLOG_CRON_SECRET'].map(k=>process.env[k]).filter(Boolean).map(v=>'Bearer '+v)\n const isCron=req.method==='GET'&&bearers.includes(req.headers.authorization||'')\n if(isCron&&process.env.FIGUEIRA_BLOG_AUTOMATION_ENABLED!=='true')return sendJson(res,409,{error:'Agendamento editorial desativado.'})")
sub(p, "const value=process.env.CRON_SECRET", "const value=process.env.FIGUEIRA_BLOG_CRON_SECRET")
# ---------- generate-social-image.js
p = 'generate-social-image.js'
print('ver generate-social-image manualmente (OpenAI imagem)')
print('ok')
# ---------- generate-social-image.js (tema + Gemini quando nao ha chave OpenAI)
p = 'generate-social-image.js'
sub(p, "import { handleError", IMP % './site-config.js' + "import { handleError")
sub(p, "Generate an original, realistic, professional photographic visual for Consult Radiometria e Qualidade, a Brazilian medical physics, radiological safety and clinical engineering business.", "Generate an original, realistic, professional photographic visual for ' + SITE.name + ', a Brazilian marketing, sales and technology consultancy.")
sub(p, "Accurate medical equipment, clean composition, natural lighting.", "Clean premium composition, natural lighting, neutral palette with subtle red accents.")
sub(p, "no identifying patient information, ", "")
sub(p, "async function openaiImage(prompt) {\n  const key = (process.env.OPENAI_API_KEY || process.env.OPEN_AI_KEY)\n  if (!key) throw", """async function geminiImage(prompt) {
  const key = process.env.FIGUEIRA_BLOG_GEMINI_API_KEY || process.env.GEMINI_API_KEY
  const model = process.env.FIGUEIRA_BLOG_IMAGE_MODEL || 'gemini-2.5-flash-image'
  if (!/^gemini-[a-z0-9.-]+$/i.test(model)) throw Object.assign(new Error('Modelo de imagens inválido.'), { status: 503 })
  let response
  for (let i = 0; i < 3; i++) {
    response = await fetch('https://generativelanguage.googleapis.com/v1beta/models/' + model + ':generateContent', {
      method: 'POST', headers: { 'x-goog-api-key': key, 'Content-Type': 'application/json' },
      body: JSON.stringify({ contents: [{ parts: [{ text: prompt }] }], generationConfig: { responseModalities: ['IMAGE'], imageConfig: { aspectRatio: '1:1' } } }),
      signal: AbortSignal.timeout(60000),
    })
    if (response.ok || ![429, 500, 503].includes(response.status)) break
    await new Promise(resolve => setTimeout(resolve, 2000 * (i + 1)))
  }
  if (!response.ok) throw Object.assign(new Error('O gerador de imagens não respondeu (HTTP ' + response.status + ').'), { status: 502 })
  const data = await response.json()
  const part = (data.candidates || []).flatMap(c => c.content?.parts || []).map(x => x.inlineData).find(x => x?.data)
  if (!part) throw Object.assign(new Error('O gerador de imagens não retornou uma imagem.'), { status: 502 })
  return { bytes: Uint8Array.from(Buffer.from(part.data, 'base64')), mime: part.mimeType || 'image/png' }
}

async function openaiImage(prompt) {
  const key = (process.env.OPENAI_API_KEY || process.env.OPEN_AI_KEY)
  if (!key && (process.env.FIGUEIRA_BLOG_GEMINI_API_KEY || process.env.GEMINI_API_KEY)) return geminiImage(prompt)
  if (!key) throw""")
# ---------- Supabase do portal (e nao o do ambiente da Consult)
for rel in [r for r in ['_lib/auth.js','_lib/sources.js','autoblog.js','generate-article.js','reports.js','seo-gaps.js']]:
    s = rd(rel)
    s = re.sub(r"\(?process\.env\.SUPABASE_URL\s*\|\|\s*process\.env\.VITE_SUPABASE_URL(\s*\|\|\s*'')?\)?", lambda m: "supabaseUrl()", s)
    s = re.sub(r"process\.env\.SUPABASE_PUBLISHABLE_KEY\s*\|\|\s*process\.env\.VITE_SUPABASE_PUBLISHABLE_KEY", "supabaseKey()", s)
    s = re.sub(r"process\.env\.SUPABASE_SERVICE_ROLE_KEY\s*\|\|\s*process\.env\.SUPABASE_SECRET_KEY", "supabaseServiceKey()", s)
    names = [n for n in ('supabaseUrl', 'supabaseKey', 'supabaseServiceKey') if n + '()' in s]
    path = '../site-config.js' if rel.startswith('_lib/') else './site-config.js'
    imp = "import { SITE } from '%s'" % path
    if imp in s: s = s.replace(imp, "import { SITE, %s } from '%s'" % (', '.join(names), path), 1)
    else: s = "import { %s } from '%s'\n" % (', '.join(names), path) + s
    wr(rel, s)
print('supabase env ok')
# auth.js: variaveis locais com o mesmo nome dos helpers -> usa apelidos
s = rd('_lib/auth.js')
s = s.replace("supabaseUrl()", "getSupabaseUrl()").replace("supabaseKey()", "getSupabaseKey()")
s = s.replace("import { SITE, supabaseUrl, supabaseKey } from", "import { SITE, supabaseUrl as getSupabaseUrl, supabaseKey as getSupabaseKey } from")
wr('_lib/auth.js', s)
