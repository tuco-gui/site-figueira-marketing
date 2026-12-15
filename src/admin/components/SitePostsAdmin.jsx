import { consultApiFetch } from '@/admin/lib/consultAdminApiClient'
import React, { useEffect, useMemo, useState } from 'react'
import { Bot, CheckCircle2, ExternalLink, FilePenLine, Plus, RefreshCw, Save, Search, Share2, Sparkles, Trash2, X } from 'lucide-react'
import {
  createSitePostAdmin,
  getSitePostPermissions,
  getSitePostsAdmin,
  updateSitePostAdmin,
  deleteSitePostAdmin,
  getReviewGate,
  setReviewGate,
  isConfigPost,
  getTrustedSources,
  setTrustedSources,
} from '@/admin/lib/sitePostsAdminApi'
import { CONSULT_PROJECT, consultPath } from '@/admin/lib/consultAdminProject'
import ConsultRichBlogEditor from '@/admin/components/ConsultRichBlogEditor'

const CATEGORIAS = ['Growth Marketing', 'SEO e Sites', 'Mídia Paga', 'CRM e Vendas', 'Automação e IA', 'Dados e BI', 'Gestão e Propósito']

const defaultMetadata = {
  keywords: [],
  tags: [],
  og_title: '',
  og_description: '',
  og_image: '',
  cta_text: '',
  cta_link: '',
  allow_indexing: false,
}

const emptyDraft = {
  id: null,
  title: '',
  slug: '',
  category: '',
  excerpt: '',
  content_markdown: '',
  author: 'Figueira',
  cover_url: '',
  source_url: '',
  seo_title: '',
  seo_description: '',
  status: 'draft',
  is_public: false,
  published_at: null,
  metadata: defaultMetadata,
}

function slugify(value) {
  return String(value || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '')
}

const TEXT_FIELDS = ['title', 'slug', 'category', 'excerpt', 'author', 'cover_url', 'source_url', 'seo_title', 'seo_description']

function normalizePost(post = {}) {
  const merged = { ...emptyDraft, ...post, metadata: { ...defaultMetadata, ...(post.metadata || {}) } }
  // Posts gerados pela IA chegam do banco com campos null (ex.: cover_url). Vazio vira '' para o editor não quebrar em .trim().
  for (const field of TEXT_FIELDS) if (merged[field] == null) merged[field] = ''
  return merged
}

function formatDate(value) {
  return value ? new Date(value).toLocaleString('pt-BR') : '—'
}

function csvToList(value) {
  return String(value || '').split(',').map(item => item.trim()).filter(Boolean)
}

function listToCsv(value) {
  return Array.isArray(value) ? value.join(', ') : ''
}

function statusLabel(post) {
  if (post.status === 'published' && post.is_public) return 'Publicado'
  if (post.status === 'review') return 'Em revisão'
  return 'Rascunho'
}

// Pontuação de SEO (100 pontos). Mesmas regras de api/consult/_lib/seo.js, usadas no servidor para o acabamento automático.
function computeSeoScore(draft) {
  let score = 0
  if (draft.seo_title && draft.seo_title.length <= 60) score += 15
  if (draft.seo_description && draft.seo_description.length <= 155) score += 15
  if (draft.slug) score += 10
  if ((draft.metadata?.keywords || []).length > 0) score += 10
  if (draft.metadata?.og_image || draft.cover_url) score += 10
  if (draft.metadata?.og_title) score += 10
  if (draft.metadata?.og_description) score += 10
  if (draft.author) score += 5
  if (draft.metadata?.seo_intro) score += 10
  if ((draft.metadata?.tags || []).length > 0) score += 5
  return score
}

