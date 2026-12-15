import { createClient } from 'npm:@supabase/supabase-js@2.58.0';
const CLIENT = '5f1d2a64-8a7e-4c1b-9d0e-6b1f0c3e7a11';
const PROJECT = '9c3b7e52-41d8-4f6a-8a25-d2e6b4f1c733';
const FIXED_ORIGINS = new Set([
  'https://www.figueiramarketing.com.br',
  'https://figueiramarketing.com.br'
]);
// Previews da Vercel do projeto do site da Figueira (nunca outros projetos)
const PREVIEW = /^https:\/\/site-figueira-marketing[a-z0-9-]*\.vercel\.app$/;
const allowedOrigins = { has: (o)=>FIXED_ORIGINS.has(o) || PREVIEW.test(o) };
const allowedRoles = new Set([
  'manager',
  'client',
  'viewer'
]);
const json = (status, value, headers)=>new Response(JSON.stringify(value), {
    status,
    headers: {
      ...headers,
      'Content-Type': 'application/json',
      'Cache-Control': 'no-store'
    }
  });
const fail = (message, status, headers)=>json(status, {
    error: message
  }, headers);
Deno.serve(async (req)=>{
  const origin = req.headers.get('origin') || '';
  const cors = {
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Access-Control-Allow-Headers': 'authorization, apikey, content-type',
    'Vary': 'Origin'
  };
  if (allowedOrigins.has(origin)) cors['Access-Control-Allow-Origin'] = origin;
  if (req.method === 'OPTIONS') return new Response(null, {
    status: allowedOrigins.has(origin) ? 204 : 403,
    headers: cors
  });
  if (req.method !== 'POST') return fail('Método não permitido.', 405, cors);
  if (origin && !allowedOrigins.has(origin)) return fail('Origem não autorizada.', 403, cors);
  const secret = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  const url = Deno.env.get('SUPABASE_URL');
  if (!url || !secret) return fail('Credenciais administrativas do Supabase indisponíveis.', 503, cors);
  const token = (req.headers.get('authorization') || '').replace(/^Bearer\s+/i, '').trim();
  if (!token) return fail('Sessão necessária.', 401, cors);
  const db = createClient(url, secret, {
    auth: {
      persistSession: false,
      autoRefreshToken: false
    }
  });
  const { data: auth, error: authError } = await db.auth.getUser(token);
  if (authError || !auth.user?.id) return fail('Sessão inválida.', 401, cors);
  const caller = auth.user.id;
  const [{ data: profile }, { data: membership }] = await Promise.all([
    db.from('profiles').select('platform_role,is_active').eq('id', caller).maybeSingle(),
    db.from('client_users').select('role,is_active').eq('client_id', CLIENT).eq('user_id', caller).maybeSingle()
  ]);
  const isInternal = profile?.is_active && [
    'admin',
    'staff'
  ].includes(profile.platform_role);
  const isManager = membership?.is_active && [
    'owner',
    'manager'
  ].includes(membership.role);
  if (!isInternal && !isManager) return fail('Apenas administradores da Figueira podem gerenciar usuários.', 403, cors);
  let body;
  try {
    body = await req.json();
  } catch  {
    return fail('JSON inválido.', 400, cors);
  }
  const action = String(body.action || '');
  if (action === 'invite') {
    const email = String(body.email || '').trim().toLowerCase();
    const role = String(body.role || 'client');
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254) return fail('E-mail inválido.', 400, cors);
    if (!allowedRoles.has(role)) return fail('Papel inválido.', 400, cors);
    // Find an existing account without creating a duplicate or sending invitations to confirmed users.
    let existing = null;
    for(let page = 1; page <= 20; page++){
      const { data, error } = await db.auth.admin.listUsers({
        page,
        perPage: 200
      });
      if (error) return fail('Não foi possível localizar usuários existentes.', 502, cors);
      existing = (data.users || []).find((u)=>u.email?.toLowerCase() === email) || null;
      if (existing || (data.users || []).length < 200) break;
    }
    let invited = false;
    let userId = existing?.id;
    if (!userId) {
      const { data, error } = await db.auth.admin.inviteUserByEmail(email, {
        redirectTo: 'https://www.figueiramarketing.com.br/admin?reset_password=1'
      });
      if (error || !data.user) return fail(error?.message || 'O convite não foi enviado.', error?.status || 502, cors);
      userId = data.user.id;
      invited = true;
    }
    const { data: foundProfile, error: findError } = await db.from('profiles').select('id,platform_role').eq('id', userId).maybeSingle();
    if (findError) return fail('Erro ao consultar o perfil.', 502, cors);
    if (!foundProfile) {
      const { error } = await db.from('profiles').insert({
        id: userId,
        email,
        platform_role: 'client',
        is_active: true,
        must_change_password: invited
      });
      if (error) return fail('Convite criado, mas o perfil não foi vinculado. ' + error.message, 502, cors);
    }
    const { error } = await db.from('client_users').upsert({
      client_id: CLIENT,
      user_id: userId,
      role,
      is_active: true
    }, {
      onConflict: 'client_id,user_id'
    });
    if (error) return fail('Perfil encontrado, mas o acesso à Figueira não foi vinculado: ' + error.message, 502, cors);
    return json(200, {
      ok: true,
      email,
      role,
      invited,
      message: invited ? 'Convite enviado e acesso à Figueira concedido.' : 'Usuário já cadastrado: acesso à Figueira concedido. Se necessário, use Recuperar senha.'
    }, cors);
  }
  if (action === 'update') {
    const memberId = String(body.userId || '');
    const role = String(body.role || '');
    const active = body.is_active;
    if (!/^[0-9a-f-]{36}$/i.test(memberId)) return fail('Usuário inválido.', 400, cors);
    if (memberId === caller) return fail('Não é permitido alterar seu próprio acesso.', 403, cors);
    if (!allowedRoles.has(role) || typeof active !== 'boolean') return fail('Papel ou estado inválido.', 400, cors);
    const { data: current, error: currentError } = await db.from('client_users').select('role').eq('client_id', CLIENT).eq('user_id', memberId).maybeSingle();
    if (currentError || !current) return fail('Usuário não pertence à Figueira.', 404, cors);
    if (current.role === 'owner') return fail('O proprietário não pode ser alterado por este painel.', 403, cors);
    const { error } = await db.from('client_users').update({
      role,
      is_active: active
    }).eq('client_id', CLIENT).eq('user_id', memberId);
    if (error) return fail('Não foi possível atualizar o usuário.', 502, cors);
    return json(200, {
      ok: true,
      message: 'Permissões atualizadas.'
    }, cors);
  }
  return fail('Ação inválida.', 400, cors);
});
