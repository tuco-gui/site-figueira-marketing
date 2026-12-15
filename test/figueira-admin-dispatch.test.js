import test from 'node:test'
import assert from 'node:assert/strict'
import { ACTIONS, actionFromRequest, dispatchAdminAction } from '../server/figueira-admin/dispatch.js'
import { SITE } from '../server/figueira-admin/site-config.js'

const fakeRes = () => {
  const res = { headers: {}, statusCode: 200, body: '' }
  res.status = code => { res.statusCode = code; return res }
  res.setHeader = (k, v) => { res.headers[k] = v; return res }
  res.end = body => { res.body = body; return res }
  return res
}

test('as 12 acoes do admin da Consult existem no despachante', () => {
  assert.deepEqual(Object.keys(ACTIONS).sort(), ['ai-insights', 'ai-providers', 'autoblog', 'generate-article', 'generate-social', 'generate-social-image', 'indexing', 'optimize-seo', 'reports', 'revise-article', 'seo-gaps', 'trends'])
})

test('a acao vem de req.query.action ou da URL', () => {
  assert.equal(actionFromRequest({ query: { action: 'trends' } }), 'trends')
  assert.equal(actionFromRequest({ query: { action: ['reports', 'x'] } }), 'reports')
  assert.equal(actionFromRequest({ url: '/api/figueira-admin/seo-gaps?x=1' }), 'seo-gaps')
})

test('acao desconhecida devolve 404 sem executar nada', async () => {
  for (const name of ['nao-existe', '__proto__', 'constructor', '']) {
    const res = fakeRes()
    await dispatchAdminAction({ query: { action: name }, url: '/api/figueira-admin/' + name, headers: {} }, res)
    assert.equal(res.statusCode, 404)
  }
})

test('rotas protegidas recusam chamada sem sessao (401)', async () => {
  for (const name of ['ai-providers', 'trends', 'reports', 'seo-gaps', 'generate-article']) {
    const res = fakeRes()
    await dispatchAdminAction({ method: ['generate-article', 'seo-gaps'].includes(name) ? 'POST' : 'GET', query: { action: name }, headers: {}, body: {} }, res)
    assert.ok([401, 403].includes(res.statusCode), name + ' respondeu ' + res.statusCode)
  }
})

test('a instancia usa ids da Figueira e nunca os da Consult', () => {
  assert.notEqual(SITE.clientId, '0b88061b-676d-48fb-846a-2483b0cf8284')
  assert.notEqual(SITE.projectId, '6bf62bce-b7ff-46f1-84e9-07c54689a8e4')
  assert.ok(SITE.topics.test('Como medir o custo por lead no Google Ads'))
  assert.ok(!SITE.topics.test('manutenção de tomógrafo e radioproteção'))
})
