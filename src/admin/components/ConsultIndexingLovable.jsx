import { consultApiFetch } from '@/admin/lib/consultAdminApiClient'
import React,{useCallback,useEffect,useState} from 'react'
import {Globe,RefreshCw,ExternalLink,CheckCircle2,AlertTriangle,XCircle,FileQuestion} from 'lucide-react'
const n=x=>Number(x||0).toLocaleString('pt-BR')
export default function ConsultIndexingLovable({session}){
 const [rows,setRows]=useState([]),[loading,setLoading]=useState(false),[inspecting,setInspecting]=useState(false),[error,setError]=useState(''),[warning,setWarning]=useState('')
 const load=useCallback(async()=>{
   if(!session?.access_token)return
   setLoading(true);setError('')
   try{
     const end=new Date();end.setUTCDate(end.getUTCDate()-1)
     const start=new Date(end);start.setUTCDate(start.getUTCDate()-29)
     const params=new URLSearchParams({source:'search',startDate:start.toISOString().slice(0,10),endDate:end.toISOString().slice(0,10)})
     const response=await consultApiFetch('/api/figueira-admin/reports?'+params,{headers:{Authorization:'Bearer '+session.access_token},cache:'no-store'})
     const result=await response.json()
     if(!response.ok)throw new Error(result.error||'Falha ao consultar URLs.')
     setRows((result.searchConsole?.pages||[]).filter(x=>/^https:\/\/(?:www\.)?consult\.med\.br\//.test(x.key)).slice(0,30).map(x=>({url:x.key,title:new URL(x.key).pathname.split('/').pop()||'Home',impressions:x.impressions,clicks:x.clicks,position:x.position,verdict:'unverified',lastCrawlTime:null})))
   }catch(e){setError(e.message)}finally{setLoading(false)}
 },[session?.access_token])
 useEffect(()=>{load()},[load])
 async function inspect(){
   if(!rows.length||inspecting)return
   setInspecting(true);setWarning('')
   if(rows.length>10)setWarning('A API permite até 10 URLs por chamada. A inspeção verifica as dez primeiras da lista; as demais continuam não verificadas.')
   try{
     const r=await consultApiFetch('/api/figueira-admin/indexing',{method:'POST',headers:{Authorization:'Bearer '+session.access_token,'Content-Type':'application/json'},body:JSON.stringify({urls:rows.slice(0,10).map(x=>x.url)})})
     const data=await r.json()
     if(!r.ok)throw new Error(data.error||'Falha na inspeção do Google.')
     const map=new Map((data.results||[]).map(x=>[x.url,x]))
     setRows(prev=>prev.map(row=>({...row,...(map.get(row.url)||{}),verdict:map.get(row.url)?.status||'unverified'})))
   }catch(e){setWarning('A inspeção oficial não pôde ser executada: '+e.message+'. As URLs permanecem sem status confirmado.')}
   finally{setInspecting(false)}
 }
 const checked=rows.filter(r=>!['unverified','UNKNOWN','error'].includes(r.verdict))
 const indexed=checked.filter(r=>r.verdict==='PASS').length
 const failed=checked.filter(r=>r.verdict==='FAIL').length
 const errors=rows.filter(r=>r.verdict==='error').length
 const card=(title,value,tone)=><div className="lovable-index-stat"><span>{title}</span><strong className={tone}>{value}</strong></div>
 return <section className="lovable-report">
   <div className="lovable-report-heading"><div><h2><Globe size={20}/> Relatório de Indexação</h2><p>Inspeção de URL no Google Search Console — identifica páginas não indexadas e como resolver.</p></div><div className="lovable-report-actions"><button type="button" onClick={inspect} disabled={!rows.length||inspecting}><RefreshCw size={15}/>{inspecting?'Inspecionando…':'Reinspecionar'}</button></div></div>
   {error&&<p className="consult-admin-alert consult-admin-alert-error">{error}</p>}
   {warning&&<p className="lovable-inline-warning">{warning}</p>}
   <div className="lovable-kpis four">{card('URLs verificadas',checked.length,'')}{card('Indexadas',indexed,'green')}{card('Não indexadas',failed,'amber')}{card('Erros críticos',errors,'red')}</div>
   <section className="lovable-report-panel"><h3>Status por URL</h3>
     {loading&&<p>Carregando URLs do domínio…</p>}
     <div className="lovable-table-wrap"><table><thead><tr><th>Página</th><th>Status</th><th>Último rastreamento</th><th>Como resolver</th><th>Ação</th></tr></thead><tbody>
       {rows.map((r,i)=>{const good=r.verdict==='PASS',bad=r.verdict==='FAIL',url='https://search.google.com/search-console/inspect?'+new URLSearchParams({resource_id:'https://figueiramarketing.com.br/',id:r.url});return <tr key={r.url+i}><td title={r.url}><strong>{r.title.slice(0,38)}</strong><a href={r.url} target="_blank" rel="noreferrer">{r.url.replace(/^https?:\/\//,'').slice(0,45)}</a></td>
       <td><span className={'lovable-status '+(good?'ok':bad?'fail':'unknown')}>{good?<CheckCircle2 size={12}/>:bad?<XCircle size={12}/>:<FileQuestion size={12}/>} {good?'Indexada':bad?(r.coverageState||'Não indexada'):'Não verificado'}</span></td>
       <td>{r.lastCrawlTime?new Date(r.lastCrawlTime).toLocaleDateString('pt-BR'):'—'}</td>
       <td>{good?'Página indexada corretamente.':bad?'Verifique robots.txt, canonical e sitemap e solicite indexação.':'Solicite uma inspeção oficial para obter o estado real.'}</td>
       <td>{!good?<a className="lovable-inspect-link" href={url} target="_blank" rel="noreferrer"><ExternalLink size={13}/> Abrir no Search Console</a>:'—'}</td></tr>})}
     </tbody></table></div>{!rows.length&&!loading&&<p className="lovable-empty">Nenhuma URL retornada pelo Search Console.</p>}
   </section>
 </section>
}