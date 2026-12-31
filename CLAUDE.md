# NixVet-FE — notas para o agente

Documentação de contexto de desenvolvimento para o Claude Code neste repositório. Complementa (não substitui) o que já está documentado em `DOCS/`. Atualize este arquivo quando fechar ou retomar uma iniciativa de várias sessões.

## Investigação: lentidão geral da plataforma (sessão 2026-08-25) — LEIA ANTES DE INVESTIGAR PERFORMANCE DE NOVO

Motivo da sessão: usuários reportando "cada clique demora uma eternidade" em produção, mesmo com respostas de API individualmente rápidas (50-70ms na aba Network). Sessão de investigação bem longa, com bastante caça a fantasma pelo meio — o resumo abaixo existe pra próxima sessão (ou próximo agente) não perder tempo redescobrindo os mesmos becos sem saída. Os itens de "descartado" têm evidência real por trás (prints, medição, bisecção de commit) — não é achismo.

### CORREÇÃO IMPORTANTE (mesmo dia, continuação da sessão) — o "loop infinito" ERA real, não era só a extensão

O item descartado abaixo ("Loop infinito de re-renderização... é bug da extensão") **estava errado, ou pelo menos incompleto**. O usuário insistiu, trouxe print do Gerenciador de Tarefas (Shift+Esc) nativo do Chrome **com a extensão do React DevTools desinstalada** mostrando CPU pegada em ~100-110% sustentado, subindo a cada navegação e nunca caindo — e depois um trace de CPU (Chrome Performance, 500MB) e um export de profiling do React DevTools (rodando em `yarn dev` local, 124MB) que provaram, com dado duro, um loop de re-render real e contínuo (~280 commits/segundo, sem parar, do primeiro ao último milissegundo da gravação).

**Causa raiz de verdade**: `useUnreadNotificationsCountQuery` (`src/hooks/apiHooks/useNotifications.ts`), usada pelo `NotificationsBell` — componente que fica no header, montado em **toda** página autenticada, desde o primeiro render (por isso o loop aparecia em qualquer fluxo, não só numa tela específica). O endpoint `/notifications/unread-count` devolve o envelope padrão `{ success, message, data: { count: N } }`; o interceptor do axios (`src/lib/axios.ts`) já desembrulha isso, então dentro da `queryFn` a variável `data` chegava como `{ count: N }` — um **objeto**, não um número, apesar do código pedir `api.get<number>(...)` (tipagem mentirosa, TS nunca acusou nada). O código fazia `Number(data ?? 0)` direto nesse objeto → `Number({count: N})` → **`NaN`**.

`NaN` é o detalhe que quebra tudo: o React Query decide se precisa notificar os componentes comparando resultado novo vs. anterior com `===` (`shallowEqualObjects`, em `queryObserver.ts`). `NaN === NaN` é **`false`** — sempre. Então a cada checagem (que roda a cada render, via `useEffect` interno do `useBaseQuery` que chama `observer.setOptions(...)`), a lib "achava" que o resultado tinha mudado (mesmo sendo sempre `NaN`), notificava os componentes, o que causava um novo render, que rodava a checagem de novo, que "achava" mudança de novo — loop que só parava de acelerar no limite de velocidade do próprio ciclo assíncrono de efeitos do React (~280Hz medido). **Por isso nunca apareceu o erro clássico "Maximum update depth exceeded"** — esse erro só dispara pra `setState` síncrono dentro do render; aqui o ciclo passa por `useEffect`/`useSyncExternalStore`, assíncrono, que o guard de loop do React não cobre.

**Correção aplicada**: `return Number(data?.count ?? 0);` em vez de `Number(data ?? 0)`, e o tipo genérico virou `api.get<{ count: number }>(...)`. Testado e confirmado: contador de render do React DevTools voltou de "centenas de milhares" pra dezenas normais, CPU parada de subir sozinha.

**Lição pra qualquer sessão futura de performance**:
1. **Nunca aceite "é só a extensão do React DevTools" sem testar com CPU nativa (Shift+Esc) e a extensão de fato desinstalada** (não só painel fechado — desinstalada mesmo). O teste anterior (Playwright, zero extensões, 12 renders em 40s) provavelmente não estava logado/numa rota que monta o `NotificationsBell`, ou rodou antes desse bug existir — não repita a conclusão anterior sem esse dado novo.
2. **Um contador de render do DevTools em "centenas de milhares" quase sempre significa um valor instável (tipicamente `NaN`, ou um objeto/array recriado) escapando de um `useQuery`/`useSyncExternalStore`** — não necessariamente um `setState` clássico dentro de `useEffect` sem array de dependência. Procure por comparações de igualdade quebradas, não só por loops óbvios de estado.
3. **Toda vez que um `api.get<T>()` for chamado contra uma rota que passa pelo envelope `{success, message, data}`** (a maioria das rotas migradas, ver `response-phase-1-front.md`/`response-phase-4-front.md`), o genérico `T` deve refletir o formato real de `data` — nunca assumir que virou primitivo só porque "faz sentido". Sempre conferir o payload de verdade na aba Network antes de confiar no tipo.
4. **Ferramenta que ajudou de verdade**: exportar o profiling do React DevTools (ícone de salvar, aba Profiler, com "Record why each component rendered" ligado) e parsear o JSON com Node (`dataForRoots['0'].commitData[i].updaters` dá o componente que disparou CADA commit — agregando por `displayName`, o culpado aparece na hora). Muito mais direto que decifrar um trace de CPU minificado do Chrome. **Cuidado com o tamanho**: uma gravação de ~20-30s de um loop desses gera 100-500MB de JSON — grave só 1-3s depois que o problema já estiver visivelmente acontecendo, não a sessão toda.
5. **A extensão do React DevTools trava/crasha de verdade sob esse volume de commits** (erro "Cannot add child X to parent Y... no matching node was found in the Store", ver falso-positivo abaixo) — isso é sintoma de carga real, não motivo pra descartar a investigação.

### Causas reais, confirmadas com dado (não teoria)

1. **`fetchAllListPages` buscava página por página, sequencialmente** (`src/lib/pagination.ts`, usada por 16 hooks — pacientes, tutores, exames, áreas de exame, doenças, procedimentos, etc.). Visto ao vivo: 6 páginas de `/exams` a ~1s cada = ~8s somados só pra popular um filtro. **Corrigido**: agora busca em lotes paralelos (6 por vez). Já commitado.
2. **Lista de notificações sem limite no front** (`(app)/layout.tsx`, `NotificationsBell`). O backend tem um bug real (fora deste repo) que fica recriando o alerta "conversa aguardando resposta" do WhatsApp a cada ~5min pra uma mesma conversa travada, sem nunca marcar as anteriores como resolvidas nem deduplicar — isso já acumulou milhares de notificações "não lidas" pra uma clínica de teste. O front tentava renderizar a lista inteira de uma vez. **Corrigido no front** (trava defensiva em 50 itens, `visibleList = list.slice(0, 50)`), mas a causa raiz é backend — falta o mesmo dedupe que o alerta de `low_stock` já tem (`ClinicNotificationsService.existsUnreadFor`) pro tipo `conversation_alert`. Já commitado no front; **backend segue pendente**.
3. **Bundle sem code-splitting**: zero uso de `next/dynamic` no projeto inteiro antes desta sessão. `recharts` (6 páginas) e `@xyflow/react` (editor de chatbot-workflows) entravam inteiros no bundle da rota. **Corrigido**: gráficos e o editor visual agora são `dynamic(..., { ssr: false })`. `/chatbot-workflows/[id]` caiu de 272kB → 163kB de First Load JS; as páginas de financeiro com gráfico caíram ~100kB cada. Já commitado.
4. **Zero `loading.tsx`** em todo o app (nenhum route-level Suspense boundary). Adicionado um genérico em `(app)/loading.tsx` + um específico em `(app)/settings/loading.tsx` (pra não fazer a sidebar de Configurações sumir/reaparecer a cada troca de sub-rota). Já commitado.
5. **Fonte customizada "InterDoFigma" carregada errado** (`src/app/globals.css`): um `@font-face` cru apontando pra um TTF de 854KB em `public/fonts/`, sem preload, sem `next/font`, sem ajuste de fallback. Usada em 13 telas (títulos `font-extrabold`/`font-black`/`font-extralight`), sempre com peso 800/900/200 — nunca usando de fato a faixa variável 100-900 inteira que o arquivo carregava. Medido ao vivo no painel "Desempenho" do Chrome, produção: **LCP 3,02s e CLS 0,15** (ambos marcados "precisa melhorar"), com o próprio Chrome apontando o elemento do LCP como um `<p>` usando essa fonte. **Corrigido**: a fonte era literalmente o mesmo Inter que o projeto já carrega via `next/font/google` — só faltavam os pesos 200/800/900 na config. Adicionados ao `weight` do Inter em `src/app/layout.tsx`, `@font-face` customizado removido de `globals.css`, e a classe `font-['InterDoFigma']` removida das 13 telas (o `font-sans` herdado do `<body>` já resolve pro Inter certo). Resultado: pesos agora saem como `.woff2` subsetados por conjunto de caracteres (~336KB somando TODOS os pesos, e o navegador baixa só o subset que precisa — poucos KB tipicamente), em vez de 854KB de TTF obrigatório. Já commitado.
6. **~30-40 links do menu lateral fazendo prefetch automático simultâneo** (`<Link>` do Next.js pré-busca a rota assim que entra na viewport, por padrão). Contribuía pra sobrecarregar o roteador do Next em toda troca de página. **Corrigido**: `prefetch={false}` nos links do menu lateral em `(app)/layout.tsx`. Ajudou bastante (Agenda caiu de ~5100ms pra ~1600ms em teste local), mas não eliminou 100% — ver item 7. Já commitado.
7. **Memoização faltando em `(app)/layout.tsx`/`SidebarNav`**: `financeChildKeys` (array de chaves do grupo Financeiro) era recriado a cada render dentro do componente — movido pra constante de módulo (`FINANCE_CHILD_KEYS`), o que também fez sumir um aviso de eslint de dependência faltando no `useEffect` que auto-abre o grupo. `visibleSections`/`mainSections`/`bottomSections` (filtro do `NAV_SECTIONS` inteiro por permissão) rodava sem memo — e em DOBRO por render de `DashboardLayout`, já que `SidebarNav` é instanciado duas vezes (aside desktop + Sheet mobile) com o mesmo `menuAllow`. Agora em `useMemo` chaveado em `[menuAllow]`. Nenhuma das duas era um loop (não tinha nada reagindo à referência instável), só recomputação desperdiçada a cada render — mas é o tipo de coisa que soma em UI "pesada" ao interagir. Já commitado.

### A causa raiz que sobrou: bug conhecido do roteador do Next.js 14.x

