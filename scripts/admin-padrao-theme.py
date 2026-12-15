#!/usr/bin/env python3
"""Gera o FRONT do admin padrao (src/admin) a partir do admin ATUAL da Consult, trocando so o TEMA.
Estrutura, abas, menus e comportamento ficam IDENTICOS; muda cor, logo, nome, dominio, categorias e textos do nicho.
Reexecutavel. Origem: ~/consult-cutover/site-consult"""
import os, re, shutil
SRC = os.path.expanduser('~/consult-cutover/site-consult')
ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
DST = os.path.join(ROOT, 'src', 'admin')
TPL = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'admin-padrao-templates')
for d in ('components', 'lib', 'pages'): os.makedirs(os.path.join(DST, d), exist_ok=True)

comps = 'ConsultAdminWorkspace ConsultAdminSiteShell SitePostsAdmin ConsultInsightsHub ConsultTrendRadar ConsultLiveReports ConsultIndexingReport ConsultSocialEditor ConsultUsersManager ConsultComparisonView ConsultSearchConsoleLovable ConsultAnalyticsLovable ConsultIndexingLovable ConsultRichBlogEditor ConsultCookieNotice'.split()
for c in comps: shutil.copy(f'{SRC}/src/components/consult/{c}.jsx', f'{DST}/components/{c}.jsx')
shutil.copy(f'{SRC}/src/components/consult/consult-admin.css', f'{DST}/components/consult-admin.css')
for f in 'sitePostsAdminApi.js consultAdminAuth.js'.split(): shutil.copy(f'{SRC}/src/lib/{f}', f'{DST}/lib/{f}')
shutil.copy(f'{SRC}/src/pages/ConsultAdminPage.jsx', f'{DST}/pages/ConsultAdminPage.jsx')
shutil.copy(f'{SRC}/src/consult-admin-main.jsx', f'{ROOT}/src/figueira-admin-main.jsx')
# arquivos que a instancia escreve (projeto, cliente de API, cabecalho/rodape)
for f in ('consultAdminProject.js', 'consultAdminApiClient.js'): shutil.copy(f'{TPL}/{f}', f'{DST}/lib/{f}')
shutil.copy(f'{TPL}/ConsultAdminSiteShell.jsx', f'{DST}/components/ConsultAdminSiteShell.jsx')
shutil.copy(f'{TPL}/admin.html', f'{ROOT}/admin.html')

COLORS = {
 '#075653': '#111111', '#064946': '#0a0a0a', '#08a77f': '#c4191f', '#05d29d': '#e04348', '#8ae600': '#ff6b6f', '#b8ff51': '#ffb3b5',
 '#ff6b26': '#c4191f', '#123c3b': '#1c1c1c', '#168c76': '#c4191f', '#607d7a': '#6b6b6b', '#78908e': '#8a8a8a', '#315b58': '#3d3d3d', '#315d59': '#3d3d3d',
 '#d7e8e3': '#e3e3e3', '#d5e9e3': '#e3e3e3', '#cfe4de': '#e3e3e3', '#dcebe7': '#e3e3e3', '#dbe7e4': '#e3e3e3', '#dfebea': '#e3e3e3',
 '#466663': '#555555', '#72827f': '#8a8a8a', '#087f70': '#c4191f', '#244944': '#2b2b2b', '#daeae5': '#e3e3e3', '#cbd5d1': '#d9d9d9',
 '#173f3c': '#1c1c1c', '#173d3b': '#1c1c1c', '#153c3a': '#1c1c1c', '#0c6f68': '#c4191f', '#e6f3ef': '#f6f6f6', '#edf4f1': '#f6f6f6', '#e8f5f1': '#f6f6f6',
 '#c9ddd8': '#e3e3e3', '#365653': '#3d3d3d', '#38605c': '#3d3d3d', '#3f5e5b': '#3d3d3d', '#667b78': '#6b6b6b',
 '#e5f0ed': '#f6f6f6', '#edf6f3': '#f6f6f6', '#f0f8f4': '#f6f6f6', '#f0f8f5': '#f6f6f6', '#f4faf8': '#f6f6f6', '#f4fbfa': '#f6f6f6', '#f1f5f3': '#f6f6f6', '#e7f4f0': '#f6f6f6',
}
def theme_text(s):
    for k, v in COLORS.items(): s = re.sub(k, v, s, flags=re.I)
    s = s.replace('rgba(8,167,127,', 'rgba(196,25,31,')
    s = re.sub(r'rgba\((24,66,59|16,52,47|5,55,44|25,60,53|2,42,40),', 'rgba(0,0,0,', s)
    s = s.replace('Consult Radiometria e Qualidade S/S', 'Figueira Marketing').replace('Consult Radiometria e Qualidade', 'Figueira Marketing')
    s = s.replace('VITE_SUPABASE_PUBLISHABLE_KEY', 'VITE_ADMIN_SUPABASE_PUBLISHABLE_KEY').replace('VITE_SUPABASE_URL', 'VITE_ADMIN_SUPABASE_URL')
    s = s.replace('559383890', '566333439').replace('consult.med.br', 'figueiramarketing.com.br')
    s = s.replace('/consult/logo-oficial.png', '/figueira-blog/logo.png').replace('/consult/logo-simbolo-oficial.png', '/figueira-blog/logo.png')
    s = s.replace("'consult-social'", "'figueira-social'").replace('/consult-social/', '/figueira-social/')
    s = s.replace("/functions/v1/consult-users", "/functions/v1/figueira-admin-users")
    s = s.replace("clientSlug: 'consult'", "clientSlug: 'figueira'")
    s = re.sub(r"(?<![\w/.-])Consult(?![\w-])", 'Figueira', s)
    s = s.replace('da Consult', 'da Figueira')
    return s
