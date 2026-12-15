// Somente a API do proprio site (mesma origem) pode receber o token do usuario.
export function consultApiFetch(path, options) {
  if (typeof path !== 'string' || !path.startsWith('/api/figueira-admin/')) {
    throw new Error('Rota da API administrativa inválida.')
  }
  const origin = window.location.origin
  const url = new URL(path, origin)
  if (url.origin !== origin || !url.pathname.startsWith('/api/figueira-admin/')) {
    throw new Error('Rota da API administrativa inválida.')
  }
  return fetch(url, { ...options, credentials: 'omit' })
}