export default function SitePostsAdmin({ session, client, project, profile, initialInsight, onInsightConsumed, onCreateSocial }) {
  const [posts, setPosts] = useState([])
  const [draft, setDraft] = useState(emptyDraft)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const [slugTouched, setSlugTouched] = useState(false)
  const [editorOpen, setEditorOpen] = useState(false)
  const [editorTab, setEditorTab] = useState('content')
  const [aiProviders, setAiProviders] = useState(null)
  const [aiProvider, setAiProvider] = useState('openai')
  const [generating, setGenerating] = useState(false)
  const [findingGap, setFindingGap] = useState(false)
  const [topicInput, setTopicInput] = useState('')
  const [queueInput, setQueueInput] = useState('')
  const [queueRunning, setQueueRunning] = useState(false)
  const [queueLog, setQueueLog] = useState([])
  const [sourcesState, setSourcesState] = useState({ id: null, sources: [] })
  const [sourcesInput, setSourcesInput] = useState('')
  const [sourcesSaving, setSourcesSaving] = useState(false)
  const [trendIdeas, setTrendIdeas] = useState(null)
  const [loadingTrends, setLoadingTrends] = useState(false)
  const [optimizingSeo, setOptimizingSeo] = useState(false)
  const [seoObservations, setSeoObservations] = useState([])
  const [keywordInput, setKeywordInput] = useState('')
  const [tagInput, setTagInput] = useState('')
  const [coverPrompt, setCoverPrompt] = useState('')
  const [uploadingImage, setUploadingImage] = useState(false)
  const [generatingCover, setGeneratingCover] = useState(false)
  const [revisingArticle, setRevisingArticle] = useState(false)
  const [reviewGate, setReviewGateState] = useState({ id: null, requireReview: true, loaded: false })
  const [gateSaving, setGateSaving] = useState(false)
  const permissions = useMemo(() => getSitePostPermissions({ profile, client, project }), [profile, client, project])

  const existingCovers = useMemo(() => {
    const seen = new Set()
    return posts.filter(post => post.cover_url && !seen.has(post.cover_url) && seen.add(post.cover_url)).map(post => ({ url: post.cover_url, title: post.title || 'Artigo' }))
  }, [posts])

  // Pontuação equivalente às regras do editor Base44/Lovable.
  const seoScore = useMemo(() => computeSeoScore(draft), [draft])

  async function load() {
    if (!session?.access_token) return
    setLoading(true)
    setError('')
    try {
      const rows = await getSitePostsAdmin(session.access_token, CONSULT_PROJECT.clientId, CONSULT_PROJECT.projectId, { profile, client, project })
      setPosts((rows || []).filter(row => !isConfigPost(row)).map(normalizePost))
      try { setReviewGateState({ ...(await getReviewGate(session.access_token)), loaded: true }) } catch { /* mantém o padrão ligado */ }
      try { const trusted = await getTrustedSources(session.access_token); setSourcesState(trusted); setSourcesInput(trusted.sources.join('\n')) } catch { /* sem fontes configuradas */ }
    } catch (err) {
      setError(err.message || 'Não foi possível carregar os artigos.')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => { load() }, [session?.access_token, client?.id, project?.id])

  useEffect(() => {
    if (!session?.access_token) return
    let active = true
    consultApiFetch('/api/figueira-admin/ai-providers', { headers: { Authorization: 'Bearer ' + session.access_token }, cache: 'no-store' })
      .then(response => response.json().then(data => ({ ok: response.ok, data })))
      .then(({ ok, data }) => {
        if (!active) return
        if (ok) {
          setAiProviders(data.providers || {})
          setAiProvider(data.defaultProvider || 'openai')
        }
      })
      .catch(() => { if (active) setAiProviders({}) })
    return () => { active = false }
  }, [session?.access_token])


  useEffect(() => {
    if (!initialInsight) return
    setDraft({ ...emptyDraft, title: initialInsight.title || '', slug: slugify(initialInsight.title || ''), excerpt: initialInsight.excerpt || '', content_markdown: '', seo_title: String(initialInsight.title || '').slice(0, 60), seo_description: String(initialInsight.excerpt || initialInsight.title || 'Insight do setor Figueira.').slice(0, 160), source_url: initialInsight.source_url || '', category: initialInsight.category || 'Growth Marketing', metadata: { ...defaultMetadata, keywords: initialInsight.keywords || [], source_insight: initialInsight.title || '', generation_source: { title: initialInsight.title || '', excerpt: initialInsight.excerpt || '', source_url: initialInsight.source_url || '', category: initialInsight.category || '', keywords: initialInsight.keywords || [], context: initialInsight.context || '' } } })
    setSlugTouched(false)
    setEditorTab('content')
    setEditorOpen(true)
    setMessage('Rascunho iniciado a partir de um Insight da Figueira. Desenvolva o conteúdo e valide as fontes antes da revisão.')
    onInsightConsumed?.()
  }, [initialInsight])

  async function generateArticle(sourceOverride = null) {
    if (!permissions.canEdit || generating) return
    const source = sourceOverride || draft.metadata?.generation_source || {
      title: draft.metadata?.source_insight || draft.title,
      excerpt: draft.excerpt || '',
      source_url: draft.source_url || '',
      category: draft.category || '',
      keywords: draft.metadata?.keywords || [],
    }
    if (!source.title) {
      setError('Abra um Insight da Figueira e escolha “Criar artigo” para gerar o conteúdo a partir dele.')
      return
    }
    setGenerating(true)
    setError('')
    setMessage('')
    try {
      const response = await consultApiFetch('/api/figueira-admin/generate-article', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + session.access_token },
        body: JSON.stringify({ provider: aiProvider, insight: source }),
      })
      const data = await response.json()
      if (!response.ok) throw new Error(data.error || 'Não foi possível gerar o artigo.')
      const article = data.article
      const generatedDraft = {
        ...draft,
        title: article.title || draft.title,
        slug: article.slug || slugify(article.title || draft.title),
        excerpt: article.excerpt || draft.excerpt,
        content_markdown: article.content_markdown || '',
        seo_title: article.seo_title || article.title || '',
        seo_description: article.seo_description || article.excerpt || '',
        category: article.category || draft.category,
        author: article.author || draft.author,
        status: 'review',
        is_public: false, // sempre em revisão (interruptor ligado ou não)
        metadata: { ...defaultMetadata, ...(draft.metadata || {}), seo_intro: article.seo_intro || article.excerpt || '', og_title: article.og_title || article.seo_title || article.title || '', og_description: article.og_description || article.seo_description || article.excerpt || '', og_image: draft.metadata?.og_image || article.og_image || '', keywords: article.keywords || source.keywords || [], tags: article.tags || [], source_insight: source.title, generation_provider: data.provider },
      }
      setDraft(generatedDraft)
      setSlugTouched(true)
      const saved = await persist('review', generatedDraft)
      setMessage(saved ? 'Artigo gerado e salvo em revisão, aguardando aprovação da equipe.' : 'Artigo gerado. Corrija o erro de salvamento antes de enviar para aprovação.')
    } catch (err) {
      setError(err.message || 'Não foi possível gerar o artigo.')
    } finally {
      setGenerating(false)
    }
  }

  async function optimizeSeo() {
    if (!permissions.canEdit || optimizingSeo || !draft.title.trim()) { setError('Informe um título para otimizar o SEO.'); return }
    setOptimizingSeo(true); setError(''); setMessage('')
    try {
      const response = await consultApiFetch('/api/figueira-admin/optimize-seo',{
        method:'POST',
        headers:{'Content-Type':'application/json',Authorization:'Bearer '+session.access_token},
        body:JSON.stringify({
          title:draft.title,excerpt:draft.excerpt,content_markdown:draft.content_markdown,
          seo_title:draft.seo_title,seo_description:draft.seo_description,
          metadata:draft.metadata,provider:aiProvider,
        }),
      })
      const data=await response.json()
      if(!response.ok)throw new Error(data.error||'Não foi possível otimizar o SEO.')
      const suggestion=data.suggestions
      setDraft(previous=>({
        ...previous,
        seo_title:suggestion.seo_title||previous.seo_title,
        seo_description:suggestion.seo_description||previous.seo_description,
        content_markdown:suggestion.content_markdown||previous.content_markdown,
        metadata:{
          ...previous.metadata,
          seo_intro:suggestion.seo_intro||previous.metadata?.seo_intro,
          keywords:suggestion.keywords||previous.metadata?.keywords,
          tags:suggestion.tags||previous.metadata?.tags,
          og_title:suggestion.og_title||previous.metadata?.og_title,
          og_description:suggestion.og_description||previous.metadata?.og_description,
        },
      }))
      setSeoObservations(suggestion.observations||[])
      setMessage((data.note||'SEO otimizado.')+' Confira os ajustes antes de salvar.')
    }catch(err){setError(err.message)}
    finally{setOptimizingSeo(false)}
  }

  async function generateFromSeoGap() {
    if (!permissions.canEdit || generating || findingGap) return
    setFindingGap(true)
    setError('')
    setMessage('')
    try {
      const response = await consultApiFetch('/api/figueira-admin/seo-gaps', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + session.access_token }, body: JSON.stringify({}) })
      const result = await response.json()
      if (!response.ok) throw new Error(result.error || 'Não foi possível cruzar Ads e Search Console.')
      const gap = result.gaps?.[0]
      if (!gap) { setMessage(result.message || 'Nenhuma oportunidade nova encontrada para o nicho da Figueira.'); return }
      const origin = gap.source === 'google_ads' ? 'Termo de busca pago sem cobertura orgânica correspondente.' : 'Consulta orgânica real identificada no Search Console, com oportunidade de melhorar cobertura e CTR.'
      const source = { title: gap.term, excerpt: origin + ' ' + gap.impressions + ' impressões e ' + gap.clicks + ' cliques no período.', source_url: '', category: 'Growth Marketing', keywords: [gap.term], context: 'O termo é uma oportunidade de busca relacionada ao nicho da Figueira. Explique o tema tecnicamente e de forma informativa, sem afirmar que a Figueira oferece um serviço não confirmado.', ...(gap.source === 'google_ads' ? { ads_metrics: { impressions: gap.impressions, clicks: gap.clicks, conversions: gap.conversions } } : { search_console_metrics: { impressions: gap.impressions, clicks: gap.clicks, ctr: gap.ctr, position: gap.position } }) }
      setDraft(previous => ({ ...previous, metadata: { ...defaultMetadata, ...(previous.metadata || {}), generation_source: source, source_insight: source.title } }))
      await generateArticle(source)
    } catch (err) { setError(err.message || 'Não foi possível identificar a oportunidade de SEO.') }
    finally { setFindingGap(false) }
  }
  async function saveTrustedSources() {
    if (!permissions.canEdit || sourcesSaving) return
    setSourcesSaving(true); setError(''); setMessage('')
    try {
      const lines = sourcesInput.split(/\n+/).map(line => line.trim()).filter(Boolean)
      const saved = await setTrustedSources(session.access_token, lines, { profile, client, project }, sourcesState)
      setSourcesState(saved); setSourcesInput(saved.sources.join('\n'))
      setMessage(saved.sources.length ? 'Fontes confiáveis salvas: ' + saved.sources.length + '. Valem para os próximos artigos gerados.' : 'Lista de fontes confiáveis esvaziada.')
    } catch (err) { setError(err.message || 'Não foi possível salvar as fontes.') }
    finally { setSourcesSaving(false) }
  }
  // Fila de temas: cada linha vira um rascunho em revisão (nunca publica). Segue para o próximo mesmo se um for barrado.
  async function runTopicQueue() {
    if (!permissions.canEdit || queueRunning || generating) return
    const topics = [...new Set(queueInput.split(/\n+/).map(line => line.trim().replace(/\s+/g, ' ')).filter(Boolean))].slice(0, 10)
    if (!topics.length) { setError('Escreva um tema por linha (até 10).'); return }
    setQueueRunning(true); setError(''); setMessage('')
    setQueueLog(topics.map(topic => ({ topic, state: 'espera', note: '' })))
    const mark = (index, state, note = '') => setQueueLog(previous => previous.map((item, i) => i === index ? { ...item, state, note } : item))
    for (let index = 0; index < topics.length; index++) {
      const topic = topics[index]
      mark(index, 'gerando')
      try {
        if (topic.length < 8) throw new Error('Tema curto demais.')
        const source = { title: topic, excerpt: 'Tema da fila da equipe: ' + topic + '.', source_url: '', category: '', keywords: [topic], context: 'Tema da fila do painel. Explique o assunto de forma técnica e informativa para empresários e gestores, sem afirmar que a Figueira oferece um serviço não confirmado.' }
        const response = await consultApiFetch('/api/figueira-admin/generate-article', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + session.access_token }, body: JSON.stringify({ provider: aiProvider, insight: source }) })
        const data = await response.json()
        if (!response.ok) throw new Error(data.error || 'Não foi possível gerar.')
        const article = data.article
        const payload = normalizePost({
          ...emptyDraft, title: article.title, slug: article.slug || slugify(article.title), excerpt: article.excerpt || '', content_markdown: article.content_markdown || '',
          seo_title: article.seo_title || article.title || '', seo_description: article.seo_description || article.excerpt || '', category: article.category || '', author: article.author || emptyDraft.author,
          status: 'review', is_public: false,
          metadata: { ...defaultMetadata, seo_intro: article.seo_intro || article.excerpt || '', og_title: article.og_title || article.seo_title || article.title || '', og_description: article.og_description || article.seo_description || article.excerpt || '', og_image: article.og_image || '', keywords: article.keywords || [topic], tags: article.tags || [], source_insight: topic, generation_provider: data.provider, generation_source: source },
        })
        const body = {
          title: payload.title.trim(), slug: slugify(payload.slug), category: payload.category.trim() || null, excerpt: payload.excerpt.trim() || null,
          content_markdown: payload.content_markdown || null, author: payload.author.trim() || null, cover_url: null, source_url: null,
          seo_title: payload.seo_title.trim() || null, seo_description: payload.seo_description.trim() || null,
          metadata: { ...payload.metadata, seo_score: computeSeoScore(payload) }, related_links: [], status: 'review', is_public: false, published_at: null,
        }
        const saved = await createSitePostAdmin(session.access_token, body, { profile, client, project }, 'review')
        if (saved) setPosts(previous => [normalizePost(saved), ...previous])
        mark(index, 'ok', 'Rascunho em revisão: ' + payload.title)
      } catch (err) { mark(index, 'barrado', err.message || 'Falhou.') }
    }
    setQueueRunning(false)
    setMessage('Fila concluída. Os rascunhos estão em revisão; nenhum foi publicado.')
  }
  async function generateFromTopic() {
    const topic = topicInput.trim().replace(/\s+/g, ' ')
    if (!permissions.canEdit || generating || findingGap) return
    if (topic.length < 8) { setError('Descreva o tema com pelo menos algumas palavras, por exemplo: manutenção preventiva de equipamentos médicos.'); return }
    if (draft.id) { setError('Há um artigo aberto para edição. Clique em “Novo Artigo” para gerar por tema sem sobrescrevê-lo.'); return }
    const source = {
      title: topic,
      excerpt: 'Tema escolhido pela equipe no painel: ' + topic + '.',
      source_url: '',
      category: '',
      keywords: [topic],
      context: 'Tema digitado pelo usuário do painel. Explique o assunto de forma técnica e informativa para empresários e gestores, sem afirmar que a Figueira oferece um serviço não confirmado.',
    }
    setDraft(previous => ({ ...previous, metadata: { ...defaultMetadata, ...(previous.metadata || {}), generation_source: source, source_insight: source.title } }))
    await generateArticle(source)
  }
  async function loadTrendIdeas() {
    if (loadingTrends) return
    setLoadingTrends(true)
    setError('')
    try {
      const response = await consultApiFetch('/api/figueira-admin/trends', { headers: { Authorization: 'Bearer ' + session.access_token } })
      const data = await response.json()
      if (!response.ok) throw new Error(data.error || 'Não foi possível buscar as tendências agora.')
      const seen = new Set()
      const noise = /vagas?\b|sele..o|concurso|processo seletivo|curso de|inaugura|guia de carreiras|qconcursos|mindray|samsung|siemens|simulad[ao]|premiad[ao]|reconhecid[ao]|habilitad[ao]|faculdade|c.mpus/i
      const ideas = [...(data.news || []), ...(data.trends || [])]
        .filter(item => !noise.test(item.title + ' ' + (item.source || '')) && (Date.now() - new Date(item.date || 0).getTime()) / 864e5 <= 60)
        .map(item => String(item.title || '').replace(/\s+[-–|]\s+[^-–|]{2,60}$/, '').trim())
        .filter(title => title && !seen.has(title.toLowerCase()) && seen.add(title.toLowerCase()))
        .slice(0, 8)
      setTrendIdeas(ideas)
    } catch (err) { setError(err.message || 'Não foi possível buscar as tendências agora.') }
    finally { setLoadingTrends(false) }
  }
  async function reviseArticle(instruction) {
    if (!permissions.canEdit || revisingArticle) return false
    setRevisingArticle(true); setError(''); setMessage('')
    try {
      const r = await consultApiFetch('/api/figueira-admin/revise-article', {
        method:'POST',
        headers:{Authorization:'Bearer '+session.access_token,'Content-Type':'application/json'},
        body:JSON.stringify({title:draft.title,excerpt:draft.excerpt,seo_intro:draft.metadata?.seo_intro,content_markdown:draft.content_markdown,instruction}),
      })
      const result=await r.json()
      if(!r.ok) throw new Error(result.error||'Falha na revisão com IA.')
      setDraft(prev=>({...prev,title:result.title||prev.title,excerpt:result.excerpt||prev.excerpt,content_markdown:result.content_markdown,metadata:{...prev.metadata,seo_intro:result.seo_intro||prev.metadata?.seo_intro}}))
      setMessage('Texto atualizado pela OpenAI. Revise as alterações antes de salvar ou publicar.')
      return true
    }catch(error){setError(error.message);return false}
    finally{setRevisingArticle(false)}
  }
  async function uploadBlogImage(file,field) {
    if(!file)return
    if(!['image/jpeg','image/png','image/webp'].includes(file.type)||file.size>5*1024*1024) {setError('Escolha uma imagem JPG, PNG ou WebP de até 5 MB.');return}
    setUploadingImage(true);setError('')
    try{
      const base=import.meta.env.VITE_ADMIN_SUPABASE_URL?.replace(/\/$/,'')
      const key=import.meta.env.VITE_ADMIN_SUPABASE_PUBLISHABLE_KEY
      if(!base||!key)throw new Error('Supabase Storage não configurado.')
      const ext=file.type==='image/png'?'png':file.type==='image/webp'?'webp':'jpg'
      const name='consult/blog/'+crypto.randomUUID()+'.'+ext
      const response=await fetch(base+'/storage/v1/object/figueira-social/'+name,{
        method:'POST',headers:{apikey:key,Authorization:'Bearer '+session.access_token,'Content-Type':file.type,'x-upsert':'false'},body:file
      })
      const result=await response.json().catch(()=>({}))
      if(!response.ok)throw new Error(result.message||result.error||'Falha ao enviar imagem.')
      const url=base+'/storage/v1/object/public/figueira-social/'+name
      if(field==='cover_url')setDraft(prev=>({...prev,cover_url:url,metadata:{...prev.metadata,og_image:prev.metadata?.og_image||url}}))
      else setMetaField(field,url)
      setMessage('Imagem enviada com sucesso. Salve o artigo para manter a vinculação.')
    }catch(error){setError(error.message)}
    finally{setUploadingImage(false)}
  }
  async function generateCover(){
    if(!draft.title||generatingCover)return
    setGeneratingCover(true);setError('')
    try{
      const prompt=(coverPrompt.trim()||'Fotografia profissional de escritório moderno, equipe comercial analisando resultados, iluminação natural')+'. Imagem de capa de artigo da Figueira sobre '+draft.title+'. Sem texto, logos ou pessoas identificáveis.'
      const response=await consultApiFetch('/api/figueira-admin/generate-social-image',{method:'POST',headers:{Authorization:'Bearer '+session.access_token,'Content-Type':'application/json'},body:JSON.stringify({prompt})})
      if(!response.ok){const data=await response.json().catch(()=>({}));throw new Error(data.error||'Falha ao gerar capa com OpenAI.')}
      const blob=await response.blob()
      await uploadBlogImage(new File([blob],'capa-consult.png',{type:blob.type||'image/png'}),'cover_url')
    }catch(error){setError(error.message)}
    finally{setGeneratingCover(false)}
  }
  function updateListField(name,newItem){
    const value=String(newItem||'').trim()
    if(!value)return
    setDraft(prev=>({...prev,metadata:{...prev.metadata,[name]:[...new Set([...(prev.metadata?.[name]||[]),value])]}}))
  }
  function removeListField(name,item){
    setDraft(prev=>({...prev,metadata:{...prev.metadata,[name]:(prev.metadata?.[name]||[]).filter(x=>x!==item)}}))
  }
  function setField(key, value) {
    setDraft(previous => {
      const next = { ...previous, [key]: value }
      if (key === 'title' && !slugTouched && !previous.id) next.slug = slugify(value)
      return next
    })
  }

  function setMetaField(key, value) {
    setDraft(previous => ({ ...previous, metadata: { ...defaultMetadata, ...(previous.metadata || {}), [key]: value } }))
  }

  function beginNew() {
    if (!permissions.canEdit) return
    setEditorOpen(true)
    setEditorTab('content')
    setDraft({ ...emptyDraft, metadata: { ...defaultMetadata } })
    setSlugTouched(false)
    setError('')
    setMessage('')
  }

  function edit(post) {
    setEditorOpen(true)
    setEditorTab('content')
    setDraft(normalizePost(post))
    setSlugTouched(true)
    setError('')
    setMessage('')
  }

  async function approvePost(post) {
    if(!permissions.canEdit||saving)return
    setSaving(true);setError('');setMessage('')
    try {
      const updated=await updateSitePostAdmin(session.access_token,post.id,{
        title:post.title,slug:post.slug,category:post.category,excerpt:post.excerpt,
        content_markdown:post.content_markdown,author:post.author,cover_url:post.cover_url,
        source_url:post.source_url,seo_title:post.seo_title,seo_description:post.seo_description,
        metadata:{...post.metadata,allow_indexing:true},related_links:post.related_links||[],
      },{profile,client,project},'publish')
      if(updated){setPosts(list=>list.map(x=>x.id===post.id?normalizePost(updated):x));setMessage('Artigo aprovado e publicado.')}
    }catch(error){setError(error.message||'Não foi possível aprovar o artigo.')}
    finally{setSaving(false)}
  }
  async function removePost(post) {
    if (!permissions.canEdit || !window.confirm(`Excluir o artigo “${post.title}”?`)) return
    setError('')
    setMessage('')
    try {
      const result = await deleteSitePostAdmin(session.access_token, post.id, { profile, client, project }, { post, posts })
      setPosts(previous => previous.filter(item => item.id !== post.id))
      if (draft.id === post.id) { setDraft({ ...emptyDraft, metadata: { ...defaultMetadata } }); setEditorOpen(false) }
      setMessage(result?.retired
        ? `Artigo excluído e retirado do site (${result.redirectTo === '/blog' ? 'redireciona para o blog' : 'redireciona para o artigo relacionado'}).`
        : result?.error ? `Artigo excluído do painel, mas a retirada do site falhou: ${result.error}` : 'Artigo excluído.')
    } catch (err) {
      setError(err.message || 'Não foi possível excluir o artigo.')
    }
  }

  async function copyPostLink(post) {
    const url = post.status === 'published' && post.is_public
      ? new URL(consultPath(`blog/${post.slug}`), window.location.origin).toString()
      : new URL(consultPath(`admin`), window.location.origin).toString()
    try { await navigator.clipboard.writeText(url); setMessage('Link copiado.') }
    catch { setError('Não foi possível copiar o link neste navegador.') }
  }

  function cancelEditor() {
    setEditorOpen(false)
    setDraft({ ...emptyDraft, metadata: { ...defaultMetadata } })
    setSlugTouched(false)
    setError('')
    setMessage('')
  }

  async function persist(action = 'draft', draftOverride = null) {
    if (saving || !permissions.canEdit) return null
    const payload = normalizePost(draftOverride || draft)
    setSaving(true)
    setError('')
    setMessage('')
    try {
      const body = {
        title: payload.title.trim(),
        slug: slugify(payload.slug),
        category: payload.category.trim() || null,
        excerpt: payload.excerpt.trim() || null,
        content_markdown: payload.content_markdown || null,
        author: payload.author.trim() || null,
        cover_url: payload.cover_url.trim() || null,
        source_url: payload.source_url.trim() || null,
        seo_title: payload.seo_title.trim() || null,
        seo_description: payload.seo_description.trim() || null,
        metadata: { ...defaultMetadata, ...(payload.metadata || {}), seo_score: computeSeoScore(payload) },
        related_links: [],
        status: payload.status,
        is_public: payload.is_public,
        published_at: payload.published_at || null,
      }
      const saved = payload.id
        ? await updateSitePostAdmin(session.access_token, payload.id, body, { profile, client, project }, action)
        : await createSitePostAdmin(session.access_token, body, { profile, client, project }, action)
      if (saved) {
        const next = normalizePost(saved)
        setDraft(next)
        setSlugTouched(true)
        setPosts(previous => {
          const updated = previous.some(item => item.id === next.id)
            ? previous.map(item => item.id === next.id ? next : item)
            : [next, ...previous]
          return updated.sort((a, b) => new Date(b.updated_at || 0).getTime() - new Date(a.updated_at || 0).getTime())
        })
      }
      setMessage(action === 'publish' ? 'Artigo publicado.' : action === 'keep' ? (payload.status === 'published' ? 'Artigo atualizado e mantido publicado.' : payload.status === 'review' ? 'Artigo atualizado e mantido em revisão.' : 'Rascunho salvo.') : action === 'review' ? (payload.id && payload.status === 'review' ? 'Artigo atualizado e mantido em revisão.' : 'Artigo enviado para revisão.') : action === 'withdraw' ? 'Artigo retirado da publicação.' : 'Rascunho salvo.')
      return saved
    } catch (err) {
      setError(err.message || 'Não foi possível salvar o artigo.')
      return null
    } finally {
      setSaving(false)
    }
  }

  const tabs = [
    ['content', 'Conteúdo'], ['seo', 'SEO'], ['social', 'Social'], ['advanced', 'Avançado'],
  ]
  return <div className="consult-admin-editor consult-blog-admin">
    {!permissions.canEdit && permissions.canRead && <div className="consult-admin-alert">Seu acesso é somente leitura.</div>}
    {error && <div role="alert" className="consult-admin-alert consult-admin-alert-error">{error}</div>}
    {message && <div role="status" className="consult-admin-alert consult-admin-alert-ok">{message}</div>}
    <div className="consult-blog-heading">
      <div><h3>Artigos do Blog</h3><p>Gerencie os artigos da Figueira e revise os conteúdos originados dos Insights.</p></div>
      <div className="consult-blog-actions"><button type="button" onClick={load} disabled={loading} className="consult-admin-button"><RefreshCw size={15}/> Atualizar</button>{permissions.canEdit && <button type="button" onClick={beginNew} className="consult-admin-button consult-admin-button-primary"><Plus size={15}/> Novo Artigo</button>}</div>
    </div>
    <section className="consult-blog-autopublish" aria-label="Publicação automática de artigos">
      <Bot size={21}/>
      <div><strong>Artigos gerados automaticamente pela IA</strong><p>{reviewGate.requireReview ? 'Ligado: todo artigo gerado pela IA fica em revisão e só vai ao ar depois da aprovação da equipe.' : 'Desligado: os artigos gerados seguem o fluxo anterior. Recomendamos manter ligado.'}</p></div>
      <div className="consult-blog-autopublish-status"><span>Aguardar revisão</span>
        <button type="button" role="switch" aria-checked={reviewGate.requireReview} aria-label="Aguardar revisão antes de publicar artigos gerados pela IA" disabled={!permissions.canEdit || gateSaving}
          onClick={async () => { if (gateSaving) return; setGateSaving(true); setError(''); try { const next = await setReviewGate(session.access_token, !reviewGate.requireReview, { profile, client, project }, reviewGate); setReviewGateState({ ...next, loaded: true }); setMessage(next.requireReview ? 'Aguardar revisão ligado.' : 'Aguardar revisão desligado.') } catch (err) { setError(err.message || 'Não foi possível alterar o interruptor.') } finally { setGateSaving(false) } }}
          className={reviewGate.requireReview ? 'consult-blog-toggle-on' : 'consult-blog-toggle-off'}/></div>
    </section>
    {editorOpen && <section className="consult-blog-editor-card">
      <header className="consult-blog-editor-heading"><div><FilePenLine size={17}/><strong>{draft.id ? 'Editar Artigo' : 'Novo Artigo'}</strong></div><div className="consult-blog-seo-score"><small>Pontuação SEO</small><b>{seoScore}/100</b></div></header>
      <nav className="consult-blog-editor-tabs" aria-label="Campos do artigo">{tabs.map(([id,label]) => <button key={id} type="button" onClick={() => setEditorTab(id)} className={editorTab === id ? 'is-active' : ''}>{label}</button>)}</nav>
      {editorTab === 'content' && <section className="consult-ai-generation-card">
        <div className="consult-ai-generation-copy">
          <div className="consult-ai-generation-title"><Sparkles size={17}/><strong>Motor de conteúdo por Insight e oportunidade SEO</strong></div>
          <p>Gera artigos a partir dos Insights do setor ou identifica lacunas cruzando termos pagos do Google Ads com consultas do Search Console. O tema precisa ser relacionado à Figueira; o texto sempre fica como rascunho para revisão.</p>
        </div>
        <div className="consult-ai-generation-controls">
          <label><span>Provedor de IA</span><select value={aiProvider} onChange={event => setAiProvider(event.target.value)} disabled={generating} className="consult-admin-input">
            
            <option value="openai">Gemini {aiProviders?.openai ? '— conectado' : '— chave pendente'}</option>
          </select></label>
          <button type="button" onClick={generateArticle} disabled={!permissions.canEdit || generating || !aiProviders?.[aiProvider]} className="consult-admin-button consult-admin-button-primary">
            <Sparkles size={15}/>{generating ? 'Gerando artigo…' : 'Gerar artigo completo'}
          </button>
          <button type="button" onClick={generateFromSeoGap} disabled={!permissions.canEdit || generating || findingGap || !aiProviders?.[aiProvider]} className="consult-admin-button">
            <Search size={15}/>{findingGap ? 'Buscando lacunas Ads + orgânico…' : 'Gerar a partir de Ads + Search Console'}
          </button>
        </div>
        <div className="consult-ai-generation-topic">
          <label className="full"><span>Gerar por tema</span>
            <input value={topicInput} onChange={event => setTopicInput(event.target.value)} onKeyDown={event => { if (event.key === 'Enter') { event.preventDefault(); generateFromTopic() } }} disabled={!permissions.canEdit || generating} maxLength={200} placeholder="Ex.: manutenção preventiva de equipamentos médicos" className="consult-admin-input" data-testid="topic-input"/>
          </label>
          <button type="button" onClick={generateFromTopic} disabled={!permissions.canEdit || generating || findingGap || !aiProviders?.[aiProvider] || topicInput.trim().length < 8} className="consult-admin-button consult-admin-button-primary" data-testid="topic-generate">
            <Sparkles size={15}/>{generating ? 'Gerando artigo…' : 'Gerar por tema'}
          </button>
          <button type="button" onClick={loadTrendIdeas} disabled={loadingTrends} className="consult-admin-button">
            <Search size={15}/>{loadingTrends ? 'Buscando…' : 'Ver temas em alta no setor'}
          </button>
          <small>O artigo fica sempre em revisão e passa pelos mesmos filtros: tema do nicho da Figueira e sem repetir assunto já publicado.</small>
          {trendIdeas && <div className="consult-ai-generation-ideas" data-testid="trend-ideas">
            {trendIdeas.length ? trendIdeas.map(idea => <button key={idea} type="button" className="consult-admin-button" onClick={() => setTopicInput(idea.slice(0, 200))}>{idea}</button>) : <small>Nenhum tema em alta no nicho agora.</small>}
          </div>}
        </div>
        <div className="consult-ai-generation-topic" data-testid="queue-box">
          <label className="full"><span>Fila de temas (um por linha, até 10)</span>
            <textarea rows={4} value={queueInput} onChange={event => setQueueInput(event.target.value)} disabled={!permissions.canEdit || queueRunning} placeholder={'como medir o custo por lead qualificado\nCRM e funil de vendas para pequenas empresas\nGoogle Ads ou Meta Ads: como escolher'} className="consult-admin-input" data-testid="queue-input"/>
          </label>
          <button type="button" onClick={runTopicQueue} disabled={!permissions.canEdit || queueRunning || generating || !aiProviders?.[aiProvider] || !queueInput.trim()} className="consult-admin-button consult-admin-button-primary" data-testid="queue-run">
            <Sparkles size={15}/>{queueRunning ? 'Gerando a fila…' : 'Gerar rascunhos da fila'}
          </button>
          <small>Cada tema vira um rascunho em revisão, um de cada vez (cerca de 30 segundos cada). Nada é publicado. Mantenha esta tela aberta até terminar.</small>
          {queueLog.length > 0 && <ul className="consult-ai-generation-queue" data-testid="queue-log">{queueLog.map((item, i) => <li key={i} data-state={item.state}><b>{item.state === 'ok' ? 'Pronto' : item.state === 'barrado' ? 'Barrado' : item.state === 'gerando' ? 'Gerando…' : 'Na fila'}</b> {item.topic}{item.note ? ' — ' + item.note : ''}</li>)}</ul>}
        </div>
        <div className="consult-ai-generation-topic" data-testid="sources-box">
          <label className="full"><span>Fontes confiáveis (um site ou endereço por linha)</span>
            <textarea rows={4} value={sourcesInput} onChange={event => setSourcesInput(event.target.value)} disabled={!permissions.canEdit || sourcesSaving} placeholder={'https://www.gov.br/anvisa\nsbfm.org.br\nhttps://www.iaea.org/topics/radiation-safety'} className="consult-admin-input" data-testid="sources-input"/>
          </label>
          <button type="button" onClick={saveTrustedSources} disabled={!permissions.canEdit || sourcesSaving} className="consult-admin-button" data-testid="sources-save">
            <Save size={15}/>{sourcesSaving ? 'Salvando…' : 'Salvar fontes'}
          </button>
          <small>Quando houver fontes salvas, o motor usa só estes sites como base e só cita links deles (mais os portais da Anvisa, CNEN e IAEA) na seção “Fontes oficiais”. O texto é sempre reescrito, nunca copiado. Endereços completos de páginas são lidos como base de pesquisa; apenas o domínio vale como fonte citável.</small>
        </div>
        {!aiProviders?.[aiProvider] && <div className="consult-ai-generation-setup">
          <span>A chave OpenAI ainda não está disponível neste ambiente. Cadastre <code>OPENAI_API_KEY</code> no projeto de homologação e publique novamente.</span>
          
          <a href="https://vercel.com/guis-projects-9aec09da/site-figueira-marketing/settings/environment-variables" target="_blank" rel="noreferrer">Abrir variáveis do projeto <ExternalLink size={13}/></a>
          <small>A OpenAI é o único provedor de geração de conteúdo. A chave fica no servidor e não é exibida no navegador.</small>
        </div>}
      </section>}
      {editorTab === 'content' && <div className="consult-blog-editor-fields">
        <label className="full"><span>Título *</span><input disabled={!permissions.canEdit} value={draft.title} onChange={event => setField('title', event.target.value)} className="consult-admin-input"/></label>
        <label><span>Slug (URL)</span><input disabled={!permissions.canEdit} value={draft.slug} onChange={event => { setSlugTouched(true); setField('slug', event.target.value) }} className="consult-admin-input"/><small>URL: /blog/{draft.slug || 'seu-artigo'}</small></label>
        <label className="full"><span>Resumo</span><textarea disabled={!permissions.canEdit} rows={3} value={draft.excerpt || ''} onChange={event => setField('excerpt', event.target.value)} className="consult-admin-input"/></label>
        <label className="full"><span>Introdução SEO</span><textarea disabled={!permissions.canEdit} rows={3} value={draft.metadata?.seo_intro || ''} onChange={event => setMetaField('seo_intro',event.target.value)} className="consult-admin-input"/></label>
        <div className="full"><ConsultRichBlogEditor value={draft.content_markdown || ''} onChange={value=>setField('content_markdown',value)} disabled={!permissions.canEdit} onRevise={reviseArticle} revising={revisingArticle}/></div>
        <label className="full"><span>Categoria</span><select className="consult-admin-input" value={draft.category || 'Growth Marketing'} disabled={!permissions.canEdit} onChange={event=>setField('category',event.target.value)}>{[...new Set([...CATEGORIAS,draft.category].filter(Boolean))].map(cat=><option key={cat} value={cat}>{cat}</option>)}</select></label>
        <label className="full"><span>Autor</span><input className="consult-admin-input" value={draft.author || ''} disabled={!permissions.canEdit} onChange={event=>setField('author',event.target.value)} placeholder="Nome do autor"/></label>
        <div className="consult-blog-cover-field full">
          <label>Imagem de Capa</label>
          <input type="file" accept="image/png,image/jpeg,image/webp" className="consult-admin-input" disabled={!permissions.canEdit||uploadingImage} onChange={e=>{uploadBlogImage(e.target.files?.[0],'cover_url');e.target.value=''}} />
          <div className="consult-blog-cover-actions"><input className="consult-admin-input" value={coverPrompt} onChange={e=>setCoverPrompt(e.target.value)} placeholder="(opcional) descreva a imagem que você quer" /><button type="button" className="consult-admin-button" onClick={generateCover} disabled={!permissions.canEdit||generatingCover||!draft.title}><Sparkles size={15}/>{generatingCover?'Gerando capa…':'Gerar nova imagem de capa'}</button></div>
          {existingCovers.length > 0 && <label className="consult-blog-cover-reuse"><span>Reaproveitar capa já usada em outro artigo (sem custo)</span><select className="consult-admin-input" disabled={!permissions.canEdit} value="" onChange={event => { const url = event.target.value; if (url) setDraft(prev => ({ ...prev, cover_url: url, metadata: { ...prev.metadata, og_image: prev.metadata?.og_image || url } })) }}><option value="">Escolher capa existente…</option>{existingCovers.map(item => <option key={item.url} value={item.url}>{item.title.slice(0, 70)}</option>)}</select></label>}
          {draft.cover_url && <img alt="Prévia da capa do artigo" src={draft.cover_url} className="consult-blog-cover-preview" />}
        </div>
      </div>}
      {editorTab === 'seo' && permissions.canEdit && <div style={{padding:'12px 0'}}>
        <button type="button" onClick={optimizeSeo} disabled={optimizingSeo||!draft.title.trim()} className="consult-admin-button consult-admin-button-primary">
          <Sparkles size={15}/>{optimizingSeo?'Otimizando SEO…':'Otimizar SEO do artigo'}
        </button>
        <small style={{display:'block',marginTop:6}}>Aplica sugestões aos campos do editor, sem publicar. Com IA configurada, também revisa o texto; caso contrário, otimiza os metadados disponíveis.</small>
        {seoObservations.length>0&&<ul>{seoObservations.map((o,i)=><li key={i}>{o}</li>)}</ul>}
      </div>}
      {editorTab === 'seo' && <div className="consult-blog-search-preview">
        <h4>Preview do Google</h4>
        <div className="consult-blog-google-result">
          <strong>{draft.seo_title || draft.title || 'Título do Artigo'}</strong>
          <span>figueiramarketing.com.br › blog › {draft.slug || 'artigo'}</span>
          <p>{draft.seo_description || draft.excerpt || 'Descrição do artigo aparecerá aqui...'}</p>
        </div>
      </div>}
      {editorTab === 'seo' && <div className="consult-blog-editor-fields">
        <label className="full"><span>Meta Title ({(draft.seo_title || '').length}/60) *</span><input disabled={!permissions.canEdit} maxLength={60} value={draft.seo_title || ''} onChange={event => setField('seo_title',event.target.value)} className="consult-admin-input"/></label>
        <label className="full"><span>Meta Description ({(draft.seo_description || '').length}/155) *</span><textarea disabled={!permissions.canEdit} maxLength={155} rows={3} value={draft.seo_description || ''} onChange={event => setField('seo_description',event.target.value)} className="consult-admin-input"/></label>
        <div className="full consult-blog-chip-field"><label>Palavras-chave</label><div className="consult-blog-chip-form"><input disabled={!permissions.canEdit} className="consult-admin-input" value={keywordInput} onChange={e=>setKeywordInput(e.target.value)} onKeyDown={e=>{if(e.key==='Enter'){e.preventDefault();updateListField('keywords',keywordInput);setKeywordInput('')}}} placeholder="Digite uma palavra-chave"/><button type="button" className="consult-admin-button" disabled={!permissions.canEdit} onClick={()=>{updateListField('keywords',keywordInput);setKeywordInput('')}}>Adicionar</button></div><div className="consult-blog-chip-list">{(draft.metadata?.keywords||[]).map(item=><span key={item}>{item}<button type="button" aria-label={'Remover '+item} onClick={()=>removeListField('keywords',item)}><X size={13}/></button></span>)}</div></div>
        <div className="full consult-blog-chip-field"><label>Tags</label><div className="consult-blog-chip-form"><input disabled={!permissions.canEdit} className="consult-admin-input" value={tagInput} onChange={e=>setTagInput(e.target.value)} onKeyDown={e=>{if(e.key==='Enter'){e.preventDefault();updateListField('tags',tagInput);setTagInput('')}}} placeholder="Digite uma tag"/><button type="button" className="consult-admin-button" disabled={!permissions.canEdit} onClick={()=>{updateListField('tags',tagInput);setTagInput('')}}>Adicionar</button></div><div className="consult-blog-chip-list">{(draft.metadata?.tags||[]).map(item=><span key={item}>{item}<button type="button" aria-label={'Remover '+item} onClick={()=>removeListField('tags',item)}><X size={13}/></button></span>)}</div></div>
        <label className="consult-blog-check full"><input disabled={!permissions.canEdit} type="checkbox" checked={draft.metadata?.allow_indexing !== false} onChange={event => setMetaField('allow_indexing',event.target.checked)}/><span>Permitir indexação pelos buscadores</span></label>
        <div className="consult-blog-editor-note full"><strong>Análise de SEO</strong><span>O título, a descrição, o slug, o resumo e as palavras-chave contribuem para a pontuação.</span></div>
      </div>}
      {editorTab === 'social' && <div className="consult-blog-editor-fields">
        <div className="consult-blog-social-preview full"><small>Preview Redes Sociais</small>{draft.metadata?.og_image && <img src={draft.metadata.og_image} alt="Prévia Open Graph" className="consult-blog-social-image" />}<strong>{draft.metadata?.og_title || draft.title || 'Título Social'}</strong><span>{draft.metadata?.og_description || draft.excerpt || 'Descrição social...'}</span><small>figueiramarketing.com.br</small></div>
        <label className="full"><span>Título Social (Open Graph)</span><input disabled={!permissions.canEdit} value={draft.metadata?.og_title || ''} onChange={event => setMetaField('og_title',event.target.value)} className="consult-admin-input"/></label>
        <label className="full"><span>Descrição Social</span><textarea disabled={!permissions.canEdit} rows={3} value={draft.metadata?.og_description || ''} onChange={event => setMetaField('og_description',event.target.value)} className="consult-admin-input"/></label>
        <label className="full"><span>Imagem Open Graph (1200x630px recomendado)</span><input type="file" accept="image/png,image/jpeg,image/webp" disabled={!permissions.canEdit || uploadingImage} onChange={e=>{uploadBlogImage(e.target.files?.[0],'og_image');e.target.value=''}} className="consult-admin-input"/>{draft.metadata?.og_image && <img src={draft.metadata.og_image} alt="Imagem Open Graph" className="consult-blog-cover-preview"/>}</label>
      </div>}
      {editorTab === 'advanced' && <div className="consult-blog-editor-fields">
        <label><span>Status do Artigo</span><select disabled={!permissions.canEdit} value={draft.status || 'draft'} onChange={event => setField('status',event.target.value)} className="consult-admin-input"><option value="draft">Rascunho</option><option value="review">Em revisão</option><option value="published">Publicado</option></select></label>

        <label className="full"><span>Fonte / publicação original</span><input disabled={!permissions.canEdit} type="url" value={draft.source_url || ''} onChange={event => setField('source_url',event.target.value)} placeholder="https://..." className="consult-admin-input"/></label>
        <label><span>Texto do CTA</span><input disabled={!permissions.canEdit} value={draft.metadata?.cta_text || ''} onChange={event => setMetaField('cta_text',event.target.value)} className="consult-admin-input"/></label>
        <label><span>Link do CTA</span><input disabled={!permissions.canEdit} value={draft.metadata?.cta_link || ''} onChange={event => setMetaField('cta_link',event.target.value)} className="consult-admin-input"/></label>
        <label className="consult-blog-check full"><input disabled={!permissions.canEdit} type="checkbox" checked={draft.metadata?.allow_indexing !== false} onChange={event => setMetaField('allow_indexing',event.target.checked)}/><span>Permitir indexação pelos buscadores</span></label>
        <div className="consult-blog-editor-note full"><strong>Origem editorial</strong><span>Os artigos podem ser preparados a partir de Insights relacionados aos serviços e ao público da Figueira. A revisão técnica continua antes da publicação.</span></div>
      </div>}
      <footer className="consult-blog-editor-footer">
        {permissions.canEdit && <><button type="button" onClick={() => persist(draft.id ? 'keep' : 'draft')} disabled={saving} className="consult-admin-button">{saving ? 'Salvando...' : draft.id ? 'Atualizar Artigo' : 'Criar Artigo'}</button><button type="button" onClick={() => persist('review')} disabled={saving} className="consult-admin-button">Enviar para revisão</button>{draft.status === 'published' && draft.is_public ? <button type="button" onClick={() => persist('withdraw')} disabled={saving} className="consult-admin-button">Retirar da publicação</button> : <button type="button" onClick={() => persist('publish')} disabled={saving} className="consult-admin-button consult-admin-button-primary">Publicar</button>}</>}
        <button type="button" onClick={cancelEditor} className="consult-admin-button"><X size={14}/> Cancelar</button>
        {draft.status === 'published' && draft.is_public && <a href={consultPath(`blog/${draft.slug}`)} target="_blank" rel="noreferrer" className="consult-admin-button"><ExternalLink size={15}/> Abrir artigo</a>}
      </footer>
    </section>}
    <div className="consult-blog-list">
      {loading && <div className="consult-admin-panel-state">Carregando artigos…</div>}
      {!loading && !posts.length && <div className="consult-admin-panel-state">Nenhum artigo cadastrado.</div>}
      {posts.map(post => <article key={post.id} className="consult-blog-post-card">
        <div className="consult-blog-post-actions">
          {permissions.canEdit && post.status === 'review' && <><button type="button" onClick={() => approvePost(post)} disabled={saving} aria-label={`Aprovar e publicar ${post.title}`} title="Aprovar e publicar"><CheckCircle2 size={16}/></button><button type="button" onClick={() => removePost(post)} aria-label={`Rejeitar ${post.title}`} title="Rejeitar e excluir"><X size={16}/></button></>}
          {onCreateSocial && <button type="button" onClick={() => onCreateSocial(post)} title="Gerar post social vinculado" aria-label={`Gerar post social para ${post.title}`}><Share2 size={15}/></button>}
          <button type="button" onClick={() => copyPostLink(post)} aria-label={`Copiar link de ${post.title}`} title="Compartilhar"><ExternalLink size={15}/></button>
          <button type="button" onClick={() => edit(post)} aria-label={`Editar ${post.title}`} title="Editar"><FilePenLine size={15}/></button>
          {permissions.canEdit && <button type="button" onClick={() => removePost(post)} aria-label={`Excluir ${post.title}`} title="Excluir"><Trash2 size={15}/></button>}
        </div>
        <div className="consult-blog-post-title"><h4>{post.title}</h4><span className="consult-blog-category">{post.category || 'Sem categoria'}</span><span className={'consult-blog-status ' + (post.status === 'published' && post.is_public ? 'is-published' : post.status === 'review' ? 'is-review' : 'is-draft')}>{statusLabel(post)}</span></div>
        <p>{post.excerpt || 'Sem resumo cadastrado.'}</p>
        {post.metadata?.keywords?.length > 0 && <div className="consult-blog-tags">{post.metadata.keywords.map(tag => <span key={tag}>{tag}</span>)}</div>}
      </article>)}
    </div>
  </div>
}
