import React, { useState, useRef, useEffect } from "react";
import { motion } from "framer-motion";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Mail, Phone, MapPin, CheckCircle } from "lucide-react";

export default function Contato() {
  const [submitted, setSubmitted] = useState(false);
  const [revenue, setRevenue] = useState("");

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [whatsappUrl, setWhatsappUrl] = useState("");
  const formId = useRef(null);
  const started = useRef(false);
  const completed = useRef(false);
  const abandoned = useRef(false);
  const track = (event) => {
    if (window.__figueiraConsentReady) window.gtag?.("event",event,{send_to:"G-SHF8RND8CG",form_name:"institutional_contact",...(event==="qa_lead_saved"?{debug_mode:true}:{})});
  };
  const start = () => {
    if (!started.current && window.__figueiraConsentReady) {
      started.current = true;
      track("contact_form_start");
    }
  };
  useEffect(() => {
    const leave = () => {
      if (started.current && !completed.current && !abandoned.current && window.__figueiraConsentReady) {
        abandoned.current = true;
        window.gtag?.("event","contact_form_abandon",{send_to:"G-SHF8RND8CG",form_name:"institutional_contact",transport_type:"beacon"});
      }
    };
    window.addEventListener("pagehide",leave);
    return () => {window.removeEventListener("pagehide",leave);leave();};
  },[]);
  const handleSubmit = async (e) => {
    e.preventDefault();
    if (saving || completed.current) return;
    const data = new FormData(e.currentTarget);
    start();
    setError("");setSaving(true);
    formId.current ||= crypto.randomUUID();
    const lines = [
      "Olá! Vim pelo site da Figueira Marketing.",
      `Referência: FIG-${formId.current}`,
      "",
      `Nome: ${data.get("name") || ""}`,
      `E-mail: ${data.get("email") || ""}`,
      data.get("phone") ? `Telefone: ${data.get("phone")}` : null,
      data.get("company") ? `Empresa: ${data.get("company")}` : null,
      revenue ? `Faturamento: ${revenue}` : null,
      data.get("message") ? `Desafio: ${data.get("message")}` : null,
    ].filter(Boolean);

    const url = `https://wa.me/5511951783049?text=${encodeURIComponent(lines.join("\n"))}`;
    let result;
    try {
      const response = await fetch("/api/institutional/contact",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({id:formId.current,name:data.get("name"),email:data.get("email"),phone:data.get("phone"),company:data.get("company"),message:data.get("message"),revenue,website:data.get("website")})});
      result = await response.json();
      if (!response.ok || !result.ok) throw new Error("Não foi possível registrar seu contato. Tente novamente.");
    } catch(err) {
      setSaving(false);setError(err.message || "Não foi possível registrar seu contato.");setWhatsappUrl(url);
      return;
    }
    completed.current = true;
    if(result.created && !result.is_test) { track("generate_lead"); if(window.__figueiraConsentReady) window.dataLayer?.push({event:"figueira_lead_confirmed"}); }
    if(result.created && result.is_test) track("qa_lead_saved");
    setWhatsappUrl(url);
    setSaving(false);
    setSubmitted(true);
  };

  return (
    <div className="pt-24">
      <section className="py-16 lg:py-24">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-16">
            {/* Left - Info */}
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.6 }}
            >
              <span className="inline-flex items-center px-3 py-1 rounded-full bg-secondary text-xs font-mono font-medium text-muted-foreground uppercase tracking-wider mb-6">
                Contato
              </span>
              <h1 className="font-display font-black text-4xl sm:text-5xl tracking-tight leading-[0.95] mb-6">
                Vamos falar sobre o que precisa <span className="text-primary">mudar</span>?
              </h1>
              <p className="text-lg text-muted-foreground leading-relaxed mb-10">
                Conte um pouco sobre o seu negócio e o desafio atual. A primeira conversa serve para entender o cenário e ver se a Figueira pode ajudar.
              </p>

              <div className="space-y-6">
                <div className="flex items-center gap-4">
                  <div className="w-10 h-10 rounded-lg bg-primary/5 flex items-center justify-center flex-shrink-0">
                    <Mail className="w-5 h-5 text-primary" />
                  </div>
                  <div>
                    <p className="text-sm font-medium">E-mail</p>
                    <a href="mailto:contato@figueiramarketing.com.br" className="text-sm text-muted-foreground hover:underline">contato@figueiramarketing.com.br</a>
                  </div>
                </div>

                <div className="flex items-center gap-4">
                  <div className="w-10 h-10 rounded-lg bg-primary/5 flex items-center justify-center flex-shrink-0">
                    <Phone className="w-5 h-5 text-primary" />
                  </div>
                  <div>
                    <p className="text-sm font-medium">WhatsApp</p>
                    <a href="https://wa.me/5511951783049" target="_blank" rel="noopener noreferrer" className="text-sm text-muted-foreground hover:underline">+55 (11) 95178-3049</a>
                  </div>
                </div>

                <div className="flex items-center gap-4">
                  <div className="w-10 h-10 rounded-lg bg-primary/5 flex items-center justify-center flex-shrink-0">
                    <MapPin className="w-5 h-5 text-primary" />
                  </div>
                  <div>
                    <p className="text-sm font-medium">Localização</p>
                    <p className="text-sm text-muted-foreground">Atendimento em todo o Brasil</p>
                  </div>
                </div>
              </div>
            </motion.div>

            {/* Right - Form */}
            <motion.div
              initial={{ opacity: 0, x: 30 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ duration: 0.7, delay: 0.2 }}
            >
              {submitted ? (
                <div className="flex flex-col items-center justify-center h-full text-center p-8 rounded-2xl border border-border bg-secondary/30">
                  <div className="w-16 h-16 rounded-full bg-accent/10 flex items-center justify-center mb-6">
                    <CheckCircle className="w-8 h-8 text-accent" />
                  </div>
                  <h3 className="font-display font-bold text-2xl mb-3">Cadastro recebido</h3>
                  <p className="text-muted-foreground">
                    Seu contato foi registrado. Se quiser adiantar o atendimento, abra o WhatsApp e envie a mensagem.
                  </p>
                  <a href={whatsappUrl} target="_blank" rel="noopener noreferrer" className="mt-6 rounded-lg bg-accent text-accent-foreground px-6 py-3 font-semibold">Continuar no WhatsApp</a>
                </div>
              ) : (
                <form onSubmit={handleSubmit} onChange={start} className="p-8 rounded-2xl border border-border bg-white shadow-sm space-y-5">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div className="space-y-2">
                      <Label htmlFor="name">Nome completo</Label>
                      <Input id="name" name="name" placeholder="Seu nome" minLength={2} maxLength={120} required />
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="email">E-mail</Label>
                      <Input id="email" name="email" type="email" placeholder="seu@email.com" maxLength={254} required />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div className="space-y-2">
                      <Label htmlFor="phone">Telefone</Label>
                      <Input id="phone" name="phone" placeholder="(11) 99999-9999" />
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="company">Empresa</Label>
                      <Input id="company" name="company" placeholder="Nome da empresa" />
                    </div>
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="revenue">Faturamento mensal (opcional)</Label>
                    <Select onValueChange={v=>{setRevenue(v);start();}}>
                      <SelectTrigger>
                        <SelectValue placeholder="Selecione uma faixa" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="ate-100k">Até R$100k</SelectItem>
                        <SelectItem value="100-500k">R$100k a R$500k</SelectItem>
                        <SelectItem value="500k-1m">R$500k a R$1M</SelectItem>
                        <SelectItem value="1m-5m">R$1M a R$5M</SelectItem>
                        <SelectItem value="5m+">Acima de R$5M</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="message">Como podemos ajudar?</Label>
                    <Textarea id="message" name="message" placeholder="Conte sobre seu desafio de crescimento" className="h-28" />
                  </div>

                  <input name="website" tabIndex={-1} autoComplete="off" aria-hidden="true" style={{position:"absolute",left:"-10000px"}} />
                  {error && <div role="alert" className="text-red-700 text-sm">{error} <a className="underline font-medium" href={whatsappUrl} target="_blank" rel="noopener noreferrer">Falar diretamente pelo WhatsApp</a></div>}
                  <p className="text-xs text-muted-foreground">Usaremos seus dados para responder ao seu contato. Consulte nossa <a href="/politica-de-privacidade" className="underline">Política de Privacidade</a>.</p>
                  <Button
                    disabled={saving}
                    type="submit"
                    className="w-full bg-accent text-accent-foreground hover:opacity-90 transition-opacity py-3 text-base font-semibold"
                  >
                    {saving ? "Registrando..." : "Enviar contato"}
                  </Button>

                  <p className="text-xs text-muted-foreground text-center">
                    Primeira conversa sem compromisso
                  </p>
                </form>
              )}
            </motion.div>
          </div>
        </div>
      </section>
    </div>
  );
}