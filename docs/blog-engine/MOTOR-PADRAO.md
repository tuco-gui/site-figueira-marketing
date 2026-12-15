# Motor de blog padrão (Figueira Marketing)

**Status:** pronto em preview (branch `feat/blog-motor-padrao`), sem produção. Criado em 15/12/2026 a partir do motor da Consult.
**Regra do dono (Guilherme, 15/12/2026):** o motor feito para a Consult é o padrão de todo site que a Figueira construir. Cada site novo nasce com ele.

## O que o motor faz

| Recurso | Onde está | Como funciona |
|---|---|---|
| Gerar por tema | `server/blog-engine/motor.js` (`generateThemeArticle`), ação `motor-theme` do endpoint do editor (`server/blog-engine/motor-api.js`) | Texto livre vira artigo em **revisão**. Barra tema fora do nicho (422) e tema repetido (409). |
| Fila de temas | `public/figueira-blog/motor.js` | Até 10 temas, um por linha. Cada um passa pelo mesmo caminho do "Gerar por tema" e vira um rascunho em revisão. |
| Fontes confiáveis | `server/blog-engine/sources.js` | Lista fechada (domínios ou URLs https). Só elas entram na seção "Fontes e referências"; o servidor remove qualquer outro link. Páginas com URL completa são lidas (sem redirecionamento, 8 s, 1,5 mil caracteres) só como base de pesquisa. |
| Temas em alta | `trendCandidates` | Google Trends BR e Google Notícias, filtrados por nicho, sem vaga/sorteio/promoção, máximo 60 dias, sem repetir o que já existe. |
| Autoblog por tendências | `server/blog-engine/autoblog.js` e `autoblog-http.js`, chamados por GET em `api/institutional/blog-cron.js` | Alterna lacuna medida (Search Console/Ads) com tendência. Quarta prefere tendência, segunda e sexta preferem lacuna. Sem uma, usa a outra; sem nenhuma, usa a hipótese editorial. Nunca inventa métrica. |
| SEO 80+ | `server/blog-engine/quality.js` (`seoScore`, `ensureSeo`) | Nota de 0 a 100. Completa limites sozinho e, se ficar abaixo de 80, faz UMA otimização por IA só dos campos de SEO. |
| Anti-repetição e tamanho | `findSimilarTitle`, `expandIfShort` | Mesmo tema reescrito é barrado (70% das palavras, ou 3 palavras com um termo central). Artigo abaixo de 650 palavras ganha uma expansão. |
| Interruptor "Aguardar revisão" | painel | Neste site fica **sempre ligado e travado**: nada publica sozinho. |
| Agendamento | `vercel.json` (`crons`, caminho `/api/institutional/blog-cron`) | `0 12 * * 1,3,5` (segunda, quarta e sexta, 9h de Brasília). |

Tudo que o motor gera termina em `status = review`. Publicar continua sendo ato de um administrador, com confirmação, no editor que já existia.

## Como funciona por dentro (resumo)

1. Pauta (tema digitado, fila, tendência ou lacuna) entra em `generateThemeArticle`.
2. Valida nicho (`cfg.topicPattern`) e repetição contra títulos e termos já existentes.
3. Monta o prompt: `generationPrompt` do núcleo, regras de SEO, regras de veracidade, lista de temas já cobertos e fontes confiáveis.
4. IA devolve JSON. Categoria inválida cai numa categoria válida do site. Falha 502/503 do provedor tem uma segunda tentativa.
5. Expande se curto, remove links fora da lista, completa e pontua SEO, confere repetição do título gerado.
6. Salva como rascunho e passa para revisão. Capa visual automática (a geração de imagem por IA segue manual, como antes).

## Armazenamento sem migração

- Fontes confiáveis ficam numa linha de **rascunho** da própria tabela de artigos, com slug `config-motor-fontes-confiaveis` (JSON na primeira linha de `content_markdown`). Nunca é publicada (a leitura pública exige `status = published`) e a lista do editor a esconde.
- Não há tabela nova nem migração. Quem tem acesso de editor já pode gravá-la pelas regras de acesso que existem.

## Variáveis de ambiente

