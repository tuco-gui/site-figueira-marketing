import React, { useEffect, useState } from "react";
import { Outlet, useLocation } from "react-router-dom";
import Navbar from "./Navbar";
import Footer from "./Footer";

export default function SiteLayout() {
  const location = useLocation();
  const [consent, setConsent] = useState(() => { try { return localStorage.getItem("figueira-analytics-consent"); } catch { return null; } });
  useEffect(() => {
    if (consent !== "accepted") return;
    if (!["www.figueiramarketing.com.br","figueiramarketing.com.br"].includes(window.location.hostname)) return;
    window.dataLayer = window.dataLayer || [];
    if (!document.getElementById("figueira-gtm")) {
      window.dataLayer.push({"gtm.start": Date.now(), event:"gtm.js"});
      const script = document.createElement("script"); script.id = "figueira-gtm"; script.async = true; script.src = "https://www.googletagmanager.com/gtm.js?id=GTM-MSTLCC2W"; document.head.appendChild(script);
    }
    window.dataLayer.push({event:"figueira_page_view",page_path:location.pathname});
  }, [consent, location.pathname]);
  useEffect(() => {
    if (consent !== "accepted") return;
    const track = e => { const a = e.target.closest?.("a[href]"); if (!a) return; const href = a.getAttribute("href") || ""; const event = /^(https:\/\/(wa\.me|api\.whatsapp\.com)\/)/i.test(href) ? "contact_whatsapp" : href.startsWith("mailto:") ? "contact_email" : null; if(event) window.dataLayer?.push({event}); };
    document.addEventListener("click",track); return () => document.removeEventListener("click",track);
  }, [consent]);
  const choose = value => { try { localStorage.setItem("figueira-analytics-consent",value); } catch {} setConsent(value); if(value === "rejected" && document.getElementById("figueira-gtm")) window.location.reload(); };
  return (
    <div className="min-h-screen flex flex-col">
      <Navbar />
      <main className="flex-1">
        <Outlet />
      </main>
      <Footer />
      {consent === null ? <aside role="region" aria-label="Preferências de cookies" className="fixed bottom-0 inset-x-0 z-50 bg-white text-black border-t p-4 shadow-lg"><p className="text-sm mb-2">Usamos cookies opcionais para medir visitas e desempenho de marketing. <a className="underline" href="/politica-de-privacidade">Política de privacidade</a>.</p><div className="flex gap-3"><button className="border rounded px-4 py-2" onClick={() => choose("rejected")}>Recusar</button><button className="border rounded px-4 py-2 bg-black text-white" onClick={() => choose("accepted")}>Aceitar</button></div></aside> : <button className="text-xs underline p-2 self-end" onClick={() => { try { localStorage.removeItem("figueira-analytics-consent"); } catch {} if(document.getElementById("figueira-gtm")) window.location.reload(); else setConsent(null); }}>Preferências de cookies</button>}
    </div>
  );
}