Depois de tudo acima corrigido, ainda sobra uma trava intermitente de **~5 segundos ao trocar de rota, sem NENHUMA requisição de rede e sem JavaScript bloqueado** (confirmado via CDP `Network.*` a nível de protocolo — zero eventos — e via um heartbeat de `setInterval(100ms)` injetado na página, que nunca parou de bater durante a trava). Isso bate com um bug documentado e não resolvido do App Router do Next.js 13.x–14.x ("stuck navigation" — o roteador cliente ocasionalmente perde a sincronia e só se recupera depois de alguns segundos, sem cair pra hard navigation). Ver [Issue #64609](https://github.com/vercel/next.js/issues/64609) e outras issues buscando `"Cannot remove node" "no matching node was found in the Store"` (esse erro específico é de OUTRA coisa, ver seção de falsos positivos — mas a categoria de bug do roteador é real e documentada separadamente).

**Confirmado por bisecção real de commit** (não só teoria): criei worktrees git em pontos diferentes do histórico (`fbae1e5~1` = ~5 dias atrás, `d79d624` = meio do caminho, `HEAD`), builds de produção completos, e medi tempo de clique-até-URL-mudar com Playwright automatizado (sem DevTools, sem extensão, ambiente limpo) em cada um:

| Página | 5 dias atrás | Logo após `d79d624` (i18n patients/owners/calendar) | HEAD (antes do fix de prefetch) |
|---|---|---|---|
| Agenda | 404ms | 5080ms | ~5100ms |
| Pacientes | 584ms | 3759ms | ~5045ms |
| Responsáveis | 161ms | 348ms | ~4737ms |
| Dashboard | **5036ms** (já quebrado) | 5059ms | ~5050ms |

Conclusão: o **Dashboard já tinha essa trava há pelo menos 5 dias** (bug do Next, preexistente, nada a ver com mudança recente). **Agenda e Pacientes pioraram de verdade** exatamente no commit que traduziu essas telas E adicionou `useCurrencyFormatter()` em cada preço da Agenda — mas o mecanismo não é "tradução é lenta", é que essas são as telas com MAIS itens renderizados de uma vez (a própria mensagem do commit chama a Agenda de "a maior página do app"), e mais trabalho de render por página aumenta a chance de bater na condição de corrida do bug do roteador. **Responsáveis foi traduzida no MESMO commit e não piorou** — reforça que não é "traduzir texto" em si, é volume de trabalho de render por página.

Next 14.2.35 é a **última versão que a série 14.x vai receber** (não vai sair mais patch). A correção definitiva é migrar pra uma versão mais nova (o Auroque onboarding e o QB do usuário já rodam Next 16, sem esse sintoma, mesmo o QB tendo um menu MAIOR que o do NixVet). **Tentei o upgrade nesta sessão** (`npx @next/codemod@latest upgrade latest` → Next 16.3.2 + React 19.2.8) e **revertei** — a ferramenta ficou presa num prompt interativo, e decidimos focar em achar a causa raiz de verdade antes de arcar com o risco de uma migração de major version (App Router mudou bastante entre 14→15→16, precisa de teste cuidadoso). Fica como **próximo passo recomendado**, mas como projeto à parte, não misturado com debugging.

### Falsos positivos descartados nesta sessão (evidência forte, não reabrir sem dado novo)

- ~~**"Loop infinito de re-renderização" visto no React DevTools**~~ **REVISTO — ver seção "CORREÇÃO IMPORTANTE" no topo deste documento.** Isto estava errado: era um loop real (bug no `useUnreadNotificationsCountQuery`), não só a extensão. Deixado abaixo só como registro de como o raciocínio original (incompleto) foi montado — não confiar nele.
- **"Loop infinito de re-renderização" visto no React DevTools** (contador tipo "Anonymous x200000", subindo sem parar): é um **bug conhecido da própria extensão React Developer Tools** (testado na v7.0.1), não do nosso código. O erro `Uncaught Error: Cannot add/remove node "N" ... because no matching node was found in the Store` sai de dentro do arquivo da extensão (`chrome-extension://.../build/main.js`), é a extensão perdendo sincronia com sua própria cópia interna da árvore do DOM. Confirmado definitivamente: rodei o app localmente com Playwright automatizado (zero extensões) por 40s parado numa tela — 12 renders, zero problema. É um bug reportado dezenas de vezes no repo oficial do React (issues #24870, #34138, #31950, #23202, #25986...), sem correção publicada. **Se esse padrão aparecer de novo, não é bug nosso** — só vale investigar se acontecer também numa aba sem NENHUMA extensão de DevTools aberta.
- **Extensões de navegador corrompendo o DOM antes da hidratação** (erros React #418/#422 — hydration mismatch): também confirmado como extensão (não identificamos qual exatamente, mas some completamente ao desativar todas). Separado do bug acima. Se reaparecer, testar primeiro numa aba/perfil sem extensão nenhuma antes de suspeitar do código.
- **Quantidade de links do menu como causa única**: descartado como explicação isolada — o QB do usuário tem o dobro de links do NixVet e roda liso (mas está em Next 16). Fica só como fator agravante do bug do roteador (item 7 acima), não como causa raiz sozinha.
- **"Começou a acontecer depois que passamos a codar com Claude Code"**: verificado via `git log --follow -p -- package.json` — a versão do Next (14.2.35) está no **commit inicial do projeto** (20/02/2026) e nunca mudou. Não é uma regressão de versão recente.
- **Checklist genérico de "causas clássicas de loop de re-render" (sugerido por outro modelo/IA, a partir só dos mesmos prints)** — os 3 itens sugeridos foram verificados de verdade no código, não só descartados de boca:
  1. *Context com objeto `{}` inline no `value`*: só existem 2 ocorrências em todo o projeto (`FormFieldContext`/`FormItemContext` em `src/components/ui/form.tsx`, do `react-hook-form`, usadas só dentro de formulários). **O projeto não tem `AuthProvider`/`AuthContext`/`UserContext`/`NotificationContext` nenhum** (busca no código inteiro, zero resultado) — auth fica em cookie HttpOnly + `localStorage`, não em Context do React. O padrão sugerido nem se aplica à arquitetura daqui.
  2. *`useEffect` sem array de dependência*: zero ocorrências (varredura programática, não visual, cobrindo o projeto inteiro). O único candidato relacionado (`useEffect` com dependência tecnicamente incompleta, `financeChildKeys` faltando no array) foi conferido manualmente — o array só precisa reagir a `activeKey`, então mesmo com o array de deps "incompleto" pro eslint, o efeito NÃO reexecuta a cada render (só quando `activeKey` muda) — não era loop. Corrigido de qualquer forma (item 7 da lista de causas acima), mais por higiene que por bug real.
  3. *Seletor de estado (Zustand/Redux) devolvendo objeto novo*: projeto não usa Zustand nem Redux. Achei o equivalente em espírito — `useBillingStatus()` devolve `{ status, trialEndsAt, billingPlan, daysLeft, loading }` novo a cada render, passado inteiro pra `<TrialBanner billing={billing} />`. Conferido: `TrialBanner` só desestrutura e renderiza condicional, sem `useEffect` nem `setState` reagindo à referência — recebe um objeto novo, re-renderiza (barato), mas não fecha ciclo nenhum. Não é a causa.

### Metodologia útil pra retomar (funcionou bem, reaproveitar)

- **Bisecção real com git worktree**: `git worktree add /tmp/nixvet-X <commit>`, `.env.local` próprio apontando pra uma porta livre (3001, 3002...), `yarn install` + `yarn build` + `PORT=NNNN yarn start`. Backend local precisa de `CORS_ORIGINS=http://localhost:3000,http://localhost:3001,...` no `.env` do NixVet-BE (reverter depois pra `CORS_ORIGINS=` vazio) e reiniciar (`yarn --ignore-engines start:dev` — o `--ignore-engines` é necessário porque a máquina de dev tem Node 24, fora do range `>=20 <23` que o `package.json` exige).
- **Playwright sem instalar nada no projeto**: `npm install playwright` num diretório qualquer (ex: scratchpad) + `npx playwright install chromium`, depois um script Node simples com `chromium.launch()` + `page.click()`/`page.waitForURL()`/`page.on('request'|'console'|'pageerror')`. Login automatizado: preencher `input[name="tenantCode"|"email"|"password"]` e clicar `button[type="submit"]`. **Cuidado no Git Bash do Windows**: variáveis de ambiente tipo `/dashboard` viram path do Windows automaticamente — usar `MSYS_NO_PATHCONV=1` antes do comando.
- **Pra saber se o JS está travado ou só "esperando"**: injetar um heartbeat via `page.addInitScript()` com `setInterval(() => window.__hb(n++), 100)` + `page.exposeFunction`. Se o heartbeat nunca para, o thread principal está livre — a demora é outra coisa (rede, ou o roteador esperando por conta própria).
- **Pra ver rede a nível baixo** (mais confiável que os eventos de alto nível do Playwright): `context.newCDPSession(page)` + `cdp.send('Network.enable')` + escutar `Network.requestWillBeSent`/`loadingFinished`/`loadingFailed` diretamente. Pegou coisas que os eventos `page.on('request')` do Playwright não mostravam.
- **`ttf2woff2` via `npx`** funciona direto no Windows sem instalar nada (`npx ttf2woff2 < arquivo.ttf > arquivo.woff2`), útil pra confirmar hipótese de tamanho de fonte antes de migrar pra `next/font/local`.

### Teste decisivo em aberto (pedido ao usuário, resultado ainda não reportado)

O usuário viu o contador do React DevTools disparar (ex.: 3500→7100 em 3s) e, com ajuda de outra IA (Gemini, só a partir dos prints, sem acesso aos testes controlados desta sessão), ficou convencido de que é loop real consumindo CPU — o que contradiz o teste do heartbeat (thread livre, sem DevTools). Pedido a ele: abrir o **Gerenciador de Tarefas do Chrome** (Shift+Esc — diferente do gerenciador do Windows) e observar a coluna **CPU** da aba do NixVet parada no Dashboard por 10-15s, enquanto o contador do DevTools sobe. Esse número é medido pelo próprio Chrome, independente de extensão ou de qualquer ferramenta usada nesta sessão:
- **CPU alta sustentada (80-100%)** → tem trabalho real acontecendo, precisa reabrir a investigação de loop a sério (o heartbeat sem DevTools pode não estar reproduzindo a mesma condição que com DevTools anexado).
- **CPU baixa** → reforça que o contador da extensão não representa carga real, fecha o assunto.
**Se retomar essa investigação, comece perguntando ao usuário o resultado desse teste antes de qualquer outra coisa** — evita repetir o mesmo ciclo de teorias.

### Pendente / próximos passos

1. ~~**Migração de major version do Next.js** (14→16)~~ — **feita em 23/09/2026** (E14). Ver a seção "Migração para Next 16" abaixo. Se a trava de ~5s ao trocar de rota reaparecer depois disso, a hipótese do bug do roteador 14.x cai e a investigação recomeça do zero.
2. **Backend**: dedupe de notificação `conversation_alert` (mesmo padrão que `low_stock` já tem).
3. **Auditoria de `useMemo`/`useCallback`/`React.memo` nas PÁGINAS DE CONTEÚDO** (pedido explícito do usuário, começado só pela navbar/`SidebarNav` nesta sessão — ver item 7 da lista de causas acima). Zero uso de `React.memo` em 149 componentes, só 49 `useMemo`/11 `useCallback` no projeto inteiro — esparso pro tamanho do app. Não é a causa das travas de 5s nem do contador do DevTools, mas contribui pra uma sensação geral de interação "pesada" (filtros, dropdowns). Próximo alvo natural: `dashboard/page.tsx` (mais citada nos prints do usuário), depois `prescriptions/page.tsx` (pior proporção vista: 9 `.filter/.sort/.reduce` pra 1 `useMemo`), `calendar/page.tsx`.

## Migração para Next 16 (E14 — 23/09/2026)

`14.2.35 → 16.3.6`, React `18.3.1 → 19.3.0`, ESLint `8 → 9`,
`eslint-config-next 16`. Motivo: o 14.x não recebe mais patch, e a trava
intermitente de ~5s ao trocar de rota bate com um bug conhecido do App Router
13/14 (ver a seção de investigação de performance no topo deste arquivo).

Quatro coisas quebraram, todas de causa não óbvia:

1. **`Cannot find module for page: /_document`.** Sobrava um único
   `src/pages/_document.tsx` do Pages Router, vestigial — o projeto é App
   Router inteiro. O Next 14 ignorava; o 16 tenta montar a rota e o build para.
   Apagado.
2. **`FlatCompat` quebrou com "Converting circular structure to JSON".** O
   adaptador `@eslint/eslintrc` só era necessário enquanto o
   `eslint-config-next` existia apenas no formato antigo. O 16 exporta flat
   config de verdade, e o adaptador tenta serializar um objeto que já é flat e
   referencia a si mesmo. **Sintoma que engana**: o erro não fala de config
   nenhuma, fala de JSON circular no `config-validator`. Agora o
   `eslint.config.mjs` importa `eslint-config-next/core-web-vitals` e
   `eslint-config-next/typescript` direto.
3. **`plugin "react-hooks" is not defined in your configuration file`.** Em flat
   config, **regra e plugin precisam viver no mesmo objeto** — declarar
   `'react-hooks/x': 'warn'` num objeto sem `plugins` falha. E não basta
   instalar e importar o plugin de novo: duas instâncias brigam pelo namespace.
   O config pesca a instância que o próprio `eslint-config-next` já carregou
   (`nextCoreWebVitals.find((b) => b.plugins?.['react-hooks'])`), com um
   `throw` se um dia deixar de expor.
4. **Convenção `middleware` depreciada.** `src/middleware.ts` virou
   `src/proxy.ts` e `export function middleware` virou `export function proxy`.
   Mesmo `config.matcher`, mesmo comportamento — só o nome. Sem isso o build
   avisa em toda execução.

### As regras novas do React Compiler são aviso, e o número só pode cair

O ESLint 9 + config 16 trazem as regras do React Compiler, que acusam **73
avisos** de padrão preexistente (44 deles `set-state-in-effect`). São aviso, não
erro, pelos motivos documentados no `eslint.config.mjs` — e o CI tem
`--max-warnings=63` como **teto** (era 73; baixou em 01/10/2026). Ao mexer num componente que aparece na lista,
corrija o que ele acusa e baixe o teto; subir o número é decisão explícita.

Vale insistir num ponto: `set-state-in-effect` é exatamente a família do bug de
25/08/2026 (o `NaN` escapando do `useQuery`, ~280 commits/s). Silenciar essa
regra apagaria o alarme que teria pegado aquilo em minutos.

### Detalhes que não são erro mas confundem

- `tsconfig.json` teve `jsx` reescrito de `preserve` para `react-jsx` pelo
  próprio `next build`. Não mexer de volta.
- Seis `eslint-disable-next-line` ficaram órfãos (`react-hooks/exhaustive-deps`
  que não dispara mais, `react/no-danger` que a config nem habilita) e foram
  removidos. Supressão que não suprime nada esconde o próximo aviso real.
- O `override` escopado de `@eslint/eslintrc → minimatch@^3` continua no
  `package.json`. Com o eslintrc 3.x ele é inócuo, mas foi mantido: é barato e
  protege contra o ReDoS documentado mais acima se algo rebaixar a árvore.
- **Teste visual fino não foi feito** — `tsc`, `eslint` e `next build` passam, e
  as 69 rotas compilam, mas comportamento de tela em React 19 se prova no
  navegador.

## Investigação: "o sistema está muito mais lento" (24/09/2026) — CAUSA NÃO ENCONTRADA

Relato do usuário no dia seguinte ao deploy do Next 16. **Não achei a causa.**
O que segue é o que foi **descartado com medição**, para a próxima sessão não
repetir — e o que falta medir, que depende de acesso que eu não tinha.

### Descartado com evidência

| Hipótese | Como foi medida | Resultado |
|---|---|---|
| Latência do backend | log estruturado de produção (E11), 50 requisições reais | **7–195 ms**. Não é a API. |
| Bundle ficou mais pesado | `next build` em worktree do último commit Next 14 (`0da98e7`) vs HEAD | Next 14: 5408 KB · Next 16: **5324 KB** (84 KB menor) |
| Rota virou dinâmica | contagem `○`/`ƒ` nas duas builds | idêntico: 65 estáticas, 8 dinâmicas |
| Host degradado | 5 apps do mesmo host, 3 requisições cada | todos 0,09–0,17 s após TLS. NixVet igual aos outros. |
| `placeholderData` inline causando churn de identidade | exercitei `QueryObserver` do query-core direto | **hipótese errada** — ver abaixo |

### A hipótese que eu errei, e por quê (vale como lição de método)

Suspeitei que `placeholderData: () => ({...})` inline gerasse objeto novo a cada
render — o `queryObserver.js` só reaproveita o placeholder anterior quando a
**referência da função** é a mesma (linha 267). A leitura do código sustentava a
teoria.

Medindo, não acontece: três linhas abaixo, `replaceData` aplica **structural
sharing** e devolve a referência anterior quando o conteúdo é deeply-equal.
Prova, com `QueryObserver` em 20 renders: conteúdo igual → **1 notificação**;
conteúdo que muda de fato (`n++`) → **21 notificações**.

**Lição:** neste projeto a tentação é fechar o diagnóstico na leitura do código,
porque o histórico (o `NaN` de 25/08) treinou o olho para "valor instável
escapando de `useQuery`". A leitura acerta o mecanismo e erra o fato. Exercite a
lib antes de afirmar.

### O que NÃO consegui medir, e o que trava

**O runtime do app logado.** É onde sobrou a suspeita, e não deu para chegar lá:
o Turnstile bloqueia login em Chromium headless (`/api/auth/login` → 400, campo
`cf-turnstile-response` no formulário). O `MOBILE_CLIENT_KEY` existe no vault mas
o MCP só lista chaves, não valores — e forçar o bypass de um controle de
segurança para medir não é caminho.

Para a próxima sessão, três saídas, em ordem de custo:

1. **Pedir ao usuário o Gerenciador de Tarefas do Chrome (Shift+Esc)**, coluna
   CPU, parado numa tela por 10-15 s. É o teste que já resolveu esta mesma
   dúvida em 25/08 e o único que separa "trabalho real acontecendo" de
   "percepção/rede".
2. **Subir o backend local** (o Postgres local já tem o schema das 138
   migrations — ver `scripts/auditar-tenant-id.mjs`) com `TURNSTILE_SECRET_KEY`
   vazia, e medir com Playwright contra os dois builds em worktree. É a bisecção
   que funcionou em 25/08.
3. Pedir a chave do cliente mobile ao usuário, se ele preferir medir contra
   produção.

### Achados laterais, reais mas pequenos

- **Duas chamadas iguais a ~2 s de distância** no log de produção
  (`/api/patients?page=1&limit=50` às 13:50:32 e 13:50:34; `/api/tutors` às
  13:50:34 e 13:50:35). Pode ser telas distintas pedindo a mesma lista — não
  chegou a ser explicado.
- **`EAI_AGAIN api.nixvetapp.com.br`** duas vezes, no cold start logo após o
  deploy, no proxy do `/api/client-telemetry/csp`. Transitório.
- **Host com CPU em 51%** enquanto a soma dos containers dava ~4%. Não afetou
  latência (teste dos 5 apps), mas é assimetria da plataforma que merece prompt
  separado.

### Medido em 28/12/2026 com volume (PV-226): a Agenda estourava o rate limit

Backend da `main` e build de produção locais, clínica com 3.010 pacientes, 2.010
responsáveis e ~8.000 consultas, Playwright logado (sem `TURNSTILE_SECRET_KEY`
o login passa).

- **Sadio**: clique até a rota trocar em 26 a 151 ms, fila no navegador de 0 a
  2 ms, CPU em repouso ~0% no Dashboard e na Agenda. Nem laço nem trava de 5 s.
- **Causa achada**: `fetchAllListPages` pede de 50 em 50 e a API aceita **30
  requisições por 10 s, por rota e por usuário**. Acima de ~1.500 linhas vem 429
  e a consulta inteira é descartada. A visão Ano da Agenda chegava nisso com ~6
  consultas por dia, mostrando "ThrottlerException" e a grade vazia.
- **Corrigido na Agenda e no dashboard**: `GET /consultations/calendar` (até 62
  dias, uma resposta) e `/consultations/calendar/days` (contagem, visão Ano).
- **Corrigido nas listas**: responsável se escolhe com `ResponsavelBusca` e paciente
  com `PacienteBusca` (busca no servidor, 20 por vez); solicitação de exame vem só
  do paciente escolhido. **Não use `fetchAllListPages` em coleção que cresce com a
  clínica**; ele serve para catálogo ou para o recorte de um paciente/responsável.

Produção não foi medida; o relato de 24/09 não tem volume que explique 429.

### O que foi corrigido de verdade (e não é a causa)

`menuAllow`/`headerRole` saíram de `useState` + `useEffect` para valor derivado
(`useMemo`). Nada mais escrevia nos dois. `setMenuAllow(new Set(...))` num efeito
é gerador de laço em potencial, e o `Set` novo a cada render derrotava o `useMemo`
de `visibleSections` — que voltava a filtrar `NAV_SECTIONS` em todo render, **em
dobro**, porque `SidebarNav` é instanciado duas vezes. É melhoria real de trabalho
por render; **não** foi demonstrado que resolve o relato.

## Revisão de arquitetura do front (01/10/2026) — flags e padrões novos

Revisão em 8 dimensões (API, fronteira servidor/cliente, cache, waterfalls,
resiliência, segurança, observabilidade, bundle). O que mudou de comportamento
e precisa ser conhecido antes de mexer:

- **CSP mora no `src/proxy.ts`** (`lib/csp.ts`), não mais no `headers()` do
  next.config. Modo em runtime: `CSP_MODE=report|enforce|off` (padrão
  `report`). Cada host da lista veio de relatório real de produção — ver o
  comentário de cada linha. `'unsafe-inline'` continua (nonce = toda rota
  dinâmica, decisão pendente); `'unsafe-eval'` só em dev.
- **Portão de sessão** no `proxy.ts`: `AUTH_GATE=off|observe|on` (padrão
  `off`). Rota nova em `(app)/` precisa entrar em `ROTAS_PROTEGIDAS`
  (`lib/portao-sessao.ts`) — o `prebuild` falha se divergir.
- **`NEXT_PUBLIC_API_URL` é obrigatória no build de produção** — o fallback
  para a API de produção saiu. A plataforma repassa `NEXT_PUBLIC_*` do vault
  ao build desde 14/09/2026.
- **Timeout central** no interceptor (`lib/axios.ts`): 20 s; 60 s para
  blob/IA; 120 s para upload. `fetch` fora do axios usa `AbortSignal.timeout`.
- **Erro de carga nunca vira lista vazia**: telas principais usam
  `components/estado-erro.tsx`; o `QueryCache.onError` do `AppProviders`
  cobre o resto (só 5xx/sem resposta/429, e só sem dado na tela).
- **Nada de `console.error('...', error)` com o AxiosError**: o
  `error.config.data` é o formulário (CPF, endereço). Use `logarErroDeApi`
  (`lib/problem.ts`).
- **`localStorage.user` não tem e-mail.** Quem precisa do e-mail lê
  `useProfileQuery()`.
- **Dashboard e agenda não baixam lista completa**: agregados em
  `/metrics/dashboard`, agenda por `useConsultationsRangeQuery(from, to)`.
  Não reintroduzir `useConsultationsQuery()`/`usePatientsListQuery()` sem
  `enabled` numa tela que carrega sempre.

## Variáveis NEXT_PUBLIC_*: o vault é a única fonte (2026-08-28)

`NEXT_PUBLIC_*` é **inlinada em tempo de build**, não lida em runtime. No deploy
o valor vem do vault do 8khost, mas só chega ao `next build` se o Dockerfile
declarar `ARG` + `ENV` **antes** do `RUN npm run build`. Sem isso a variável
compila como `undefined` e o recurso morre em silêncio — foi exatamente o que
aconteceu com o `NEXT_PUBLIC_GA_ID`: passou pelo vault e pelo deploy inteiro
sem nunca chegar ao bundle.

Duas defesas, as duas já no lugar:

1. **`npm run prebuild`** (`scripts/check-build-env.mjs`) varre `src/` e o
   `next.config.mjs` atrás de `process.env.NEXT_PUBLIC_*` e falha o build se
   alguma não tiver `ARG` no Dockerfile, imprimindo as linhas a colar. Roda
   junto do build local e do build do Docker.
2. **`.env.production` saiu do versionamento.** Ele duplicava quatro variáveis
   que já vivem no vault; como o build da plataforma vem de clone do git, o
   arquivo simplesmente não existe lá — mas enquanto estava versionado era uma
   segunda fonte de verdade, divergindo do vault sem ninguém notar. Segue no
   disco local (ignorado) para quem quiser build de produção offline.

Restam os fallbacks embutidos no `next.config.mjs` (`|| 'https://api...'`).
São rede de segurança para dev, não fonte de configuração — **nunca** ajuste
valor de produção ali achando que está configurando o ambiente.

**Ao adicionar qualquer `NEXT_PUBLIC_` nova**: valor no vault (`set_secret`,
env `hml`, que é o ativo) + `ARG`/`ENV` no Dockerfile + `deploy` (não
`restart_app`, que reusa o manifest antigo e não repassa build arg).

## Auditoria de performance, lint e smoke (sessão 2026-08-28) — LEIA ANTES DE REFATORAR PERFORMANCE

### O split `page.tsx` server + `<Nome>Client.tsx` NÃO melhora performance — não repita esperando isso

62 dos 69 `page.tsx` são `"use client"`. É tentador aplicar em todos o split
feito nas páginas públicas. **Foi medido e não rende nada**: `/profile` antes e
depois do split ficou idêntico, 6.43 kB / 193 kB. E é esperado — um `page.tsx`
que só renderiza `<XClient/>` não move código nenhum para o servidor, o
conteúdo inteiro continua client, só mudou de arquivo.

O split nas públicas foi feito **por SEO, não por performance**: client
component não pode exportar `metadata`. A melhora da home veio inteira da troca
da imagem do herói. Ganho real só existe movendo subárvores não-interativas
para o servidor, caso a caso — e as páginas de `(app)/` estão atrás de login e
no `Disallow` do robots, então nem metadata precisam.

### Onde o peso realmente está (medido, não estimado)

`(app)/layout` sozinho pesa **877 KB brutos, pagos por todas as ~60 rotas
logadas**. Abri o chunk procurando um culpado e não há: 169 KB de React, 122 de
compartilhado, 96 do próprio shell e uma cauda longa de radix. Cortar isso é
refatorar o shell de 988 linhas — não é ajuste pontual.

Já verificados e **sem ganho a extrair**: `recharts` já está sob `next/dynamic`
(commit `01c0e8c`); `DashboardCreateFormDialog`, usado em 33 páginas, são 100
linhas de primitivas já carregadas; `CommandPalette` e `QuickCreateMenu` são
155 e 93 linhas; as fontes locais já saíram para `next/font`.

### O que rendeu: i18n sob demanda (−55 KB de JS em toda rota)

`resources.ts` importava pt+en+es estaticamente (~350 KB de JSON). O relatório
do `next build` **não atribuía esse chunk às rotas**, mas medindo no navegador
ele era baixado em todas — 85 KB comprimidos, 21% de todo o JS, inclusive na
home, que não traduz nada. Agora só `pt` entra no bundle; `en`/`es` vêm por
`carregarIdioma` + `trocarIdioma` (`src/lib/i18n/instance.ts`).

**Regra nova: nunca chamar `i18n.changeLanguage` direto — sempre
`trocarIdioma`.** Ela carrega o pacote ANTES de trocar; sem essa ordem a tela
cai no fallback e fica em português sem erro nenhum.

**Efeito colateral em dev, aceito conscientemente**: o hot-reload de locale
documentado mais abaixo (`addResourceBundle` no Fast Refresh) agora só vale
para `pt`. Editar `en`/`es` no meio de uma sessão de dev volta a exigir F5.

**Lição de método**: o "First Load JS" do `next build` não é a verdade sobre o
que o navegador baixa. Meça com CDP (`Network.responseReceived` +
`loadingFinished`) antes de concluir que uma rota não carrega um chunk.

### Lint estava morto de duas formas (corrigido)

1. `npm run lint` explodia antes de olhar qualquer arquivo:
   `minimatch does not provide an export named 'default'`. O `overrides` do
   `package.json` forçava `minimatch: ^10` em toda a árvore, e o
   `@eslint/eslintrc@2.1.4` faz `import minimatch from` — default que só existe
   até a v3. **E o override não protegia nada**: o advisory aberto de minimatch
   é justamente `10.0.0 - 10.2.2`. Forçar a v10 introduziu o ReDoS. Agora o
   override geral é `^10.2.3` e o `@eslint/eslintrc` recebe `^3.1.2` escopado.
2. Mesmo destravado, o script era `eslint` sem argumento — em flat config isso
   **não analisa arquivo nenhum** e sai 0. Agora é `eslint .`, com `DOCS/` e
   `.design-sync/` no ignores (`DOCS/nixvet-chunk/chunk.js`, artefato de build
   commitado, respondia por 666 dos 698 erros).

Os 32 erros reais foram zerados. Dois não eram sujeira, eram **API mentindo** —
`LogoCompactoDynamic` declarava `primaryColor`/`secondaryColor` que nunca
chegavam ao SVG (removidas), e `MenuIconsColored` recebe `IconProps` e
descarta: o dashboard passa `className="h-11 w-11"` e o ícone ignora, porque o
SVG fixa `width="100%"`. **Repassar mudaria o tamanho renderizado — fica como
decisão pendente, não como bug corrigido.**

### `npm run smoke` — a rede de proteção que não existia

`scripts/smoke.mjs`, 33 verificações, zero dependência nova (Node 26 já tem
fetch e WebSocket; o resto é CDP). Camada HTTP roda em qualquer lugar; a de
navegador só se houver Chrome, senão pula com aviso.

Cobre o que quebrou de verdade nesta série: h1 único, títulos distintos por
página, JSON-LD, og:image 1200x630, robots, sitemap, **teto de peso por asset**
(o herói já viajou 4 MB no bundle sem nada acusar) e a troca de idioma
carregando o pacote sob demanda.

Rode `npm run build` antes — ele sobe o próprio servidor. Para apontar para um
ambiente no ar: `BASE_URL=https://nixvetapp.com.br npm run smoke`.

### Pendências desta sessão

1. ~~**Dois lockfiles no repo**~~ — **resolvido em 23/09/2026**: `yarn.lock`
   apagado. O gerenciador é **npm**, e só ele: `Dockerfile` e os quatro jobs do
   CI usam `npm ci`; nada no repo lia o `yarn.lock`. O campo `engines.yarn` saiu
   do `package.json` junto, porque declarar suporte a um gerenciador cujo
   lockfile não existe mais convida alguém a rodar `yarn install` e resolver
   versões diferentes das que o build usa. **Não recriar**: `npm install`, nunca
   `yarn`. As menções a `yarn build`/`yarn dev` na metodologia de bisecção acima
   são registro histórico de agosto/2026 — traduza para `npm` ao reaproveitar.
2. **`NEXT_PUBLIC_SITE_URL`** tem default `https://app.nixvetapp.com.br` no
   `next.config.mjs`, host que **não resolve**. Não quebra nada porque a
   variável não é usada em lugar nenhum do `src/` — é armadilha para quem for
   usá-la achando que vale.
3. ~~**GA4 e Search Console**: não há nenhum sinal de configuração no projeto.~~
   GA4 no ar desde a fase 1 de SEO; Search Console e Bing ainda pendentes. Ver
   "SEO e GEO" abaixo.
4. **`MenuIconsColored` descartando props** — ver acima.

## SEO e GEO (22/12/2026): fase 1 no ar, menos a verificação das contas

O plano completo, com fases, cuidados e decisões pendentes do chefe, está em
`seo-geo-plano.md`, na raiz do repositório. O estado de cada item fica lá, não aqui.

- **Tudo de SEO sai de `src/lib/seo.ts`**: `PAGINAS_PUBLICAS` gera o sitemap,
  `CRAWLERS_DE_IA` e as regras do robots (`ROBOTS_DISALLOW`/`ROBOTS_ALLOW`), e o
  JSON-LD `Organization`. Página pública nova entra em `PAGINAS_PUBLICAS`.
- **O robots bloqueia a área logada a partir de `ROTAS_PROTEGIDAS`**
  (`lib/portao-sessao.ts`), a mesma lista que o `prebuild` confere contra as
  pastas de `(app)/`. Não volte a manter uma cópia à mão: a cópia antiga deixou o
  `/balcao` de fora.
- **Sem barra no final do `Disallow`.** `Disallow: /dashboard/` não bloqueia o
  próprio `/dashboard`. O preço de tirar a barra é que o prefixo pega página
  pública de nome parecido (`/termos` pegaria `/termos-servicos-aplicativo`); o
  `ROBOTS_ALLOW` calcula essas colisões e dá um `Allow` mais longo, que vence. O
  `seo.test.ts` simula a regra do Google nos dois sentidos.
- **Verificação do Search Console e do Bing** sai como meta tag só quando
  `NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION`/`NEXT_PUBLIC_BING_SITE_VERIFICATION`
  existem no vault. Em 22/12/2026 não existiam. Por serem `NEXT_PUBLIC_`, exigem
  deploy, não restart.
- **`sameAs` vazio de propósito** (`PERFIS_OFICIAIS`): só entra perfil que existe
  e é da empresa.

## Tema escuro (PV-215): liberado para todos

Só na área logada, padrão claro, escolha no `localStorage` (`nixvet_tema`), então vale por navegador e não por usuário.
Seletor no menu do avatar, para todos os papéis (Claro, Escuro, Sistema). Regra em `src/lib/tema.ts`.

- **A classe `dark` no `<html>` tem dois donos que precisam concordar**: o script do `<head>` (`scriptDoTema`, roda antes
  da primeira pintura) e `<TemaDaAreaLogada />` (navegação sem recarregar e troca pelo seletor). O `tema.test.ts` executa
  o script e confere os dois. Rota nova em `(app)/` entra sozinha, via `ROTAS_PROTEGIDAS`.
- **No escuro a cor de ação clareia e o texto dentro dela é escuro.** `text-white` sobre `bg-primary` ou `bg-wa-brand-600`
  dá 2,34:1. Use `text-primary-foreground`.
- **O menu lateral usa `bg-shell`**, não `bg-wa-brand-600`: no claro é a mesma cor, no escuro continua verde fechado.
- **Tela nova não usa cor fixa** (`bg-white`, `text-black`, `bg-red-50`, hexadecimal). Use `bg-card`, `text-foreground`,
  `state-*`. O que representa papel (prévia de receita, termo) fica claro com a classe `tema-claro` no contêiner.
- **`cores-fixas.test.ts` trava a volta de cor fixa**: conta, por arquivo, a cor sem par `dark:` do mesmo tipo na mesma
  linha, contra o teto em `cores-fixas.teto.json`. Converteu uma tela? Baixe com
  `ATUALIZAR_TETO_CORES=1 npx vitest run src/lib/cores-fixas.test.ts`. Linha com `tema-claro` não conta.
- **O claro não pode mudar.** Troque só por token de mesmo valor (`bg-white` por `bg-card`) e, para cor de paleta,
  acrescente o par `dark:` em vez de trocar pelo `state-*`, que tem tom diferente no claro.
- **Biblioteca com cor própria**: Recharts e React Flow são ajustados no bloco `.dark` do `globals.css` (eixos, balão,
  controles); gráfico novo já herda. Quem só aceita o tema por prop (avisos do sonner, `colorMode` do React Flow) usa
  `useTemaEscuro()`. As cores dos nós do editor de fluxos ficam em `node-colors.ts`, com par do escuro.
- **Seletor nativo (`<select>`) leva `dark:border-input`**: a `border` padrão some no cartão escuro.
- **Véu que escurece (fundo de janela, foto ao passar o mouse) usa `bg-black/NN`**, nunca `bg-foreground/NN` nem
  `bg-wa-ink/NN`: no escuro essas cores são claras e o véu clareia.
- Etapa 4 conferiu as 63 telas em 1440 e 390 px com dados simulados, com abas, janelas e menus abertos. O que segue abaixo
  de 4,5 no escuro já é igual ou pior no claro (`text-muted-foreground/60`, número do sino).
- Cor nova em `:root` precisa de par em `.dark`: o `tema-contraste.test.ts` cobra o par e o contraste (WCAG AA).

## Iniciativa: responsividade mobile-first (modais + páginas) — EM ANDAMENTO

Objetivo: nenhuma tela deve ter scroll horizontal ou conteúdo cortado no mobile. Modais viram bottom sheet no mobile (desktop mantém o card centralizado de sempre). Iniciativa page-by-page seguindo a ordem do menu lateral — algumas páginas já cobertas, a maioria ainda não. Retome com uma varredura sistemática usando o checklist abaixo.

### Padrão de bottom sheet (feito — componentes compartilhados)

**Breakpoints reais (redefinidos em `globals.css` ~l.159):** `sm`=958px, `md`=1200px, `lg`=1724px, `xl`=2280px. Qualquer "768px" neste documento é o valor padrão do Tailwind e NÃO vale aqui. Em `@media` escrito à mão use 1199px/957px. A sidebar vira drawer abaixo de 1200px.

- `Dialog`/`DialogContent` (`src/components/ui/dialog.tsx`) e `AlertDialog`/`AlertDialogContent`: mobile-first por padrão (fixed bottom-0, largura cheia, só cantos de cima arredondados, handle de arraste), `md:` (1200px, ver nota abaixo) volta a ser o card centralizado de sempre. Animação via key-frames puras em `globals.css` (`dialog-slide-in-from-bottom`/`dialog-zoom-fade-in` etc.) — o projeto não tem plugin de animação do Tailwind, mesma técnica já usada pelo `Sheet`.
- **Gotcha real que já mordeu duas vezes**: Tailwind v4 aplica `translate-x-*`/`translate-y-*` na propriedade CSS `translate` (não mais dentro de `transform`). Se uma animação em `globals.css` também setar `transform: translate(...)`, as duas COMPÕEM e o deslocamento dobra (modal aparece cortado/fora de posição no desktop). Por isso `dialog.tsx` não usa mais `translate-x-[-50%]`/`translate-y-[-50%]` como classe Tailwind — o keyframe já define o `transform` final via `animation-fill-mode` implícito.
- `DashboardCreateFormDialog` (`src/components/dashboard-create-form-dialog.tsx`, ~32 telas): herda o bottom sheet do `Dialog` base. Largura padrão no desktop mudou de `calc(100%-4rem)` (quase tela cheia) para `md:max-w-2xl` — páginas que precisam de mais espaço (prévia lado a lado, tabela de itens) passam `contentClassName="md:max-w-3xl"` (ou similar) explicitamente; **nunca** usar `containerClassName` só pra encolher por fora, isso duplica a régua de largura em dois lugares e já causou telas com um "card dentro de card" de tamanho errado.
- A classe antiga `.modal-responsive` (hack "encolhe tudo com `!important`", ~18 arquivos) foi **removida** — estando fora de qualquer `@layer` do Tailwind, ela vencia incondicionalmente qualquer utilitário novo (unlayered > layered na cascata CSS), mesmo sem `!important`. Se algum dia reaparecer uma referência a ela, é resíduo — pode apagar.
- **Bug recorrente de breakpoint**: vários `Dialog` raw (não passam por `DashboardCreateFormDialog`) tinham `max-w-[calc(100%-2rem)] sm:max-w-XXX` (o `sm:` é 640px, ANTES do `md:` 768px onde o bottom sheet vira dialog centralizado) — entre 640–768px ficava num estado quebrado (dialog centralizado só que ainda com layout de bottom sheet por baixo). Sempre trocar `sm:max-w-*` por `md:max-w-*` e remover o `max-w-[calc(100%-2rem)]` manual (o `Dialog` base já cobre isso no mobile). Já corrigido em: `financeiro/orcamentos` (modal de detalhe), `ajuda` (2 modais). **Ao tocar em qualquer modal novo, `grep -n "sm:max-w" ` no arquivo primeiro.**

### Checklist ao revisar uma página nova (aprendido nas ~15 páginas já feitas)

1. **Cabeçalho** (título + botão de ação): trocar `flex items-center justify-between` por `flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between`, botão ganha `w-full sm:w-auto`.
2. **Linhas de filtro** (Select/Input lado a lado): por padrão empilhar `w-full` no mobile, `sm:w-auto`/`sm:w-[Npx]` no desktop. Se dois filtros devem dividir uma linha (ex.: Mês+Status em Contas a Pagar), usar `flex-1` nos dois dentro de um wrapper próprio, e `order-last` no filtro que deve sobrar sozinho embaixo (evita reordenar o DOM/desktop).
3. **Grids de cards/KPI**: geralmente já defaultam pra 1 coluna no mobile (grid sem `grid-cols-N` na base) — mas confira, alguns tinham `grid-cols-2` fixo na base (ex.: prontuários, análise de receita) forçando 2 colunas apertadas.
4. **Tabelas largas (4+ colunas)**: NUNCA confiar só em `overflow-x-auto` — o usuário validou que isso também é ruim pra mobile ("scroll horizontal não é indicado"). Padrão: `<div className="hidden md:block">` com a tabela original + `<div className="space-y-2 md:hidden">` com um card por linha (label+valor empilhados). Já convertido em: fluxo de caixa, custos de pagamento, planos de saúde (2 tabelas), análise de receita, orçamentos (detalhe).
5. **Gráficos Recharts**: dois bugs distintos, não confundir.
   - **Pie**: `label` externo (`label={formatPieLabel}`) estoura o card em telas estreitas (texto tipo "Boleto (34%)" flutuando fora do raio). Fix: `label={isMobile ? false : formatPieLabel}` (usar `useIsMobile(1200)` de `@/hooks/use-mobile`), `outerRadius` menor, `Legend wrapperStyle={{ fontSize: 12 }}`, e envolver o `ResponsiveContainer` num `<div className="overflow-hidden">` como trava.
   - **Tooltip** (Bar/Line/Composed E Pie): a caixa padrão do Recharts não respeita a largura da tela — segue o dedo/cursor e pode estourar perto da borda. **NÃO remover o tooltip** (já tentei isso, usuário corrigiu: "não era a intenção, era reposicionar"). Fix certo: `allowEscapeViewBox={{ x: false, y: false }}` + `wrapperStyle={{ zIndex: 10 }}`, e pro caso do gráfico de Fluxo de Caixa (tooltip com várias linhas de texto) um `content={renderTooltip}` customizado com largura FIXA pequena (`w-40`) — combinado com `overflow-hidden` no wrapper do `ResponsiveContainer`, garante que nunca force scroll da página mesmo se o Recharts calcular a posição errado.
6. **Chaves de i18n faltando**: se o texto aparecer cru tipo `superadminFinance.kpis.aiCost.subAllTime` em vez de traduzido, o namespace inteiro pode não existir em nenhum idioma (aconteceu em `superadminFinance` — não tinha NENHUMA das ~65 chaves usadas, em nenhum dos 3 idiomas). Isso não é só estético: uma chave crua não tem espaços (só pontos), então não quebra linha e causa overflow horizontal de verdade. Sempre que uma página tiver overflow inexplicável, `grep` rapidinho se as chaves usadas existem no JSON antes de mexer em CSS.

### Páginas já cobertas nesta iniciativa

Sidebar (`layout.tsx`): botão "Novo" (altura/espaçamento reduzidos só no mobile via `md:`), bug do `getActiveKey` não reconhecendo `/balcao` nem `/termos` (caía no fallback "dashboard" — corrigido), bug do bloco Admin do rodapé não colapsando de verdade (padding incondicional não ia a zero junto com a `grid-template-rows` — corrigido, padding agora só existe quando `collapsed || adminOpen`).

Internações (lista), Prontuários (lista — busca/filtro + card do tamanho de Internações), Financeiro: DRE, Contas a Pagar, Fluxo de Caixa, Planos de Saúde/A Receber, Análise de Receita, Custos de Pagamento, Receitas (Orçamentos/Lançamentos/Custos de Pagamento já estavam bons, só conferidos), Ajuda (abas viram dropdown no mobile), Superadmin > Financeiro (também ganhou o namespace de i18n inteiro que faltava), Superadmin > Clínicas (já estava ok).

Balcão: carrinho/checkout virou barra fixa no rodapé (badge com contagem) + modal (bottom sheet) no mobile, em vez de ficar embaixo da grade de produtos. **Não testado visualmente ainda** — próxima sessão, abrir `/balcao` no mobile, adicionar produto, conferir a barra aparecendo e o modal abrindo/fechando certo.

### Pendente — retomar aqui

Ainda não revisadas (grande maioria do app): Dashboard, Agenda/Calendar, Pacientes, Responsáveis, WhatsApp, Chatbot-workflows, todas as ~21 páginas de Settings, Superadmin > Suporte, Superadmin > Access-control/permissions, Tasks, Profile, Bulário, Vacinas, Acompanhamento, e as telas clínicas (Prontuário [id]/prontuario, Prescrições, Exames, Internações [id], Termos Clínicos). Seguir o checklist acima página por página — muitas devem estar OK (o padrão de grid 1-coluna já é o default em boa parte do app), mas as com tabela larga ou gráfico merecem atenção prioritária.

## Iniciativa: módulo de Estoque completo

Objetivo: sair de uma "farmácia simples" (uma tabela `products` com nome/preço/estoque solto) para um estoque de verdade — categorias hierárquicas, fornecedores, ledger de movimentações, entrada de nota fiscal com Custo Médio Ponderado (CMP), débito automático ao aprovar orçamento/lançar custo de internação, alertas de estoque baixo, PDV (Balcão) de nível superior. `DOCS/modulo-estoque.md` é a documentação de referência (outro projeto, Next.js Server Actions + Supabase/RLS/RPC) — serve só como **referência conceitual de regra de negócio**, não como arquitetura a copiar; o NixVet é NestJS+Sequelize com toda lógica em application code (zero triggers/RPC de banco no projeto inteiro).

### Decisões de escopo já fechadas com o usuário (não reabrir)

1. Gestão de estoque (categorias/fornecedores/movimentações/nota fiscal) **fica dentro de Settings > Produtos** — não vira seção própria de nível superior.
2. Débito automático de estoque ao aprovar orçamento (`BudgetsService.approve`) e ao lançar custo de internação (`HospitalizationsService.createCost`) **entra no escopo** — NixVet não tem um "concluir atendimento" único como o projeto de referência, então são esses dois pontos que fazem esse papel.
3. Um **Balcão/PDV novo, de nível superior no menu** (grid de cards de produto → checkout) substitui o dialog simples de "Nova Venda" que hoje vive em `settings/produtos`.
4. Histórico de custo por produto **com gráfico** (Recharts já é dependência do projeto).

Fora de escopo (mesmo estando na doc de referência): leitor de código de barras via câmera/pistola/scanner remoto (só um campo de texto `internal_code`), comissão por venda de produto (não existe sistema de comissão no NixVet), drag-and-drop de categorização, rateio de frete/impostos, FIFO/PEPS.

### Status: as 5 fases entregues — módulo funcionalmente completo (não commitado ainda)

Entrega faseada, cada fase revisável isoladamente antes de avançar — todas testadas com scripts de smoke real contra o Postgres local (`tmp-smoke-*.ts` na raiz do `NixVet-BE`, rodados via `npx ts-node -r tsconfig-paths/register` e sempre apagados depois, nunca commitados):

- ✅ **Fase 1 — núcleo**: categorias (`product_categories`, 2 níveis, profundidade validada em `ProductCategoriesService`) + fornecedores (`suppliers`) + ledger append-only (`product_stock_movements`) + `products` ganhou `item_type`/`category_id`/`supplier_id`/`minimum_stock`/`internal_code`, e `stock_quantity` migrou de INTEGER pra `DECIMAL(12,4)` (insumo fracionado — ex. 2,5 ml — é rotina em internação veterinária). Motor único de mutação `StockService.mutateStock()` (`NixVet-BE/src/modules/products/stock.service.ts`) — todo caminho que mexe em estoque passa por ele, nunca deixa ficar negativo em modo `'strict'`. `ProductsService.createSale` já usa esse motor — fecha o bug antigo "permite negativo, controle fino fica pra depois". Frontend: `settings/produtos` ganhou abas Categorias/Fornecedores/Movimentações.
- ✅ **Fase 2 — entrada de nota fiscal + CMP**: tabelas `stock_entries`/`stock_entry_items`, `StockService.applyStockEntry`/`cancelStockEntry` (CMP recalculado em transação Sequelize, cancelamento com reversão de custo simplificada — só recalcula pelo caminho exato quando é a compra mais recente, sem replay retroativo em nota antiga). Integra com `PayablesService` (categoria `medication_purchase`/`material_purchase`, já existentes), não com `financial-reports` direto. Frontend: abas Entradas de Estoque e Histórico de Custo (Recharts).
- ✅ **Fase 3 — Balcão (PDV)**: página nova `/balcao` (nível superior no menu, `main` section), grid de cards de produto (desabilitado sem estoque, badge âmbar no mínimo) + carrinho, reaproveita `POST /products/sales` (agora em modo estrito). Dialog antigo de "Nova Venda" dentro de `settings/produtos` foi **removido** (não deixado dormente — validado antes de apagar). Chave de menu `balcao` precisou ser adicionada em **dois lugares**: `NixVet-BE/src/core/rbac/permissions.ts` (`MENU_KEYS`/`CLINIC_MENUS`/`reception`) e `NixVet-FE/src/lib/role-permissions.ts` (mirror) — é um sistema de RBAC **legado**, baseado em `user.role`, **paralelo e desconectado** do sistema novo de `access_profiles`/`permissions` granulares (`stock.read` etc.) usado nos guards da API; a Sidebar/Command Palette lê exclusivamente desse legado (`getMenuPermissionsForRole`), não dos `stock.*` permissions.
- ✅ **Fase 4 — débito automático + alertas**: `BudgetsService.approve()` debita estoque de itens `item_type==='product'` (mode `'clamp'`) e ganhou guarda contra duplo-approve (bug pré-existente, sem essa guarda dobraria o débito). `HospitalizationsService.createCost()`/`updateCost()` (novo, `PATCH /hospitalizations/:id/costs/:costId`, reconcilia só a diferença de quantidade se o produto referenciado não mudou)/`deleteCost()` — todas dentro de transação, condicionadas a `type IN ('material','medication') && reference_type==='product' && reference_id` (opt-in, maioria dos itens continua free-text sem afetar estoque). `medication_administration` **não** virou gatilho (decisão consciente — criaria um segundo caminho de débito desacoplado do dinheiro, risco de contar o mesmo insumo duas vezes). Notificação `low_stock` via `ClinicNotificationsService.existsUnreadFor` (dedupe) + `transaction.afterCommit(...)`; sino do header (`layout.tsx`, `notificationTypeMeta()`) ganhou o case novo (ícone `PackageX`, mesmo padrão de string hardcoded pt-BR que os outros tipos ali, **não** `t()` — esse arquivo nunca entrou na iniciativa de i18n, não confundir com padrão a seguir em outro lugar).
- ✅ **Fase 5 — Balcão fecha a venda na hora (forma de pagamento no checkout)**: antes, toda venda de produto (inclusive pelo Balcão) nascia como lançamento financeiro **sugerido**, precisando ser confirmado depois em Financeiro > Lançamentos — mais parecido com "orçamento" (cobra depois) do que com um PDV de verdade. `CreateProductSaleDto` ganhou `payment_method?` opcional; quando informado, `ProductsService.createSale` chama `financialService.createSuggestedEntry(...)` e, em seguida, `financialService.confirmEntry(...)` (mesma função que Financeiro já usa, com gross-up de taxa de cartão) — a venda já sai **confirmada**, sem passo manual depois. Sem `payment_method` (nenhum outro caller usa isso hoje), preserva o comportamento antigo. `/balcao` ganhou um 2º passo de checkout (`step: 'cart' | 'payment'`) — "Ir para pagamento" busca `GET /financial-reports/entries/payment-options?amount=X` (`usePaymentOptionsMutation`, já existia, usado em `financeiro/lancamentos`) e mostra os métodos com o valor com taxa embutida (cartão parcelado sobe o valor cobrado do cliente, a clínica sempre recebe o valor cheio) — mesma UX/matemática do dialog de "confirmar recebimento" de Lançamentos, só que embutida no fluxo de venda em vez de um passo separado depois.

### Gotchas técnicos (aprendidos nas 4 fases — não redescobrir)

- **Bug real em `INSERT ... SELECT` multi-linha com `:id` fixo em migration**: o padrão usado em `20260715113000-add-users-products-create-update-permissions.js` (propagar uma permissão nova pra todo `access_profile` que já tinha a permissão "fonte") gera **um único `uuidv4()` reaproveitado em todas as linhas** do `INSERT ... SELECT`. Como duas linhas com a mesma PK dentro do **mesmo** comando colidem e o `ON CONFLICT DO NOTHING` descarta tudo depois da primeira **silenciosamente** (sem erro), só o primeiro perfil correspondente recebe a permissão — confirmado ao vivo: rodar a migration nova (`20260821133000-add-stock-permissions.js`) só propagou pra `superadmin`, não pra `admin`/`manager`/etc., até eu trocar por um loop com um `INSERT` por linha (cada um com seu próprio `uuidv4()`), igual o padrão já usado em `attachPermissionsToProfile()` do seeder `20260715090000`. **Nunca copiar o padrão antigo de propagação em massa num único `INSERT...SELECT`** — sempre um `INSERT` por linha. A migration antiga não foi corrigida (já rodou em produção) — na prática funciona porque o seeder idempotente costuma rodar de novo no deploy e reconcilia o estado, mas é sorte, não corretude.
- **`products.stock_quantity` e toda coluna de quantidade de estoque são `DECIMAL(12,4)`, nunca `INTEGER`** — insumo/medicamento fracionado (ml, mg, meio comprimido) é rotina em internação. `StockService.round4()` arredonda toda operação a 4 casas antes de gravar, pra não acumular drift de ponto flutuante.
- **Migration de `ALTER COLUMN ... TYPE` em tabela existente**: testado com `db:migrate` + `db:migrate:undo` + `db:migrate` de novo contra o Postgres local, sem perda de dado — `USING stock_quantity::DECIMAL(12,4)` no `up`, `USING ROUND(stock_quantity)::INTEGER` no `down`.
- **`transaction.afterCommit(callback)` do Sequelize — nunca fire-and-forget**: a primeira versão do hook de notificação de estoque baixo era `t.afterCommit(() => { this.notifyLowStockIfNeeded(...).catch(...) })` — **sem `return`**. Isso deixa a promise interna solta: o runner de hooks do Sequelize só espera o que o callback *retorna*, então `mutateStock()` podia resolver (e o teste de smoke correspondente falhava, contagem de notificação vindo 0) **antes** da notificação realmente existir no banco — não é só um detalhe de teste, é uma condição de corrida real em produção também (ex.: uma resposta HTTP podendo voltar pro client antes do INSERT commitar). Corrigido trocando pra `t.afterCommit(() => this.notifyLowStockIfNeeded(...).catch(...))` (arrow function retornando a promise direto) — agora o Sequelize aguarda de verdade, e o `.catch()` interno garante que uma falha na notificação nunca derruba a mutação de estoque já commitada. **Qualquer `afterCommit` novo neste projeto precisa retornar a promise, nunca disparar sem aguardar.**
- **RBAC de menu é duplo e desconectado** (ver Fase 3 acima): `stock.*`/`products.*` (novo, granular, usado nos `@Permissions()` guards da API) não tem nenhuma relação com as chaves de menu (`products`, `balcao`, `financeiro-produtos` etc., usadas pela Sidebar/Command Palette/`+Novo`) — essas vêm de `getMenuPermissionsForRole(user.role)`, um sistema baseado em role string, mais antigo. Adicionar uma tela nova ao menu = editar os dois arquivos de `MENU_KEYS`/`MENU_BY_ROLE` (BE `core/rbac/permissions.ts` + FE `lib/role-permissions.ts`), não basta dar permissão no `access_profiles`.
- **`user.permissions` (as chaves de menu) fica preso em `localStorage` até relogar** — `SessionService.buildStaffSession()` (BE) recalcula `permissions` a cada login **e** a cada refresh de token (`AuthService.refreshSession` chama `buildStaffSession` de novo), então o backend sempre manda a lista atualizada. O problema é do lado do cliente: `renewSession()` (`NixVet-FE/src/lib/axios.ts`) só faz `POST /auth/refresh` e **descarta o corpo da resposta** (`.then(() => undefined)`) — nunca atualiza o `user` salvo em `localStorage`. Resultado: um usuário com sessão já aberta antes de uma chave nova ser adicionada ao menu (ex.: `balcao` na Fase 3) **não vê o item novo até deslogar e logar de novo** — não é bug de permissão nem de cache do Next, é `localStorage` desatualizado mesmo. Foi exatamente o que aconteceu comigo mesmo — usuário não achava o botão do Balcão logo depois dele ter sido adicionado. **Primeira coisa a perguntar quando "adicionei um item no menu e não aparece": já deslogou e logou de novo?** Antes de investigar RBAC/cache/build.

## Iniciativa: tradução i18n da plataforma (pt/en/es)

Objetivo: tirar todo texto fixo em português das páginas autenticadas (`src/app/(app)/**`) e passar por `react-i18next`, com R$/U$/Peso dinâmico conforme idioma.

### Padrão estabelecido (siga isso em qualquer trabalho novo de i18n)

- Um único namespace `common`. Chaves em `src/locales/{pt,en,es}/common.json`.
- Uma seção de topo por página (ex.: `financeiroReceitas`, `patients`, `calendar`). Página de referência 100% traduzida e didática: [`src/app/(app)/financeiro/receitas/page.tsx`](src/app/(app)/financeiro/receitas/page.tsx).
- `import { useTranslation } from '@/hooks/useTranslation'; const { t } = useTranslation();` (ou `useTranslation('common')` — equivalente, `common` é o namespace default). Strings viram `t('secao.chave')`; interpolação com `t('...', { var })`.
- Dinheiro: `useCurrencyFormatter()` de [`src/lib/i18n/currency.ts`](src/lib/i18n/currency.ts) — troca símbolo/separador conforme idioma (R$/pt-BR, U$/en-US, Peso/es-AR). Substitui qualquer `fmt`/`fmtBRL` local hardcoded em `'pt-BR'`/`'BRL'`.
- Componentes com valor monetário: [`CurrencyInput`](src/components/ui/currency-input.tsx) (já locale-aware).
- Datas (`toLocaleDateString('pt-BR')` etc.) foram deliberadamente **deixadas de fora** do escopo em todas as páginas já feitas — é formatação, não string de UI; não existe ainda um `useDateFormatter` equivalente ao de moeda.
- Módulo-level consts que viram labels traduzidas (ex.: `STATUS_LABELS`) precisam ser convertidas em função `getX(t: TFunction)` chamada dentro do componente — const de módulo não tem acesso ao hook.
- **Merge de JSON com trabalho paralelo**: nunca deixe dois processos editando o mesmo arquivo de locale ao mesmo tempo — condição de corrida. Faça o merge sequencialmente. Depois de cada merge, valide com `node -e "JSON.parse(require('fs').readFileSync('src/locales/pt/common.json','utf8'))"` (repita para en/es) e rode `npx tsc --noEmit -p tsconfig.json`. Cuidado: texto que vier com `&amp;` deve virar `&` literal (não é HTML).

### Estado em 06/11/2026: tudo que é texto de tela está traduzido

Uma varredura em três passadas (JSX, propriedades de objeto e literais soltos, mais texto sozinho em linha de JSX) achou
~250 textos fixos em português fora do `t()`, e eles foram traduzidos para pt/en/es:

- **Componentes de toda tela:** paginação, banners de assinatura e de e-mail, tela de erro (inclusive a global), 404, busca
  rápida, menu "+ Novo" (rótulos saíram de `config/quick-create.ts` para chaves), cookies, checklist, notificações.
- **Telas internas:** Tarefas, Upgrade de plano, Central de Ajuda, WhatsApp, Suporte e Clínicas do superadmin, editor de
  fluxos do chatbot, Termos, Permissões, Responsáveis (mensagens de validação).
- **Compartilhado:** recorte de foto, mídia do WhatsApp, mensagens de erro de rede e de servidor, idade (ano/mês com
  plural), tipo de logradouro, nomes dos planos (`lib/i18n/plans.ts`) e status de assinatura.
- **Páginas públicas:** login, esqueci a senha, convite, cadastro da clínica, verificação de receita, landing (hero,
  diferenciais, tour do produto, ROI, planos, FAQ, rodapé).

O teste `src/locales/locales.test.ts` exige que **toda chave usada no código exista no pt** (o teto era 80 e foi zerado) e
que pt/en/es tenham as mesmas chaves e variáveis.

### Fica em português de propósito (não é esquecimento)

- **Corpo das páginas legais** (`privacidade`, `politicas-uso`, `termos-servicos-aplicativo`): são documentos reais e
  longos. Só a moldura (`LegalDocumentShell`) é traduzida; traduzir contrato e política exige revisão de advogado.
- **Catálogo de planos e FAQ** (`lib/plans.ts`, `faq-items.tsx`): o texto em português é a fonte do dado estruturado da home
  (JSON-LD) e o fallback; a tela usa as chaves e testes garantem que não divergem.
- **Metadados de SEO do servidor** (`title`/`description` das rotas, `lib/seo.ts`).
- **Dados gravados e impressos em documento clínico:** nomes de vacina do calendário brasileiro, via de administração das
  receitas, espécie e sexo do paciente (o rótulo exibido é traduzido, o valor gravado não).
- **Conteúdo que vem do backend:** artigos e respostas da assistente de ajuda, mensagens de erro da API, e-mails e PDFs.
- **Datas** (`toLocaleDateString('pt-BR')`): formatação, não texto de interface; não existe `useDateFormatter`.

### Armadilhas desta rodada (não redescobrir)

- **`lib/` fora do React usa `i18n.t`** (`import i18n from '@/lib/i18n/instance'`), não `useTranslation`. Isso inicializa a
  instância ao importar, e teste que antes dependia de o `t()` devolver a chave passou a receber o texto em pt: esses testes
  usam `vi.mock('react-i18next', () => import('@/test-utils/react-i18next-eco'))`.
- **`dayjs.locale('pt-br')` no módulo de uma tela** força português nas datas do app inteiro ao abrir a tela. Quem define
  é o `AppProviders`.
- **Schema zod com mensagem traduzida** precisa ser montado dentro do componente (`useMemo(() => build(t), [t])`), senão a
  mensagem fica presa ao idioma de quando o módulo carregou.
- **Marcação em texto** (negrito, link) usa `Trans` com `components`; plural usa `_one`/`_other`.
- **Texto que muda de quebra de linha por idioma** (título de CTA) vai numa chave só, com `
` e destaque `<hl>…</hl>`.

### Nota lateral (não é i18n, mas foi corrigido na mesma sessão)

`color-scheme: only light` (não só `light`) em `globals.css` e no `viewport` do `layout.tsx` — resolve o Chrome Android "force-dark" reescrevendo as cores do site em alguns aparelhos mesmo sem nenhuma regra `prefers-color-scheme` no nosso CSS.

## Suíte de testes do front (2026-10-28), com e2e desde 29/12/2026

Entrou na `main` pelo PR #1 em 28/10/2026, com build, lint, test e typecheck verdes. O NixMed (BE, FE e
Mobile) recebeu a mesma suíte no mesmo dia e foi implantado junto com o renome de domínio humano. O que
falta aqui: portar testes e piso de cobertura para o NixVet-BE, e corrigir o
`Accept: application/problem+json` (ver achados abaixo).

Correções de produto que a suíte forçou, já na `main`: o menu lê o `localStorage` por
`useSyncExternalStore` com snapshot de servidor (`useMinhasPermissoes`), o que acabou com o erro de
hidratação #418 em toda tela logada; o `DashboardCreateFormDialog` usa `md:max-h-[90dvh]!` e
`md:overflow-hidden!` para vencer o `md:max-h-none` do `DialogContent` base (sem isso o modal passava da
janela em notebook de 720 px, com o botão Criar fora da tela); e `RANK_ENTERPRISE` em `lib/plans.ts`.

`npm test` roda o Vitest (jsdom + Testing Library, `vitest.config.mts`); `npm run test:coverage` mede e
aplica o **piso de cobertura**, que só sobe (hoje: total 12%, `lib/` 94%). O CI tem o job `test`, que
também bloqueia o deploy. Os testes ficam ao lado do código (`*.test.ts(x)`).

- Cobertos: quase toda `lib/` (telefone, paginação, `problem`, interceptor do axios com renovação de
  sessão e 402, CSP, planos, portão de sessão, matriz de permissões, analytics/consentimento),
  `useBillingStatus`, `useUnreadNotificationsCount` (regressão do `NaN` de 25/08), `TelefoneInput`,
  `ListPagination`, `EstadoErro` e a paridade dos 3 idiomas.
- **E2e (`npm run test:e2e`)**: Playwright contra a stack local, com banco próprio (`nixvet_e2e`). Como subir em
  `e2e/README.md`. Cobre login, esqueci a senha, responsável e paciente, Agenda, celular, permissões, 29 rotas,
  financeiro do responsável, desfechos da ocupação e, direto na API, o encaixe e o reenvio offline do app.
  Não roda sozinho em lugar nenhum: rode antes de mexer em login, Agenda ou permissão.
- **Formulário com senha leva `method="post"`**: sem isso, enviar antes de o JavaScript carregar põe a senha na URL.
- **Armadilhas que custaram tempo**: `mockReset()` num `beforeEach` junto com mock que lança erro faz o
  erro vazar para o teste (a config já usa `restoreMocks`); o login da API tem limite de 10/min e 60/h por
  IP, então e2e faz um login só e reaproveita a sessão (`storageState`).
- **Achados** (ver `NixMed-BE/docs/pendencias-nixmed.md`): `planMeetsRequirement('enterprise')` tratava o
  plano como essencial (corrigido); o interceptor do axios nunca consegue pedir `problem+json` porque o
  axios já preenche `Accept` (documentado em `axios.test.ts`, correção pendente).

Plano completo (backend, mobile, CI) em `NixMed-BE/docs/pendencias-nixmed.md`, seção "Suíte de testes".

## Gotchas técnicos (aprendidos em sessões recentes — não redescobrir)

- **`useQuery` vem de `@/hooks/useQuery`, não do `@tanstack/react-query`** (o lint cobra). Todo `loading.tsx` cria um Suspense, e o React hidrata a página depois do layout. Se uma resposta pedida pelo layout chegava nesse intervalo, a página hidratava com dado onde o servidor desenhou "carregando": React #418 intermitente (6 de 25 aberturas de `/internacoes/[id]`, zero depois da correção em 30/12/2026). **O mesmo vale para o idioma**: `useTranslation` e `Trans` vêm de `@/hooks/useTranslation` (o lint cobra), porque o inglês ou o espanhol salvo entrava antes de a página hidratar (#418 em 14 de 33 telas, zero depois da correção em 31/12/2026). Texto desenhado no primeiro render não pode sair de `i18n.t` nem de `i18n.language` da instância global. Para ver a diferença exata que o React achou, rode `next dev` e leia o erro no console. O `next dev` cria um `AGENTS.md` na raiz; não é nosso.
- **Clique na lista de um Popover dentro de um Dialog cai no campo de trás = Radix duplicado**: Dialog e Popover só se reconhecem se usarem a mesma cópia de `@radix-ui/react-dismissable-layer`. O lockfile da migração para o Next 16 (23/09/2026) ficou com 10 cópias, porque `cmdk` e `vaul` puxavam um `react-dialog` mais novo que o do `radix-ui`, e o `PacienteBusca` parou de aceitar mouse em todo modal. Segura isso o override `@radix-ui/react-dialog` no `package.json`; ao subir o `radix-ui`, acompanhe a versão. Teste: `popover-em-dialog.test.tsx`.
- **Traduções não atualizam em dev mesmo com o JSON certo**: `i18next.init()` (em [`src/lib/i18n/instance.ts`](src/lib/i18n/instance.ts)) só rodava uma vez por aba — o guard `if (!i18n.isInitialized)` bloqueava qualquer reload de recursos no Fast Refresh, então editar `locales/*.json` no meio de uma sessão de dev nunca aparecia sem reload manual completo (F5). **Corrigido**: agora, quando já inicializado, chama `i18n.addResourceBundle(lng, 'common', resources[lng].common, true, true)` pra cada idioma (só em dev, `NODE_ENV !== 'production'`). Se ainda aparecer chave crua tipo `prescriptions.form.x` na tela em vez do texto traduzido, é sinal de que essa correção quebrou ou de que o JSON tem erro de sintaxe — não é mais "precisa dar F5".
- **Alargar um `DashboardCreateFormDialog` não funciona via `containerClassName`**: essa prop só afeta um `<div>` interno que já é `w-full` do que o `DialogContent` externo renderizar — não tem efeito nenhum sozinha. O componente base do shadcn (`src/components/ui/dialog.tsx`) tem `sm:max-w-lg` (512px) cravado no `DialogContent`; pra vencer isso é obrigatório usar `contentClassName`, e o valor **precisa ter o mesmo prefixo `sm:`** (ex.: `contentClassName="sm:max-w-3xl"`), senão o `twMerge` não reconhece como o mesmo "grupo" de utility e o `sm:max-w-lg` do componente base continua ganhando na cascata. Pra caber sempre com folga sem estourar telas menores, usar `min()`: `max-w-[min(calc(100%-4rem),64rem)] sm:max-w-[min(calc(100%-4rem),64rem)]`. Pra forçar altura máxima (não só `h-fit` até o conteúdo crescer), passar `h-[90dvh]` no mesmo `contentClassName`.

## Prescrições: prévia do documento ("Nova Prescrição")

O modal de criar prescrição ([`src/app/(app)/prescriptions/page.tsx`](src/app/(app)/prescriptions/page.tsx)) agora tem formulário + prévia lado a lado (`md:` 1200px+; abaixo disso a prévia nem aparece — não vale como aba, decisão explícita do usuário porque "notebook de 13'' não é mobile" e não sobra espaço nem pro formulário sozinho nesse breakpoint).

- A prévia é um fac-símile HTML/Tailwind do documento (`PrescriptionPreview`), **não** o PDF real — aquele é gerado sob demanda no backend só depois de criado/assinado (`prescription-pdf.generator.ts`, ~1240 linhas, layout por modelo legal).
- Restrição importante: o **modelo legal (simples/controle especial/notificação veterinária) só é escolhido na tela de assinatura**, não na criação — então a prévia não pode mostrar via/validade/QR/assinatura reais sem inventar dado. Por isso tem um selo âmbar "Rascunho — via e validade definidas ao assinar" no lugar da pílula verde "Via única" que o PDF real mostra. Se um dia a escolha do modelo legal migrar pra tela de criação, esse selo deveria virar a pílula de verdade.
- `buildDosageParts()` (função pura, topo do arquivo) monta a frase de posologia ("1 comp. — a cada 12 horas, por 7 dias") e é reusada tanto no card de cada medicamento quanto na prévia — não duplicar essa lógica se mexer em um dos dois lugares.

## WhatsApp: mensagens apagadas ("Mensagem apagada")

"Apagar para todos" do WhatsApp chega da Z-API como um `ReceivedCallback` comum (não um evento separado), com `notification: "REVOKE"` no lugar de conteúdo de mensagem. **Não documentado com exemplo de payload pela Z-API** (confirmado direto na doc deles em 2026-08-21) — só a lista de tipos (`REVOKE`, `GROUP_CREATE`, `CALL_MISSED_VOICE` etc.) sob um campo `notification`, sem mostrar se `messageId` nesse evento é o id da mensagem revogada ou do próprio evento.

- Implementado defensivamente em `handleMessageRevoked()` (`NixVet-BE/src/modules/whatsapp/whatsapp.service.ts`): tenta casar tanto `body.messageId` quanto `body.notificationParameters[0]` contra `wam_id`. Se nenhum bater, loga `WARN "REVOKE recebido sem mensagem correspondente"` em vez de falhar silenciosamente — **se o recurso não estiver marcando mensagens reais como apagadas em produção, procurar esse log primeiro** pra descobrir qual dos dois campos a Z-API está realmente usando.
- Marca `whatsapp_messages.revoked_at` (migration `20260821120000-add-revoked-to-whatsapp-messages.js`) sem apagar `body_text`/`body_payload` — mantém histórico pra auditoria da clínica. A tela (`whatsapp/page.tsx`) que esconde o conteúdo original e mostra "Mensagem apagada" quando o campo está preenchido.
- Testado ponta a ponta simulando o webhook via curl contra o backend local (não dá pra testar com WhatsApp real sem um número conectado) — ver seção de teste na conversa que gerou essa feature se precisar reproduzir.

## WhatsApp: teaser de trial (plano Clínica)

Além do bloqueio duro já existente (`PlanUpgradeGate` — esconde a página inteira, usado em `settings/chatbot`), agora existe um segundo padrão de gating em [`whatsapp/page.tsx`](<src/app/(app)/whatsapp/page.tsx>): conteúdo real fica visível mas borrado/travado (`pointer-events-none blur`) com um card sobreposto convidando a assinar o plano Clínica, pra trial sem plano dar um "gostinho" da função em vez de topar com um bloqueio total. Condição: `billing.status === 'trial' && !planMeetsRequirement(billing.billingPlan, 'clinica')`. Se outra tela pedir esse mesmo comportamento "teaser" (visível mas travado) em vez do bloqueio duro, replicar esse padrão em vez do `PlanUpgradeGate`.

## Outras mudanças recentes (changelog rápido, sem pendência)

- **Responsáveis** ([`owners/page.tsx`](<src/app/(app)/owners/page.tsx>)): sanfona por responsável listando os pets dele (via `usePatientsListQuery(tutorId)`, só busca quando expandido) com link direto pro prontuário — pra desambiguar quando a clínica tem vários pets com nome igual.
- **Prontuários** ([`medical-records/page.tsx`](<src/app/(app)/medical-records/page.tsx>)): filtro por responsável (combobox com busca, backend filtra via `tutor_id` com paginação correta — não é busca de texto na página atual como o campo de busca ao lado). Visualmente os dois campos (busca + filtro) formam um controle só (`rounded-l-full`/`rounded-r-full` sem gap entre eles).
- **Contas a Pagar** ([`financeiro/contas-pagar/page.tsx`](<src/app/(app)/financeiro/contas-pagar/page.tsx>)): modal "Nova Conta" migrado de `Sheet` (drawer lateral) pra `DashboardCreateFormDialog` — estava destoando visualmente do resto do app, que usa esse componente em todo lugar (ver `orcamentos/page.tsx` como referência de layout de formulário em grid).
- **Sidebar — bloco "Admin" do rodapé** ([`(app)/layout.tsx`](<src/app/(app)/layout.tsx>), `SidebarNav`): passou por várias rodadas de polish visual a pedido do usuário — contraste do texto (`text-white/55` → `/90`), botão de toggle agora sangra até a borda real da sidebar via margem negativa (`-mx-4` cancelando o `px-4` do container pai + `px-4` de volta no próprio botão) em vez de ser um pill menor flutuando dentro de um container com padding — o pedido explícito foi "a seção toda seja literalmente um botão, não um botão dentro de uma seção". **Gotcha técnico generalizável sobre a animação de abrir/fechar** (3 rodadas até ficar suave de verdade):
  1. Começava com `max-height: 0 → 999px` (fixo) — ficava visivelmente travada porque o easing é calculado pra distância inteira (0→999px) mesmo o conteúdo real medindo uma fração disso, então quase todo o movimento "de verdade" acontece espremido numa fatia pequena da curva. Trocado por `grid-template-rows: 0fr → 1fr` (`grid` no wrapper, `overflow-hidden` + `min-h-0` no filho) — anima com base no tamanho real do conteúdo, não um teto arbitrário.
  2. Mesmo assim ainda tinha uma "travinha": o `padding-bottom` de safe-area (`calc(0.75rem+env(safe-area-inset-bottom))`) e a opacidade só existiam condicionalmente quando aberto — isso muda a altura *natural* do conteúdo no meio da transição (um salto discreto competindo com a transição suave de `grid-template-rows`) e faz duas propriedades (altura + opacidade) animarem em paralelo, que costuma ler como "engasgado" em vez de um movimento só. Fix final: `padding-bottom` sempre presente (incondicional) e **sem** transição de opacity — só a altura da track anima, ponto.
  3. **Regra geral pra qualquer collapse/accordion futuro neste app**: (a) nunca `max-height` fixo grande, usar `grid-template-rows: 0fr/1fr`; (b) nunca deixar padding/margin do conteúdo mudar condicionalmente junto com a transição — mantenha o padding fixo e deixe só a track do grid animar; (c) anime uma propriedade só — não some opacity + altura ao mesmo tempo esperando suavidade.
- **Balcão** ([`balcao/page.tsx`](<src/app/(app)/balcao/page.tsx>)): ganhou um botão "Estoque" no cabeçalho linkando direto pra `/settings/produtos` — atalho pedido pelo usuário porque, mesmo a gestão de estoque já existindo em Configurações, faz sentido ter acesso rápido a partir do PDV (ex.: perceber que faltou estoque no meio de uma venda). Fica travado junto com o resto da página durante o passo de pagamento (mesma classe `pointer-events-none` do grid de produtos), pra não dar pra navegar pra fora no meio de uma venda.
