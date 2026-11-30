import { createHmac } from 'node:crypto';
const allowedOrigin='https://www.figueiramarketing.com.br';
const portalHost='jinhjdvrjvmammumbacz.supabase.co';
const trim=(v,n)=>typeof v==='string'?v.trim().slice(0,n):'';
export default async function handler(req,res){
 res.setHeader('Cache-Control','no-store');res.setHeader('X-Content-Type-Options','nosniff');
 if(req.method!=='POST'){res.setHeader('Allow','POST');return res.status(405).json({ok:false});}
 if(req.headers.origin!==allowedOrigin||req.headers.host!=='www.figueiramarketing.com.br')return res.status(403).json({ok:false});
 if(Number(req.headers['content-length']||0)>12000)return res.status(413).json({ok:false});
 let d;try{d=typeof req.body==='string'?JSON.parse(req.body):req.body;}catch{return res.status(400).json({ok:false});}
 if(!d||typeof d!=='object'||Array.isArray(d)||JSON.stringify(d).length>12000||d.website)return res.status(400).json({ok:false});
 const id=trim(d.id,36),name=trim(d.name,120),email=trim(d.email,254).toLowerCase();
 if(!/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id)||name.length<2||!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))return res.status(400).json({ok:false});
 const url=process.env.SUPABASE_URL||process.env.VITE_SUPABASE_URL||'';
 const key=process.env.SUPABASE_SECRET_KEY||process.env.SUPABASE_SERVICE_ROLE_KEY||'';
 try{
  if(!key||new URL(url).hostname!==portalHost)return res.status(503).json({ok:false});
  const ip=String(req.headers['x-vercel-forwarded-for']||req.headers['x-forwarded-for']||'unknown').split(',')[0].trim();
  const hash=createHmac('sha256',key).update('figueira-site-lead-rate:'+ip).digest('hex');
  const isTest=email.endsWith('@example.invalid');
  const body={p_id:id,p_name:name,p_email:email,p_phone:trim(d.phone,40)||null,p_company:trim(d.company,180)||null,p_revenue:trim(d.revenue,40)||null,p_message:trim(d.message,2000)||null,p_ip_hash:hash,p_is_test:isTest};
  const headers={apikey:key,'Content-Type':'application/json'};if(key.startsWith('eyJ'))headers.Authorization='Bearer '+key;
  const r=await fetch(url.replace(/\/$/,'')+'/rest/v1/rpc/figueira_capture_site_lead',{method:'POST',headers,body:JSON.stringify(body),signal:AbortSignal.timeout(8000)});
  if(!r.ok){console.error('figueira_lead_storage_failure',r.status);return res.status(503).json({ok:false});}
  const x=await r.json();if(x.rate_limited)return res.status(429).json({ok:false});if(!x.ok)return res.status(503).json({ok:false});
  return res.status(200).json({ok:true,created:x.created,is_test:isTest});
 }catch{console.error('figueira_lead_storage_failure');return res.status(503).json({ok:false});}
}