SPECIFIC = {
 'components/SitePostsAdmin.jsx': [
  ("['Proteção Radiológica', 'Controle de Qualidade', 'Física Médica', 'Engenharia Clínica', 'Normas e Legislação', 'Treinamentos', 'Inteligência Artificial']", "['Growth Marketing', 'SEO e Sites', 'Mídia Paga', 'CRM e Vendas', 'Automação e IA', 'Dados e BI', 'Gestão e Propósito']"),
  ("'Diagnóstico por Imagem'", "'Growth Marketing'"), ("'Física Médica'", "'Growth Marketing'"),
  ("para gestores de clínicas e hospitais", "para empresários e gestores"),
  ("Fotografia profissional de clínica de radiodiagnóstico, física médica ou controle de qualidade, ambiente clínico moderno e iluminação natural", "Fotografia profissional de escritório moderno, equipe comercial analisando resultados, iluminação natural"),
  ("manutenção preventiva de equipamentos médicos\\ngerenciamento de tecnologia em saúde\\ncontrole de qualidade em mamografia", "como medir o custo por lead qualificado\\nCRM e funil de vendas para pequenas empresas\\nGoogle Ads ou Meta Ads: como escolher"),
 ],
 'components/ConsultAdminWorkspace.jsx': [("'Diagnóstico por Imagem'", "'Growth Marketing'")],
 'components/ConsultTrendRadar.jsx': [("Física Médica, radiometria, proteção radiológica, qualidade em diagnóstico por imagem e engenharia clínica", "marketing, vendas, growth, mídia paga, SEO, CRM, automação e inteligência artificial para negócios")],
 'components/ConsultSocialEditor.jsx': [("Usa exclusivamente a chave OpenAI configurada no servidor da Consult; não utiliza créditos do Lovable.", "Usa o provedor de IA configurado no servidor da Figueira; não utiliza créditos do Lovable."), ('<option value="openai">ChatGPT</option>', '<option value="openai">Gemini</option>')],
}
SPECIFIC['pages/ConsultAdminPage.jsx'] = [("""  useEffect(() => {
    if (window.location.hostname === 'site-consult-homologacao-xgyl.vercel.app') {
      window.location.replace('https://site-consult-homologacao.vercel.app' + window.location.pathname + window.location.search + window.location.hash)
    }
  }, [])
""", "")]
SPECIFIC['components/SitePostsAdmin.jsx'] += [("ChatGPT {aiProviders?.openai", "Gemini {aiProviders?.openai")]

def fix_paths(s):
    s = s.replace('@/components/consult/consult-admin.css', '@/admin/components/consult-admin.css')
    s = s.replace('@/components/consult/', '@/admin/components/').replace('@/lib/', '@/admin/lib/')
    s = s.replace('@/pages/ConsultAdminPage', '@/admin/pages/ConsultAdminPage').replace('/api/consult/', '/api/figueira-admin/')
    return s

targets = [f'{DST}/{p}' for p in ['components/' + c + '.jsx' for c in comps] + ['components/consult-admin.css', 'lib/sitePostsAdminApi.js', 'lib/consultAdminAuth.js', 'pages/ConsultAdminPage.jsx']] + [f'{ROOT}/src/figueira-admin-main.jsx']
for t in targets:
    s = open(t, encoding='utf8').read()
    s = fix_paths(s)
    rel = os.path.relpath(t, DST)
    for old, new in SPECIFIC.get(rel, []):
        if old not in s: print('AVISO: nao achei em', rel, '->', old[:50])
        s = s.replace(old, new)
    s = theme_text(s)
    open(t, 'w', encoding='utf8').write(s)
for t in (f'{DST}/lib/consultAdminProject.js', f'{DST}/lib/consultAdminApiClient.js', f'{DST}/components/ConsultAdminSiteShell.jsx'):
    s = open(t, encoding='utf8').read(); open(t, 'w', encoding='utf8').write(fix_paths(s))
print('ok')
