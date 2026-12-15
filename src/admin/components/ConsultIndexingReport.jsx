import { consultApiFetch } from '@/admin/lib/consultAdminApiClient'
import React, { useCallback, useEffect, useState } from 'react'
import { AlertCircle, ExternalLink, RefreshCw } from 'lucide-react'

function integer(value) { return Number(value || 0).toLocaleString('pt-BR') }
function decimal(value) { return Number(value || 0).toLocaleString('pt-BR', { maximumFractionDigits: 1 }) }
function percent(value) { return (Number(value || 0) * 100).toLocaleString('pt-BR', { maximumFractionDigits: 2 }) + '%' }

function reportRange() {
  const end = new Date()
  end.setUTCDate(end.getUTCDate() - 3)
  const start = new Date(end)
  start.setUTCDate(start.getUTCDate() - 29)
  return { startDate: start.toISOString().slice(0, 10), endDate: end.toISOString().slice(0, 10) }
}

export default function ConsultIndexingReport({ session }) {
  const [pages, setPages] = useState([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [generatedAt, setGeneratedAt] = useState('')
  const [urls, setUrls] = useState([])
  const [inspection, setInspection] = useState([])
  const [inspecting, setInspecting] = useState(false)
  const [inspectionError, setInspectionError] = useState('')
  const [manualUrls, setManualUrls] = useState('')

  const load = useCallback(async () => {
    if (!session?.access_token) return
    setLoading(true)
    setError('')
    try {
      const range = reportRange()
      const query = new URLSearchParams({ ...range, source: 'search' })
      const response = await consultApiFetch('/api/figueira-admin/reports?' + query.toString(), {
        headers: { Authorization: 'Bearer ' + session.access_token },
        cache: 'no-store',
      })
      const data = await response.json()
      if (!response.ok) throw new Error(data.error || 'Não foi possível consultar as páginas no Search Console.')
      if (data.searchConsole?.status !== 'available') throw new Error(data.searchConsole?.pageError || 'O Search Console não retornou páginas para este domínio.')
      setPages(data.searchConsole.pages || [])
      setGeneratedAt(data.generatedAt || '')
    } catch (err) {
      setError(err.message || 'Não foi possível consultar as páginas no Search Console.')
    } finally {
      setLoading(false)
    }
  }, [session?.access_token])


  async function callInspection(body) {
    const response = await consultApiFetch('/api/figueira-admin/indexing', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + session.access_token },
      body: JSON.stringify(body),
    })
    const data = await response.json()
    if (!response.ok) throw new Error(data.error || 'Falha ao consultar a indexação.')
    return data
  }
  async function getSitemap() {
    setInspecting(true); setInspectionError('')
    try {
      const data = await callInspection({ fromSitemaps: true })
      setUrls(data.urls || [])
      if (!data.urls?.length) setInspectionError('O sitemap não retornou URLs. ' + (data.warnings || []).join(' '))
    } catch (err) { setInspectionError(err.message) }
    finally { setInspecting(false) }
  }
  async function inspect() {
    const requested = [...new Set([...manualUrls.split(/[\n,;]+/), ...(urls.length ? urls.slice(0, 10) : [])].map(x => x.trim()).filter(Boolean))].slice(0, 10)
    if (!requested.length) { setInspectionError('Informe uma URL ou consulte primeiro o sitemap.'); return }
    setInspecting(true); setInspectionError('')
    try {
      const result = await callInspection({ urls: requested })
      setInspection(result.results || [])
      const base = import.meta.env.VITE_ADMIN_SUPABASE_URL?.replace(/\/$/, '')
      const key = import.meta.env.VITE_ADMIN_SUPABASE_PUBLISHABLE_KEY
      if (base && key && result.results?.length) {
        const rows = result.results.map(item => ({
          client_id: '0b88061b-676d-48fb-846a-2483b0cf8284',
          project_id: '6bf62bce-b7ff-46f1-84e9-07c54689a8e4',
          url: item.url, verdict: item.status,
          coverage_state: item.coverageState || null, indexing_state: item.indexingState || null,
          page_fetch_state: item.pageFetchState || null, google_canonical: item.googleCanonical || null,
          user_canonical: item.userCanonical || null,
          inspection: item, request_status: item.status === 'error' ? 'error' : 'completed',
          checked_at: item.inspectedAt || new Date().toISOString()
        }))
        const saved = await fetch(base + '/rest/v1/indexing_inspections', {
          method: 'POST', headers: { apikey: key, Authorization: 'Bearer ' + session.access_token, 'Content-Type': 'application/json', Prefer: 'return=minimal' },
          body: JSON.stringify(rows),
        })
        if (!saved.ok) setInspectionError('Inspeção concluída, mas não foi possível gravar o histórico no Supabase.')
      }
    } catch (err) { setInspectionError(err.message) }
    finally { setInspecting(false) }
  }

  useEffect(() => { load() }, [load])

  return <section className="consult-admin-module">
    <div className="consult-admin-module-heading">
      <div>
        <p className="consult-admin-kicker">Figueira · Search Console</p>
        <h2>Indexação de páginas</h2>
        <p>Páginas do domínio figueiramarketing.com.br que apareceram na Pesquisa Google nos últimos 30 dias.</p>
      </div>
      <button type="button" onClick={load} disabled={loading} className="consult-admin-button"><RefreshCw size={15}/> Atualizar páginas</button>
    </div>
    <div className="consult-admin-info">O quadro de desempenho abaixo lista páginas com impressões, não páginas necessariamente indexadas. Para um diagnóstico de indexação, use a inspeção individual do Google acima. Ausência de impressões não comprova desindexação.</div>
    <div className="consult-admin-panel" style={{ padding: 16, marginBlock: 12 }}>
      <h3>Inspeção individual do Google</h3>
      <p style={{ marginBlock: 8 }}>Consultar o sitemap público não confirma indexação. A inspeção oficial utiliza a API de URL Inspection e precisa de uma credencial Google autorizada a essa propriedade.</p>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginBottom: 10 }}>
        <button type="button" onClick={getSitemap} disabled={inspecting} className="consult-admin-button">Buscar URLs do sitemap</button>
        <button type="button" onClick={inspect} disabled={inspecting} className="consult-admin-button consult-admin-button-primary">Inspecionar até 10 URLs</button>
      </div>
      <label htmlFor="consult-indexing-urls">URLs específicas (uma por linha)</label>
      <textarea id="consult-indexing-urls" className="consult-admin-input" style={{ width: '100%', display: 'block', minHeight: 72 }} placeholder="https://figueiramarketing.com.br/blog/exemplo" value={manualUrls} onChange={event => setManualUrls(event.target.value)}/>
      {urls.length > 0 && <p>URLs encontradas no sitemap: <b>{urls.length}</b>. A inspeção utiliza as primeiras 10, além das URLs específicas informadas, até o limite de 10 por chamada.</p>}
      {inspectionError && <div role="alert" className="consult-admin-alert consult-admin-alert-error">{inspectionError}</div>}
      {inspection.length > 0 && <div className="consult-admin-table-wrap"><table className="consult-admin-table"><thead><tr><th>URL</th><th>Veredito Google</th><th>Cobertura</th><th>Último rastreamento</th></tr></thead><tbody>
        {inspection.map((item,i) => <tr key={item.url+i}><td><a href={item.inspectionUrl || item.url} target="_blank" rel="noreferrer">{item.url}</a></td><td>{item.status || '—'}</td><td>{item.coverageState || item.message || '—'}</td><td>{item.lastCrawlTime ? new Date(item.lastCrawlTime).toLocaleString('pt-BR') : '—'}</td></tr>)}
      </tbody></table></div>}
    </div>
    {generatedAt && <p className="consult-admin-report-meta">Consulta atualizada em {new Date(generatedAt).toLocaleString('pt-BR')}</p>}
    {error && <div role="alert" className="consult-admin-alert consult-admin-alert-error"><AlertCircle size={17}/>{error}</div>}
    {loading && <div className="consult-admin-panel-state">Consultando páginas do Search Console…</div>}
    {!loading && !error && pages.length === 0 && <div className="consult-admin-panel-state">O Search Console não registrou páginas com impressões neste período.</div>}
    {!loading && pages.length > 0 && <div className="consult-admin-table-wrap">
      <table className="consult-admin-table">
        <thead><tr><th>Página</th><th>Cliques</th><th>Impressões</th><th>CTR</th><th>Posição média</th></tr></thead>
        <tbody>{pages.map((row, index) => <tr key={row.key || index}>
          <td><a href={row.key} target="_blank" rel="noreferrer">{row.key}<ExternalLink size={12}/></a></td>
          <td>{integer(row.clicks)}</td><td>{integer(row.impressions)}</td><td>{percent(row.ctr)}</td><td>{decimal(row.position)}</td>
        </tr>)}</tbody>
      </table>
    </div>}
  </section>
}
