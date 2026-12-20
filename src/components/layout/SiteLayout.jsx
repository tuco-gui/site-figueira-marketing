import React, { useEffect, useState } from "react";
import { Outlet, useLocation } from "react-router-dom";
import Navbar from "./Navbar";
import Footer from "./Footer";

export default function SiteLayout() {
  const { pathname } = useLocation();
  const [consent, setConsent] = useState(() => { try { return localStorage.getItem("figueira-analytics-consent"); } catch { return null; } });
  useEffect(() => {
    if (consent !== "accepted") return;
    if (!["www.figueiramarketing.com.br","figueiramarketing.com.br"].includes(window.location.hostname)) return;
    window.__figueiraStartConsent?.();
  }, [consent]);
  useEffect(() => {
    if (consent !== "accepted") return;
    const track = e => {
      if (!window.__figueiraConsentReady) return;
      const a = e.target.closest?.("a[href]");
      if (!a) return;
      const href = a.getAttribute("href") || "";
      let event = /^(https:\/\/(wa\.me|api\.whatsapp\.com)\/)/i.test(href) ? "figueira_whatsapp" : href.startsWith("mailto:") ? "figueira_email" : null;
      if (!event) {
        try { const url = new URL(href, window.location.href); if (url.origin === window.location.origin && url.pathname.replace(/\/$/, "") === "/contato") event = "figueira_cta_contact"; } catch {}
      }
      if (event) window.dataLayer?.push({event});
    };
    document.addEventListener("click",track,true);
    return () => document.removeEventListener("click",track,true);
  }, [consent]);
  useEffect(() => {
    if (consent !== "accepted") return;
    const thresholds = [25,50,75,90,100];
    const reached = new Set();
    const scroll = () => {
      if (!window.__figueiraConsentReady) return;
      const max = document.documentElement.scrollHeight - window.innerHeight;
      if (max <= 1 || window.scrollY <= 0) return;
      const depth = max - window.scrollY <= 2 ? 100 : Math.min(100,window.scrollY/max*100);
      for (const threshold of thresholds) {
        if (depth >= threshold && !reached.has(threshold)) {
          reached.add(threshold);
          window.dataLayer?.push({event:"figueira_scroll_"+threshold});
        }
      }
    };
    window.addEventListener("scroll",scroll,{passive:true});
    return () => window.removeEventListener("scroll",scroll);
  }, [consent,pathname]);
  const choose = value => { try { localStorage.setItem("figueira-analytics-consent",value); } catch {} setConsent(value); if(value === "rejected") { const loaded = Boolean(document.getElementById("figueira-gtm")); window.__figueiraRevokeConsent?.(); if(loaded) window.location.reload(); } };
  return (
    <div className="min-h-screen flex flex-col figueira-institutional" style={{"--accent":"145 100% 25%"}}>
      <Navbar />
      <main className="flex-1">
        <Outlet />
      </main>
      <Footer />
      {consent === null ? <aside role="region" aria-label="Preferências de cookies" className="fixed bottom-0 inset-x-0 z-50 bg-white text-black border-t p-4 shadow-lg"><p className="text-sm mb-2">Usamos recursos essenciais para funcionamento e formulários. Com sua autorização, usamos cookies opcionais para medir visitas, experiência e desempenho de marketing. Recusar não impede o atendimento. <a className="underline" href="/politica-de-privacidade">Política de privacidade</a>.</p><div className="flex gap-3"><button className="border rounded px-4 py-2" onClick={() => choose("rejected")}>Recusar</button><button className="border rounded px-4 py-2 bg-black text-white" onClick={() => choose("accepted")}>Aceitar</button></div></aside> : <button className="text-xs underline p-2 self-end" onClick={() => { try { localStorage.removeItem("figueira-analytics-consent"); } catch {} const loaded = Boolean(document.getElementById("figueira-gtm")); window.__figueiraRevokeConsent?.(); if(loaded) window.location.reload(); else setConsent(null); }}>Preferências de cookies</button>}
    </div>
  );
}