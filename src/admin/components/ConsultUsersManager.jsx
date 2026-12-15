import React,{useEffect,useState} from 'react'
import { UserPlus, RefreshCw, ShieldCheck } from 'lucide-react'
import { CONSULT_PROJECT } from '@/admin/lib/consultAdminProject'

const url = () => import.meta.env.VITE_ADMIN_SUPABASE_URL?.replace(/\/$/,'')
const key = () => import.meta.env.VITE_ADMIN_SUPABASE_PUBLISHABLE_KEY
function headers(token, json=false) {
  return { apikey:key(), Authorization:'Bearer '+token, ...(json?{'Content-Type':'application/json'}:{}) }
}

export default function ConsultUsersManager({session}) {
  const [users,setUsers]=useState([])
  const [email,setEmail]=useState('')
  const [role,setRole]=useState('client')
  const [loading,setLoading]=useState(false)
  const [submitting,setSubmitting]=useState(false)
  const [message,setMessage]=useState('')
  const [error,setError]=useState('')

  async function load() {
    if (!session?.access_token) return
    setLoading(true);setError('')
    try {
      const params=new URLSearchParams({
        select:'user_id,role,is_active,created_at,profiles!client_users_user_id_fkey(email,full_name)',
        client_id:'eq.'+CONSULT_PROJECT.clientId,
        order:'created_at.desc'
      })
      const r=await fetch(url()+'/rest/v1/client_users?'+params,{headers:headers(session.access_token)})
      const data=await r.json()
      if(!r.ok)throw new Error(data.message||'Não foi possível carregar os usuários.')
      setUsers(data)
    }catch(e){setError(e.message)}finally{setLoading(false)}
  }
  useEffect(()=>{load()},[session?.access_token])

  async function act(payload){
    setSubmitting(true);setError('');setMessage('')
    try{
      const r=await fetch(url()+'/functions/v1/figueira-admin-users',{
        method:'POST',headers:headers(session.access_token,true),body:JSON.stringify(payload)
      })
      const data=await r.json().catch(()=>({}))
      if(!r.ok)throw new Error(data.error||'Não foi possível concluir a operação.')
      setMessage(data.message||'Operação concluída.')
      if(payload.action==='invite')setEmail('')
      await load()
    }catch(e){setError(e.message)}finally{setSubmitting(false)}
  }
  const isCurrent=row=>row.user_id===session?.user?.id
  return <section className="consult-admin-module">
    <div className="consult-admin-module-heading"><div><p className="consult-admin-kicker">Figueira · Administração</p><h2>Usuários e permissões</h2><p>Convites e papéis limitados ao cliente Figueira. Nenhum convite concede acesso global à Figueira.</p></div><button onClick={load} type="button" className="consult-admin-button" disabled={loading}><RefreshCw size={16}/> Atualizar</button></div>
    {error&&<div className="consult-admin-alert consult-admin-alert-error" role="alert">{error}</div>}
    {message&&<div className="consult-admin-info" role="status">{message}</div>}
    <form onSubmit={e=>{e.preventDefault();act({action:'invite',email,role})}} className="consult-admin-panel" style={{padding:16,marginBottom:20}}>
      <h3><UserPlus size={18}/> Convidar usuário</h3>
      <div style={{display:'flex',gap:10,flexWrap:'wrap',alignItems:'end'}}>
        <label style={{flex:'2 1 230px'}}>E-mail<input type="email" required className="consult-admin-input" style={{width:'100%',display:'block',marginTop:5}} value={email} onChange={e=>setEmail(e.target.value)} placeholder="nome@empresa.com"/></label>
        <label style={{flex:'1 1 130px'}}>Permissão<select className="consult-admin-input" style={{width:'100%',display:'block',marginTop:5}} value={role} onChange={e=>setRole(e.target.value)}><option value="manager">Administrador Figueira</option><option value="client">Cliente</option><option value="viewer">Leitura</option></select></label>
        <button type="submit" className="consult-admin-button consult-admin-button-primary" disabled={submitting||!email.trim()}><UserPlus size={16}/> {submitting?'Enviando...':'Enviar convite'}</button>
      </div>
      <p style={{fontSize:12,marginTop:8,color:'#64748b'}}>Para e-mails já cadastrados no Supabase, o acesso será vinculado à Figueira sem duplicar a conta. Para novos usuários, o Supabase enviará o convite de primeiro acesso.</p>
    </form>
    <div className="consult-admin-table-wrap">
      <table className="consult-admin-table"><thead><tr><th>Usuário</th><th>E-mail</th><th>Permissão</th><th>Acesso</th><th>Ação</th></tr></thead>
        <tbody>{users.map(row=><tr key={row.user_id}>
          <td>{row.profiles?.full_name||'—'}{isCurrent(row)?' (você)':''}</td>
          <td>{row.profiles?.email||'—'}</td>
          <td><select disabled={submitting||isCurrent(row)||row.role==='owner'} aria-label={'Permissão de '+(row.profiles?.email||'usuário')} value={row.role} onChange={e=>act({action:'update',userId:row.user_id,role:e.target.value,is_active:row.is_active})}><option value="owner">Proprietário</option><option value="manager">Administrador Figueira</option><option value="client">Cliente</option><option value="viewer">Leitura</option></select></td>
          <td>{row.is_active?'Ativo':'Desativado'}</td>
          <td><button type="button" className="consult-admin-button" disabled={submitting||isCurrent(row)||row.role==='owner'} onClick={()=>act({action:'update',userId:row.user_id,role:row.role,is_active:!row.is_active})}><ShieldCheck size={15}/>{row.is_active?'Desativar':'Ativar'}</button></td>
        </tr>)}</tbody>
      </table>
      {!loading&&users.length===0&&<p className="consult-admin-panel-state">Nenhum usuário vinculado.</p>}
    </div>
  </section>
}