| Variável | Para quê | Obrigatória |
|---|---|---|
| `FIGUEIRA_PORTAL_ANON_KEY` | Portal do site (já existe em produção) | sim |
| `FIGUEIRA_BLOG_OPENAI_API_KEY` ou `FIGUEIRA_BLOG_GEMINI_API_KEY` / `GEMINI_API_KEY` | IA de texto | sim |
| `FIGUEIRA_BLOG_GEMINI_MODEL` | Modelo Gemini. **Defina sempre**: o padrão `gemini-2.5-flash` responde 404 para contas novas (verificado em 15/12/2026; `gemini-3.5-flash` funcionou). | recomendada |
| `FIGUEIRA_BLOG_CRON_SECRET` (40+ caracteres) | Segredo do worker e da função de armazenamento | para o autoblog |
| `CRON_SECRET` | A Vercel envia no Cron | para o autoblog |
| `FIGUEIRA_BLOG_AUTOMATION_ENABLED` | `true` liga o autoblog; qualquer outra coisa deixa desligado | para o autoblog |

## Como levar o motor para um site novo

1. Copie `server/blog-engine/` (núcleo, `quality`, `sources`, `motor`, `motor-api`, `autoblog`, `autoblog-http`, adaptadores). Plugue `motorAction` no endpoint do editor (ações `motor-*`) e `autoblogEntry` no endpoint do cron (GET). **Não crie função nova em `api/`** sem checar o limite do plano.
2. Crie o arquivo de configuração do site (modelo: `figueira-config.js`): nome, domínio, tabela, categorias com pautas, `topicPattern` (o que é do nicho) e, se quiser, `motor: { sourceHosts, coreTerms, trendDays, noise, minTermLength }`.
3. Defina os **termos centrais** do nicho em `motor.coreTerms` (palavras que, repetidas em dois títulos, indicam o mesmo assunto). Sem isso a barreira de repetição fica mais frouxa.
4. Aponte as fontes padrão do setor em `motor.sourceHosts` (portais oficiais que sempre valem).
5. Publique a função de armazenamento do autoblog (`supabase/functions/figueira-blog-autostore`, adapte a lista de categorias e a trava do projeto).
6. Adicione `crons` no `vercel.json` e deixe `FIGUEIRA_BLOG_AUTOMATION_ENABLED=false` até validar.
7. Inclua `motor.js` no painel (um `<script>`) e exponha `window.FigueiraEditor = { token, load, display, say }` no editor.
8. Rode `npm test`. Para provar no navegador, use servidor local com portal simulado e IA real (veja "Prova" abaixo).

## Cuidados que já custaram tempo

- **Vercel Hobby aceita no máximo 12 funções por deploy.** O site já usava as 12: o primeiro deploy do motor falhou com `exceeded_serverless_functions_per_deployment`. Solução aplicada: a lógica fica em `server/blog-engine/` (não conta) e entra pelos endpoints existentes. Se o site mudar para Pro, dá para separar em endpoints próprios.

- **Modelo Gemini padrão pode dar 404.** Sempre defina `FIGUEIRA_BLOG_GEMINI_MODEL`.
- **PostgREST com `return=minimal` devolve corpo vazio** (201/204): não chame `.json()` sem ler o texto antes.
- **Linha de configuração dentro da tabela de artigos** aparece em qualquer `select *`: filtre pelo prefixo `config-motor-` na lista do editor, nas pautas e no sitemap (o sitemap já filtra por `published`).
- **Preview da Vercel**: a API do editor só aceita os domínios oficiais; em `VERCEL_ENV=preview` aceita `site-figueira-marketing-*.vercel.app`. Em produção essa regra não existe.
- **A função de armazenamento antiga só aceita Search Console e Ads** como origem. Pautas por tendência exigem a função nova (`figueira-blog-autostore`).
- Tendência do Google é sinal público, não volume de busca. O prompt avisa a IA para escrever artigo próprio e evergreen e não copiar a notícia.

## Prova (15/12/2026)

- `npm test`: 40 testes (23 antigos + 17 novos), todos passando; `npm run build` completo.
- Navegador real (Chrome headless), portal simulado, IA real (Gemini 3.5 Flash): login, fontes salvas e filtradas, tema gerado em revisão (nota 90 a 100, 800 a 970 palavras), temas em alta (20 resultados), fila de 3 (1 criado, 1 barrado por repetição, 1 barrado por estar fora do nicho), linha de configuração escondida da lista.
- Prints em `evidence/` do workspace da Maria Helena.

## Volta (rollback)

O que já estava no ar não foi alterado. Produção anterior: deploy `dpl_G4ufh6uR5q9C3CAHnRaJyAdVBpmP` (commit `17dc93d`, `main`). Para desfazer depois de promover: `request_rollback` para esse deploy, ou `git revert` do merge. Para só desligar o autoblog: `FIGUEIRA_BLOG_AUTOMATION_ENABLED=false` (já é o valor atual).
