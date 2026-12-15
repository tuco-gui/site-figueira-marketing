import React, { useState } from 'react'
import { Menu, X } from 'lucide-react'

const LOGO = '/figueira-blog/logo.png'
const NAV = [
  ['Home', '/'],
  ['Soluções', '/#solucoes'],
  ['Stack Digital', '/stack-digital'],
  ['Cases', '/cases'],
  ['Blog', '/blog'],
  ['Sobre', '/sobre'],
]

function FigueiraBrand() {
  return <span className="relative flex h-12 items-center overflow-hidden rounded-xl border border-black/10 bg-white px-3">
    <span className="absolute inset-y-0 left-0 w-[4px] bg-[#C4191F]" />
    <img src={LOGO} alt="Figueira Marketing" className="h-9 w-auto" />
  </span>
}

// Cabecalho do admin: mesma estrutura do admin da Figueira, com o menu do site da Figueira.
export function ConsultHeader({ adminAuthenticated = false, onAdminLogout = () => {} }) {
  const [open, setOpen] = useState(false)
  const link = 'text-sm font-medium text-white/90 transition hover:text-[#FF6B6F]'
  return <header className="sticky top-0 z-50 border-b border-white/10 text-white backdrop-blur" style={{ backgroundColor: 'rgba(17,17,17,.97)', color: '#fff' }}>
    <div className="mx-auto flex h-[72px] max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8">
      <a href="/" className="flex items-center" aria-label="Página inicial da Figueira Marketing"><FigueiraBrand /></a>
      <nav className="hidden items-center gap-6 xl:flex" aria-label="Menu principal">
        {NAV.map(([label, href]) => <a key={label} href={href} className={link}>{label}</a>)}
        <a href="/admin" className={link}>Admin</a>
        <a href="/contato" className="inline-flex min-h-10 items-center rounded-xl bg-[#C4191F] px-4 text-sm font-extrabold text-white shadow-lg shadow-black/10">Contato</a>
        {adminAuthenticated && <button type="button" onClick={onAdminLogout} className={link}>Sair</button>}
      </nav>
      <button type="button" className="inline-flex h-11 w-11 items-center justify-center rounded-lg border border-white/15 xl:hidden" onClick={() => setOpen(v => !v)} aria-label={open ? 'Fechar menu' : 'Abrir menu'} aria-expanded={open} aria-controls="figueira-internal-mobile-menu">{open ? <X size={20} /> : <Menu size={20} />}</button>
    </div>
    {open && <div id="figueira-internal-mobile-menu" className="max-h-[calc(100dvh-73px)] overflow-y-auto overscroll-contain border-t border-white/10 bg-[#0a0a0a] px-4 py-5 xl:hidden"><div className="mx-auto flex max-w-7xl flex-col gap-1">
      {NAV.map(([label, href]) => <a key={label} href={href} className="rounded-lg px-3 py-3 text-sm font-semibold text-white/90 hover:bg-white/5">{label}</a>)}
      <a href="/admin" className="rounded-lg px-3 py-3 text-sm font-semibold text-white/90 hover:bg-white/5">Admin</a>
      <a href="/contato" className="rounded-lg bg-[#C4191F] px-3 py-3 text-sm font-extrabold text-white">Contato</a>
      {adminAuthenticated && <button type="button" onClick={() => { setOpen(false); onAdminLogout() }} className="rounded-lg px-3 py-3 text-left text-sm font-semibold text-white/90 hover:bg-white/5">Sair</button>}
    </div></div>}
  </header>
}

export function ConsultFooter() {
  return <footer className="bg-[#0a0a0a] text-white">
    <div className="mx-auto max-w-7xl px-4 py-8 text-sm text-white/65 sm:px-6 lg:px-8">© 2026 Figueira Marketing. Todos os direitos reservados.</div>
  </footer>
}
