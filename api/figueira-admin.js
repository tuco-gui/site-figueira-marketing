// UMA unica funcao serverless para todo o backend do admin padrao (limite de 12 funcoes da Vercel Hobby).
// Rotas: /api/figueira-admin/<acao> (reescrita em vercel.json para /api/figueira-admin?action=<acao>)  (mesmas 12 acoes do api/consult da Consult).
import { dispatchAdminAction } from '../server/figueira-admin/dispatch.js'

export default function handler(req, res) {
  return dispatchAdminAction(req, res)
}

export const config = { maxDuration: 120 }
