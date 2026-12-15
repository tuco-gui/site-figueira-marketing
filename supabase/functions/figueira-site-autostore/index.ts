import { createClient } from 'npm:@supabase/supabase-js@2.58.0';
const CLIENT = '5f1d2a64-8a7e-4c1b-9d0e-6b1f0c3e7a11';
const PROJECT = '9c3b7e52-41d8-4f6a-8a25-d2e6b4f1c733';
const HASH = '9798e8f17902e2e3f1137092b3eb0a1ad90e516718162a4eae63e2b2b555afa1';
const norm = (x)=>String(x || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
const send = (status, data)=>new Response(JSON.stringify(data), {
    status,
    headers: {
      'Content-Type': 'application/json',
      'Cache-Control': 'no-store'
    }
  });
async function verify(req) {
  const value = req.headers.get('x-figueira-cron-secret') || '';
  if (value.length !== 64 || !/^[0-9a-f]+$/i.test(value)) return false;
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value));
  const hex = Array.from(new Uint8Array(digest)).map((n)=>n.toString(16).padStart(2, '0')).join('');
  let diff = 0;
  for(let i = 0; i < HASH.length; i++)diff |= HASH.charCodeAt(i) ^ hex.charCodeAt(i);
  return diff === 0;
}
Deno.serve(async (req)=>{
  if (req.method !== 'POST') return send(405, {
    error: 'Método não permitido'
  });
  if (!await verify(req)) return send(401, {
    error: 'Sem autorização'
  });
  const url = Deno.env.get('SUPABASE_URL');
  const key = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  if (!url || !key) return send(503, {
    error: 'Configuração de banco indisponível'
  });
  const db = createClient(url, key, {
    auth: {
      persistSession: false,
      autoRefreshToken: false
    }
  });
  let payload = {};
  try {
    payload = await req.json();
  } catch  {
    return send(400, {
      error: 'JSON inválido'
    });
  }
  if (payload.action === 'list') {
    const { data, error } = await db.from('site_posts').select('id,title,slug,status,metadata').eq('client_id', CLIENT).eq('project_id', PROJECT).limit(500);
    if (error) return send(502, {
      error: 'Falha ao verificar artigos existentes'
    });
    const { data: insights } = await db.from('seo_insights').select('id,title,summary,source,article_brief,status,generated_post_id,priority').eq('client_id', CLIENT).eq('project_id', PROJECT).order('created_at', {
      ascending: false
    }).limit(100);
    const snapshots = {};
    for (const source of [
      'search_console',
      'ga4',
      'google_ads'
    ]){
      const { data: stored } = await db.from('analytics_snapshots').select('metrics,period_start,period_end,generated_at').eq('client_id', CLIENT).eq('project_id', PROJECT).eq('source', source).eq('status', 'available').order('generated_at', {
        ascending: false
      }).limit(30);
      const usable = (stored || []).filter((record)=>source === 'search_console' ? record.metrics?.siteUrl === 'https://www.figueiramarketing.com.br/' && record.metrics?.status === 'available' && Array.isArray(record.metrics?.queries) : source === 'ga4' ? record.metrics?.ga4?.status === 'available' : Array.isArray(record.metrics?.rows));
      const periodDays = (record)=>Math.round((Date.parse(record.period_end + 'T00:00:00Z') - Date.parse(record.period_start + 'T00:00:00Z')) / 86400000) + 1;
      const valid = usable.find((record)=>periodDays(record) === 30) || usable[0];
      if (valid) snapshots[source] = {
        metrics: valid.metrics,
        period: {
          startDate: valid.period_start,
          endDate: valid.period_end
        },
        generatedAt: valid.generated_at
      };
    }
    return send(200, {
      posts: data || [],
      insights: insights || [],
      snapshots
    });
  }
  if (payload.action !== 'save') return send(400, {
    error: 'Ação inválida'
  });
  const article = payload.article || {};
  const insight = payload.insight || {};
  const term = String(insight.term || '').trim().slice(0, 200);
  const title = String(article.title || '').trim().slice(0, 180);
  const body = String(article.content_markdown || '').trim().slice(0, 30000);
  if (!term || !title || body.length < 120) return send(422, {
    error: 'Artigo ou insight incompleto'
  });
  const allowed = /marketing|growth|seo|search console|google ads|meta ads|tr[aá]fego|an[uú]ncio|m[ií]dia|crm|funil|vendas?|comercial|lead|automa[cç]|intelig[eê]ncia artificial|agentes? de ia|chatbot|analytics|tag manager|dados|bi\b|cac\b|ltv\b|roas\b|roi\b|landing page|site|convers[aã]o|posicionamento|reten[cç]|neg[oó]cio|gest[aã]o|crescimento|prop[oó]sito|whatsapp|instagram|conte[uú]do|copy|branding|marca/i;
  if (!allowed.test(term + ' ' + title)) return send(422, {
    error: 'Tema fora do nicho'
  });
  const { data: posts, error: queryError } = await db.from('site_posts').select('id,title,slug,metadata').eq('client_id', CLIENT).eq('project_id', PROJECT).limit(500);
  if (queryError) return send(502, {
    error: 'Falha de deduplicação'
  });
  const keyterm = norm(term);
  const exists = (posts || []).find((x)=>norm(x.metadata?.source_term) === keyterm || norm(x.title) === norm(title) || norm(x.slug) === norm(article.slug));
  if (exists) return send(200, {
    status: 'duplicate',
    postId: exists.id
  });
  const slugBase = String(article.slug || title).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 100);
  const slug = (posts || []).some((x)=>x.slug === slugBase) ? slugBase + '-' + crypto.randomUUID().slice(0, 6) : slugBase;
  const metadata = {
    keywords: Array.isArray(article.keywords) ? article.keywords.slice(0, 10) : [
      term
    ],
    tags: Array.isArray(article.tags) ? article.tags.slice(0, 10) : [
      term
    ],
    seo_intro: String(article.seo_intro || '').slice(0, 800),
    og_title: String(article.og_title || article.seo_title || title).slice(0, 100),
    og_description: String(article.og_description || article.seo_description || '').slice(0, 200),
    ...(/^https:\/\/www\.figueiramarketing\.com\.br\/[\w\-./?=&%]+$/.test(String(article.og_image || '')) ? { og_image: String(article.og_image).slice(0, 300) } : {}),
    cta_text: 'Fale com a Figueira',
    cta_link: '/#contato',
    allow_indexing: false,
    generated_from: 'automatic_insight',
    source_term: term,
    source_kind: String(insight.source || 'search_console'),
    source_metrics: insight.metrics || {},
    generated_at: new Date().toISOString(),
    requires_human_review: true
  };
  const { data, error } = await db.from('site_posts').insert({
    client_id: CLIENT,
    project_id: PROJECT,
    title,
    slug,
    excerpt: String(article.excerpt || '').slice(0, 600),
    content_markdown: body,
    seo_title: String(article.seo_title || title).slice(0, 60),
    seo_description: String(article.seo_description || article.excerpt || '').slice(0, 160),
    category: String(article.category || 'Growth Marketing').slice(0, 100),
    author: 'Figueira Marketing',
    status: 'review',
    is_public: false,
    published_at: null,
    source_url: null,
    metadata
  }).select('id,title,status').single();
  if (error) return send(502, {
    error: 'Não foi possível salvar o rascunho: ' + error.message
  });
  return send(200, {
    status: 'created',
    post: data
  });
});
