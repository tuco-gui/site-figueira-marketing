import React from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {StaticRouter} from 'react-router-dom/server.js';
import Navbar from '../../src/components/layout/Navbar.jsx';
import Footer from '../../src/components/layout/Footer.jsx';
import {writeFileSync} from 'node:fs';
const render=(Component)=>renderToStaticMarkup(<StaticRouter location="/blog"><Component staticShell={true}/></StaticRouter>);
writeFileSync('server/blog-engine/site-shell.generated.js','// Generated from the institutional React Navbar and Footer. Do not edit.\nexport const navbar='+JSON.stringify(render(Navbar))+';\nexport const footer='+JSON.stringify(render(Footer))+';\n');
