import React from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import '@/index.css'
import '@/admin/components/consult-admin.css'
import ConsultAdminPage from '@/admin/pages/ConsultAdminPage'

class AdminErrorBoundary extends React.Component {
  state = { failed: false }
  static getDerivedStateFromError() { return { failed: true } }
  componentDidCatch(error) { console.error('Figueira admin failed to render:', error) }
  render() {
    if (this.state.failed) return <main className="consult-admin-auth"><section className="consult-admin-auth-card"><h1>Não foi possível carregar o painel.</h1><p>Atualize a página para tentar novamente.</p><button className="consult-admin-button consult-admin-button-primary" onClick={() => window.location.reload()}>Recarregar</button><a href="/" className="consult-admin-button">Voltar ao site</a></section></main>
    return this.props.children
  }
}
createRoot(document.getElementById('root')).render(<AdminErrorBoundary><BrowserRouter><ConsultAdminPage /></BrowserRouter></AdminErrorBoundary>)
