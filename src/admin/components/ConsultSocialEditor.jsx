import { consultApiFetch } from '@/admin/lib/consultAdminApiClient'
import React, { useEffect, useRef, useState } from 'react'
import html2canvas from 'html2canvas'
import { Download, Plus, Save, Trash2, RefreshCw, ExternalLink } from 'lucide-react'
import { CONSULT_PROJECT, consultPath } from '@/admin/lib/consultAdminProject'

const freshSlide = () => ({ headline: '', tag: '', cta: 'Leia no blog da Figueira', image_url: '' })
const blank = () => ({ id: null, blog_post_id: null, theme: '', platform: 'instagram', caption: '', slides: [freshSlide()], status: 'draft', scheduled_at: null })
const bg = '#f6f6f6'
const accent = '#111111'
const green = '#c4191f'

function headers(session, write = false) {
  return {
    apikey: import.meta.env.VITE_ADMIN_SUPABASE_PUBLISHABLE_KEY,
    Authorization: 'Bearer ' + session.access_token,
    ...(write ? { 'Content-Type': 'application/json', Prefer: 'return=representation' } : {}),
  }
}
const api = () => import.meta.env.VITE_ADMIN_SUPABASE_URL.replace(/\/$/, '') + '/rest/v1/'

function Slide({ slide, index, total, captureRef }) {
  return <div ref={captureRef} style={{ width: 540, height: 540, flexShrink: 0, display: 'flex', flexDirection: 'column', alignItems: 'center', padding: '22px 26px', background: bg, fontFamily: 'Arial,sans-serif', boxSizing: 'border-box' }}>
    <img src="/figueira-blog/logo.png" alt="Figueira" crossOrigin="anonymous" style={{ height: 38, maxWidth: 300, objectFit: 'contain' }}/>
    <div style={{ fontSize: 10, letterSpacing: 2, color: accent, marginTop: 6, textTransform: 'uppercase' }}>Radiometria e Qualidade</div>
    <div style={{ borderRadius: 14, background: accent, color: 'white', padding: '12px 18px', textAlign: 'center', marginTop: 16, width: '100%', boxSizing: 'border-box', fontSize: 30, lineHeight: 1.08, fontWeight: 900, textTransform: 'uppercase' }}>{slide.headline || 'SEU TÍTULO AQUI'}</div>
    <div style={{ width: '100%', height: 260, overflow: 'hidden', marginTop: 10, borderRadius: 14, background: '#e3e3e3', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
      {slide.image_url ? <img src={slide.image_url} crossOrigin="anonymous" alt={slide.headline} style={{ width: '100%', height: '100%', objectFit: 'cover' }}/> : <span style={{ color: accent, fontSize: 16 }}>Insira a imagem do slide</span>}
    </div>
    <div style={{ color: accent, fontWeight: 700, marginTop: 12, fontSize: 21, textAlign: 'center' }}>{slide.tag || 'Conteúdo técnico da Figueira'}</div>
    <div style={{ marginTop: 'auto', background: green, padding: '10px 22px', borderRadius: 12, color: '#fff', fontWeight: 800, fontSize: 16 }}>{slide.cta || 'Saiba mais'}</div>
    <div style={{ alignSelf: 'flex-end', marginTop: 8, color: accent, fontSize: 11 }}>{index + 1} / {total}</div>
  </div>
}

export default function ConsultSocialEditor({ session, seedPost, onSeedConsumed }) {
  const [items, setItems] = useState([])
  const [articles, setArticles] = useState([])
  const [draft, setDraft] = useState(blank)
  const [selected, setSelected] = useState(0)
  const [provider, setProvider] = useState('openai')
  const [slideCount, setSlideCount] = useState(3)
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState('')
  const [error, setError] = useState('')
  const capture = useRef(null)

  async function load() {
    if (!session?.access_token) return
    setBusy(true); setError('')
    const params = new URLSearchParams({ client_id: 'eq.' + CONSULT_PROJECT.clientId, project_id: 'eq.' + CONSULT_PROJECT.projectId, order: 'updated_at.desc', limit: '100', select: '*' })
    try {
      const [posts, blog] = await Promise.all([
        fetch(api() + 'social_posts?' + params, { headers: headers(session) }),
        fetch(api() + 'site_posts?client_id=eq.' + CONSULT_PROJECT.clientId + '&project_id=eq.' + CONSULT_PROJECT.projectId + '&select=id,title,slug&order=created_at.desc&limit=100', { headers: headers(session) }),
      ])
      if (!posts.ok) throw new Error('Não foi possível consultar os posts sociais da Figueira.')
      setItems(await posts.json())
      if (blog.ok) setArticles(await blog.json())
    } catch (err) { setError(err.message) }
    finally { setBusy(false) }
  }
  useEffect(() => { load() }, [session?.access_token])
  useEffect(() => {
    if (!seedPost?.id) return
    setDraft(prev => ({
      ...blank(),
      blog_post_id: seedPost.id,
      theme: seedPost.title || '',
      caption: (seedPost.excerpt || seedPost.title || '') + '\n\nSaiba mais no blog da Figueira. #Figueira #Radiometria #FísicaMédica',
      slides: [{ ...freshSlide(), headline: seedPost.title || '', tag: seedPost.category || 'Figueira Marketing', cta: 'Leia no blog da Figueira', image_url: seedPost.cover_url || '' }],
    }))
    setSelected(0)
    onSeedConsumed?.()
  }, [seedPost?.id])


  function change(key, value) { setDraft(prev => ({ ...prev, [key]: value })) }
  function slideChange(key, value) {
    setDraft(prev => ({ ...prev, slides: prev.slides.map((slide, i) => i === selected ? { ...slide, [key]: value } : slide) }))
  }
  async function generate() {
    if (!draft.theme.trim()) { setError('Informe o tema do post.'); return }
    setBusy(true); setError(''); setNotice('')
    try {
      const article = articles.find(p => p.id === draft.blog_post_id)
      const r = await consultApiFetch('/api/figueira-admin/generate-social', {
        method: 'POST',
        headers: { Authorization: 'Bearer ' + session.access_token, 'Content-Type': 'application/json' },
        body: JSON.stringify({ theme: draft.theme, slideCount, provider, article: article?.title || '' }),
      })
      const payload = await r.json()
      if (!r.ok) throw new Error(payload.error || 'Não foi possível gerar o carrossel.')
      setDraft(prev => ({ ...prev, slides: payload.slides, caption: payload.caption, status: 'draft' }))
      setSelected(0)
      setNotice('Roteiro gerado. Revise os textos e escolha as imagens antes de salvar.')
    } catch (err) { setError(err.message) }
    finally { setBusy(false) }
  }
  async function save() {
    if (!draft.theme.trim()) { setError('Informe o tema do post.'); return }
    setBusy(true); setError(''); setNotice('')
    const payload = {
      client_id: CONSULT_PROJECT.clientId,
      project_id: CONSULT_PROJECT.projectId,
      platform: draft.platform,
      theme: draft.theme.trim(),
      caption: draft.caption,
      slides: draft.slides,
      image_urls: draft.slides.map(slide => slide.image_url).filter(Boolean),
      blog_post_id: draft.blog_post_id || null,
      status: draft.status,
      scheduled_at: draft.status === 'scheduled' ? draft.scheduled_at : null,
      updated_at: new Date().toISOString(),
    }
    try {
      const method = draft.id ? 'PATCH' : 'POST'
      const where = draft.id ? '?id=eq.' + encodeURIComponent(draft.id) + '&client_id=eq.' + CONSULT_PROJECT.clientId : ''
      const response = await fetch(api() + 'social_posts' + where, { method, headers: headers(session, true), body: JSON.stringify(payload) })
      const json = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(json.message || 'Falha ao salvar o post.')
      const saved = Array.isArray(json) ? json[0] : null
      if (saved) change('id', saved.id)
      setNotice('Post salvo no painel. Publicação nas redes sociais não é automática.')
      await load()
    } catch (err) { setError(err.message) }
    finally { setBusy(false) }
  }
  async function remove() {
    if (!draft.id || !window.confirm('Excluir este post social?')) return
    setBusy(true); setError('')
    try {
      const r = await fetch(api() + 'social_posts?id=eq.' + encodeURIComponent(draft.id) + '&client_id=eq.' + CONSULT_PROJECT.clientId, { method: 'DELETE', headers: headers(session) })
      if (!r.ok) throw new Error('Não foi possível excluir o post.')
      setDraft(blank()); setSelected(0); setNotice('Post excluído.')
      await load()
    } catch (err) { setError(err.message) } finally { setBusy(false) }
  }
  async function generateImage() {
    const prompt = slide.image_prompt || [draft.theme, slide.headline, slide.tag].filter(Boolean).join('. ')
    if (prompt.length < 10) { setError('Preencha o tema ou a descrição da imagem antes de gerar.'); return }
    setBusy(true); setError(''); setNotice('')
    try {
      const response = await consultApiFetch('/api/figueira-admin/generate-social-image', {
        method: 'POST',
        headers: { 'Content-Type':'application/json', Authorization: 'Bearer '+session.access_token },
        body: JSON.stringify({ provider, prompt }),
      })
      if (!response.ok) {
        const payload = await response.json().catch(()=>({}))
        throw new Error(payload.error || 'Não foi possível gerar a imagem.')
      }
      const image = await response.blob()
      await uploadImage(new File([image], 'consult-social-gerada.png', { type: image.type || 'image/png' }))
    } catch(err) { setError(err.message) } finally { setBusy(false) }
  }

  async function uploadImage(file) {
    if (!file) return
    if (!['image/jpeg','image/png','image/webp'].includes(file.type) || file.size > 5*1024*1024) {
      setError('Escolha uma imagem JPG, PNG ou WebP de até 5 MB.'); return
    }
    setBusy(true); setError(''); setNotice('')
    try {
      const ext = file.type === 'image/png' ? 'png' : file.type === 'image/webp' ? 'webp' : 'jpg'
      const path = 'consult/' + crypto.randomUUID() + '.' + ext
      const response = await fetch(api().replace(/\/rest\/v1\/$/, '') + '/storage/v1/object/figueira-social/' + path, {
        method: 'POST',
        headers: { apikey: import.meta.env.VITE_ADMIN_SUPABASE_PUBLISHABLE_KEY, Authorization: 'Bearer ' + session.access_token, 'Content-Type': file.type, 'x-upsert': 'false' },
        body: file,
      })
      const data = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(data.message || data.error || 'Falha ao enviar a imagem.')
      slideChange('image_url', api().replace(/\/rest\/v1\/$/, '') + '/storage/v1/object/public/figueira-social/' + path)
      setNotice('Imagem enviada. Salve o post para manter a vinculação.')
    } catch(err) { setError(err.message) }
    finally { setBusy(false) }
  }

  async function download() {
    if (!capture.current) return
    setError('')
    try {
      const canvas = await html2canvas(capture.current, { backgroundColor: bg, useCORS: true, scale: 2 })
      const link = document.createElement('a')
      link.download = 'consult-post-' + (selected + 1) + '.png'
      link.href = canvas.toDataURL('image/png')
      link.click()
    } catch { setError('Não foi possível exportar a imagem. Use uma imagem hospedada com permissão CORS.') }
  }
  const slide = draft.slides[selected] || freshSlide()
  const label = { display: 'block', marginBottom: 5, fontWeight: 600 }
  const input = { width: '100%', padding: 10, borderRadius: 8, border: '1px solid #d9d9d9', background: '#fff', marginBottom: 12 }
  return <section className="consult-admin-module">
    <div className="consult-admin-module-heading"><div><p className="consult-admin-kicker">Figueira · Posts Social</p><h2>Editor de posts e carrosséis</h2><p>Adaptado do editor original Base44 e da versão Lovable, com os dados salvos no Supabase da Figueira.</p></div><button type="button" onClick={() => { setDraft(blank()); setSelected(0) }} className="consult-admin-button"><Plus size={16}/> Novo post</button></div>
    {error && <div className="consult-admin-alert consult-admin-alert-error" role="alert">{error}</div>}
    {notice && <div className="consult-admin-info">{notice}</div>}
    <div style={{ display: 'grid', gridTemplateColumns: 'minmax(260px,1fr) minmax(290px,1.3fr)', gap: 22, alignItems: 'start' }}>
      <div>
        <label style={label}>Posts salvos</label>
        <select style={input} value={draft.id || ''} onChange={e => { const item = items.find(x => x.id === e.target.value); setDraft(item ? { ...item, slides: item.slides?.length ? item.slides : [freshSlide()] } : blank()); setSelected(0) }}><option value="">Novo post</option>{items.map(item => <option key={item.id} value={item.id}>{item.theme || 'Sem tema'} ({item.status})</option>)}</select>
        <label style={label}>Tema</label><input style={input} value={draft.theme || ''} onChange={e => change('theme', e.target.value)} placeholder="Ex.: Proteção radiológica em clínicas"/>
        <label style={label}>Artigo vinculado</label><select style={input} value={draft.blog_post_id || ''} onChange={e => change('blog_post_id', e.target.value || null)}><option value="">Sem artigo</option>{articles.map(article => <option value={article.id} key={article.id}>{article.title}</option>)}</select>
        <label style={label}>Rede social</label><select style={input} value={draft.platform} onChange={e => change('platform', e.target.value)}><option value="instagram">Instagram</option><option value="facebook">Facebook</option><option value="linkedin">LinkedIn</option></select>
        <label style={label}>Gerar roteiro com IA</label>
        <div style={{ display: 'flex', gap: 8, marginBottom: 12 }}>
          <select style={{ ...input, marginBottom: 0 }} value={provider} onChange={e => setProvider(e.target.value)}><option value="openai">Gemini</option></select>
          <select style={{ ...input, marginBottom: 0 }} value={slideCount} onChange={e => setSlideCount(Number(e.target.value))}>{[1,2,3,4,5,6,7,8].map(n => <option value={n} key={n}>{n} slides</option>)}</select>
          <button type="button" className="consult-admin-button" onClick={generate} disabled={busy}>Gerar</button>
        </div>
        <small style={{ display: 'block', marginBottom: 12 }}>Usa o provedor de IA configurado no servidor da Figueira; não utiliza créditos do Lovable. Caso não exista uma chave, o sistema informará o erro.</small>
        <label style={label}>Legenda</label><textarea style={input} rows={5} value={draft.caption || ''} onChange={e => change('caption', e.target.value)} placeholder="Legenda com CTA e hashtags"/>
        <label style={label}>Slide</label><div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginBottom: 12 }}>{draft.slides.map((_, i) => <button type="button" key={i} onClick={() => setSelected(i)} className="consult-admin-button" style={selected === i ? { background: accent, color: '#fff' } : {}}>{i + 1}</button>)}<button type="button" className="consult-admin-button" onClick={() => { setDraft(p => ({ ...p, slides: [...p.slides, freshSlide()] })); setSelected(draft.slides.length) }}><Plus size={14}/></button>{draft.slides.length > 1 && <button type="button" className="consult-admin-button" onClick={() => { setDraft(p => ({ ...p, slides: p.slides.filter((_, i) => i !== selected) })); setSelected(0) }}><Trash2 size={14}/></button>}</div>
        <label style={label}>Título do slide</label><input style={input} value={slide.headline} onChange={e => slideChange('headline', e.target.value)}/>
        <label style={label}>Chamada</label><input style={input} value={slide.tag} onChange={e => slideChange('tag', e.target.value)}/>
        <label style={label}>CTA</label><input style={input} value={slide.cta} onChange={e => slideChange('cta', e.target.value)}/>
        {slide.image_prompt && <p style={{ fontSize: 12, marginBottom: 10, color: '#475569' }}><b>Sugestão de imagem:</b> {slide.image_prompt}</p>}
        <label style={label}>URL da imagem</label><input style={input} type="url" placeholder="https://..." value={slide.image_url} onChange={e => slideChange('image_url', e.target.value)}/>
        <button type="button" className="consult-admin-button" onClick={generateImage} disabled={busy||!draft.theme}><Plus size={15}/> Gerar imagem com IA</button>
        <label style={label}>Enviar imagem do computador</label><input type="file" accept="image/png,image/jpeg,image/webp" style={{...input}} disabled={busy} onChange={e=>{uploadImage(e.target.files?.[0]);e.target.value=''}}/>
        <label style={label}>Status</label><select style={input} value={draft.status} onChange={e => change('status', e.target.value)}><option value="draft">Rascunho</option><option value="review">Revisão</option><option value="scheduled">Agendado (registro)</option></select>
        {draft.status === 'scheduled' && <><label style={label}>Data planejada</label><input style={input} type="datetime-local" value={draft.scheduled_at ? draft.scheduled_at.slice(0, 16) : ''} onChange={e => change('scheduled_at', e.target.value || null)}/></>}
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}><button type="button" className="consult-admin-button consult-admin-button-primary" onClick={save} disabled={busy}><Save size={16}/> Salvar post</button><button type="button" className="consult-admin-button" onClick={download}><Download size={16}/> PNG</button>{draft.id && <button type="button" className="consult-admin-button" onClick={remove}><Trash2 size={16}/> Excluir</button>}<button type="button" className="consult-admin-button" onClick={load}><RefreshCw size={16}/> Atualizar</button></div>
        <p style={{ marginTop: 12, color: '#64748b', fontSize: 12 }}>A opção "Agendado" registra a data, mas não publica automaticamente. A exportação PNG permite publicar manualmente. Imagens externas precisam permitir CORS.</p>
      </div>
      <div style={{ overflowX: 'auto' }}><Slide slide={slide} index={selected} total={draft.slides.length} captureRef={capture}/>{draft.blog_post_id && <a style={{ display: 'inline-flex', gap: 6, marginTop: 12 }} href={consultPath('blog')} target="_blank" rel="noreferrer">Ver blog da Figueira <ExternalLink size={14}/></a>}</div>
    </div>
  </section>
}
