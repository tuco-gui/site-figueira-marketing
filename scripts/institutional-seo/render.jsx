import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { StaticRouter } from 'react-router-dom/server.js';
import { Routes, Route } from 'react-router-dom';
import { AnimatePresence, MotionConfig } from 'framer-motion';
import SiteLayout from '../../src/components/layout/SiteLayout.jsx';
import Home from '../../src/pages/Home.jsx';
import Sobre from '../../src/pages/Sobre.jsx';
import Cases from '../../src/pages/Cases.jsx';
import Contato from '../../src/pages/Contato.jsx';
import GrowthMarketing from '../../src/pages/GrowthMarketing.jsx';
import StackDigital from '../../src/pages/StackDigital.jsx';
import PartnerLandingPage from '../../src/pages/PartnerLandingPage.jsx';
import EstrategiaGrowth from '../../src/pages/solutions/EstrategiaGrowth.jsx';
import Gestao from '../../src/pages/solutions/Gestao.jsx';
import MidiaPaga from '../../src/pages/solutions/MidiaPaga.jsx';
import Criativos from '../../src/pages/solutions/Criativos.jsx';
import PaginasConversao from '../../src/pages/solutions/PaginasConversao.jsx';
import CRM from '../../src/pages/solutions/CRM.jsx';
import Automacoes from '../../src/pages/solutions/Automacoes.jsx';
import AgentesIA from '../../src/pages/solutions/AgentesIA.jsx';
import DadosBI from '../../src/pages/solutions/DadosBI.jsx';
import Tecnologia from '../../src/pages/solutions/Tecnologia.jsx';
import SolucoesSobMedida from '../../src/pages/solutions/SolucoesSobMedida.jsx';
import Retencao from '../../src/pages/solutions/Retencao.jsx';
import { writeFileSync } from 'node:fs';
const pages = {
 '/': Home, '/sobre': Sobre, '/cases': Cases, '/contato': Contato,
 '/recursos/growth-marketing': GrowthMarketing, '/stack-digital': StackDigital,
 '/stack-digital/kommo':PartnerLandingPage,'/stack-digital/pipefy':PartnerLandingPage,'/stack-digital/zoho':PartnerLandingPage,'/stack-digital/hostinger':PartnerLandingPage,
 '/solucoes/estrategia-growth': EstrategiaGrowth, '/solucoes/gestao': Gestao,
 '/solucoes/midia-paga': MidiaPaga, '/solucoes/criativos': Criativos,
 '/solucoes/paginas-conversao': PaginasConversao, '/solucoes/crm': CRM,
 '/solucoes/automacoes': Automacoes, '/solucoes/agentes-ia': AgentesIA,
 '/solucoes/dados-bi': DadosBI, '/solucoes/tecnologia': Tecnologia,
 '/solucoes/solucoes-sob-medida': SolucoesSobMedida, '/solucoes/retencao': Retencao
};
const output = {};
for (const [path, Page] of Object.entries(pages)) {
 const html = renderToStaticMarkup(
  <StaticRouter location={path}>
   <MotionConfig reducedMotion="always" isStatic>
    <AnimatePresence initial={false}>
     <div key={path}>
      <Routes><Route element={<SiteLayout />}><Route path={path.startsWith("/stack-digital/")?"/stack-digital/:partner":path} element={<Page />} /></Route></Routes>
     </div>
    </AnimatePresence>
   </MotionConfig>
  </StaticRouter>
 );
 if (!/<h1(?:\s|>)/i.test(html) || !/<main(?:\s|>)/i.test(html) || !/<a\s[^>]*href=/i.test(html)) throw Error('Invalid institutional HTML: '+path);
 output[path]=html;
 console.log('[institutional-render]',path,html.length);
}
writeFileSync(process.argv[2], JSON.stringify(output));
