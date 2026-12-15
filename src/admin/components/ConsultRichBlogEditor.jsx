import React, { useEffect, useRef, useState } from 'react'
import ReactQuill from 'react-quill'
import 'react-quill/dist/quill.snow.css'
import { FileText, Sparkles } from 'lucide-react'

const esc = value => String(value || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
const inline = value => esc(value)
  .replace(/\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)/g, '<a href="$2">$1</a>')
  .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
  .replace(/(?<!\*)\*([^*]+)\*(?!\*)/g, '<em>$1</em>')

export function markdownToHtml(markdown) {
  const source = String(markdown || '').replace(/\r\n?/g, '\n')
  if (/^\s*<(?:h[1-6]|p|div|ul|ol|blockquote|figure|table)\b/i.test(source)) return source
  let html = '', list = null
  const closeList = () => { if (list) { html += '</' + list + '>'; list = null } }
  const lines = source.split('\n')
  for (const line of lines) {
    if (!line.trim()) { closeList(); continue }
    const heading = /^(#{1,3})\s+(.+)$/.exec(line)
    if (heading) { closeList(); const n = heading[1].length; html += '<h'+n+'>'+inline(heading[2])+'</h'+n+'>'; continue }
    const ul = /^\s*[-*]\s+(.+)$/.exec(line)
    const ol = /^\s*\d+[.)]\s+(.+)$/.exec(line)
    if (ul || ol) { const target = ul ? 'ul' : 'ol'; if (list !== target) { closeList(); html += '<'+target+'>'; list = target } html += '<li>'+inline((ul||ol)[1])+'</li>'; continue }
    const quote = /^>\s*(.+)$/.exec(line)
    if (quote) { closeList(); html += '<blockquote>'+inline(quote[1])+'</blockquote>'; continue }
    closeList()
    html += '<p>'+inline(line)+'</p>'
  }
  closeList()
  return html
}

export function htmlToMarkdown(html) {
  if (typeof DOMParser === 'undefined') return String(html || '').replace(/<[^>]*>/g, '')
  const doc = new DOMParser().parseFromString('<div>'+String(html || '')+'</div>', 'text/html')
  function parse(node) {
    if (node.nodeType === 3) return node.textContent || ''
    if (node.nodeType !== 1) return ''
    const tag = node.tagName.toLowerCase()
    const content = [...node.childNodes].map(parse).join('')
    if (tag === 'br') return '\n'
    if (tag === 'strong' || tag === 'b') return '**'+content+'**'
    if (tag === 'em' || tag === 'i') return '*'+content+'*'
    if (tag === 'a') { const href = node.getAttribute('href') || ''; return /^https?:\/\//.test(href) ? '['+content+']('+href+')' : content }
    if (tag === 'h1') return '# '+content.trim()+'\n\n'
    if (tag === 'h2') return '## '+content.trim()+'\n\n'
    if (tag === 'h3') return '### '+content.trim()+'\n\n'
    if (tag === 'li') return '- '+content.trim()+'\n'
    if (tag === 'blockquote') return '> '+content.trim()+'\n\n'
    if (tag === 'p' || tag === 'div') return content.trim()+'\n\n'
    if (tag === 'ul' || tag === 'ol') return '\n'+content+'\n'
    if (tag === 'img') { const src = node.getAttribute('src') || ''; return /^https?:\/\//.test(src) ? '![]('+src+')' : '' }
    return content
  }
  return [...doc.body.firstElementChild.childNodes].map(parse).join('').replace(/\n{3,}/g, '\n\n').trim()
}
const modules = {
  toolbar: [
    [{ header: [1, 2, 3, false] }],
    ['bold', 'italic', 'underline', 'strike'],
    [{ list: 'ordered' }, { list: 'bullet' }],
    [{ indent: '-1' }, { indent: '+1' }],
    ['link', 'blockquote'],
    [{ align: [] }],
    ['clean'],
  ],
}

export default function ConsultRichBlogEditor({ value, onChange, disabled, onRevise, revising }) {
  const [html, setHtml] = useState(() => markdownToHtml(value))
  const [importing, setImporting] = useState(false)
  const [markdownInput, setMarkdownInput] = useState('')
  const [revisionPrompt, setRevisionPrompt] = useState('')
  const lastSent = useRef(value)
  useEffect(() => {
    if (value !== lastSent.current) {
      setHtml(markdownToHtml(value))
      lastSent.current = value
    }
  }, [value])
  function updateHtml(next) {
    setHtml(next)
    const md = htmlToMarkdown(next)
    lastSent.current = md
    onChange(md)
  }
  return <div className="consult-rich-blog">
    <div className="consult-rich-blog-heading"><label>Conteúdo * (Editor com Formatação)</label><button type="button" className="consult-admin-button" onClick={() => setImporting(!importing)}><FileText size={15}/> {importing ? 'Ocultar' : 'Importar'} Markdown</button></div>
    {importing && <div className="consult-markdown-import">
      <strong>📝 Cole seu texto em Markdown aqui</strong>
      <p>Cole o texto gerado pela IA e clique em “Converter”.</p>
      <textarea rows={8} className="consult-admin-input" value={markdownInput} onChange={e => setMarkdownInput(e.target.value)} placeholder="## Título e texto formatado" />
      <button type="button" className="consult-admin-button consult-admin-button-primary" onClick={() => { if (!markdownInput.trim()) return; lastSent.current = markdownInput; onChange(markdownInput); setHtml(markdownToHtml(markdownInput)); setMarkdownInput(''); setImporting(false) }}>✨ Converter Markdown → Editor</button>
    </div>}
    {onRevise && <div className="consult-rich-revise">
      <label>Pedir ajuste à IA</label>
      <textarea className="consult-admin-input" rows={2} value={revisionPrompt} onChange={e => setRevisionPrompt(e.target.value)} disabled={disabled || revising} placeholder="Ex.: deixe o texto mais técnico, aumente o detalhamento da seção de proteção radiológica" />
      <button type="button" className="consult-admin-button consult-admin-button-primary" disabled={disabled || revising || !revisionPrompt.trim()} onClick={async () => { const ok = await onRevise(revisionPrompt); if (ok) setRevisionPrompt('') }}><Sparkles size={15}/>{revising ? 'Atualizando…' : 'Atualizar artigo com IA'}</button>
    </div>}
    <div className="consult-rich-editor-wrap"><ReactQuill theme="snow" value={html} onChange={updateHtml} readOnly={disabled} modules={modules} placeholder="Escreva o conteúdo completo do artigo com formatação... OU use o botão Importar Markdown acima!" /></div>
    <p className="consult-rich-editor-hint">💡 <strong>DICA:</strong> Gere seu texto na IA em Markdown e clique em “Importar Markdown” para colar tudo formatado automaticamente.</p>
  </div>
}
