import React from 'react';
import {createRoot} from 'react-dom/client';
import {MemoryRouter} from 'react-router-dom';
import Navbar from '../../src/components/layout/Navbar.jsx';
const el=document.getElementById('institutional-blog-nav');
if(el){
 createRoot(el).render(<MemoryRouter initialEntries={[location.pathname]}><Navbar staticShell={true}/></MemoryRouter>);
 // On the server-rendered blog, router links must load the institutional page.
 el.addEventListener('click',event=>{const a=event.target.closest('a[href]');if(!a||event.metaKey||event.ctrlKey||event.shiftKey||event.altKey||a.target==='_blank')return;const url=new URL(a.href,location.href);if(url.origin===location.origin){event.preventDefault();location.assign(url.href);}},true);
}
