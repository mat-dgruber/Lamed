# Spec — Corrigir achados da revisão do working tree

- **Data:** 2026-11-19
- **Status:** Implementação corrigida; verificação independente em andamento
- **Origem:** revisão read-only do working tree (116 arquivos rastreados alterados, além de arquivos novos/removidos)
- **Artefato:** `docs/ai/specs/` conforme `AGENTS.md`
- **Escopo:** remediação dos achados confirmados; implementação autorizada após aprovação do usuário em 2026-11-19

---

## 1. Problema e resultado esperado

A revisão identificou riscos de segurança e inconsistências nos contratos e artefatos do repositório. O objetivo é corrigir as causas sem apagar ou sobrescrever alterações locais preexistentes, assegurar que os contratos versionados correspondam ao runtime e deixar as decisões documentadas coerentes com a implementação.

**Resultado esperado:** quota pública não pode ser manipulada por um header de proxy não confiável; diálogos e temas devem funcionar conforme o estado real do frontend; validadores e documentação devem impedir ou revelar divergências.

## 2. Escopo

### 2.1 Segurança e quota pública

- Remover a confiança universal em `X-Forwarded-For` (`ProxyHeadersMiddleware` com `trusted_hosts="*"`) ou substituí-la por configuração explícita cuja origem confiável seja verificável no ambiente de deploy.
- Preservar a quota de cinco pedidos por IP por janela fixa de uma hora, `Retry-After` calculado pelo tempo restante e criação do pedido/quota na mesma transação.
- Não inventar endereços de proxy nem alterar configuração de infraestrutura sem evidência. Se a borda do Cloud Run não fornecer uma identidade de conexão utilizável, registrar o trade-off de IP compartilhado e encaminhar decisão de infraestrutura como bloqueio explícito; não aceitar header controlado pelo cliente como identidade de segurança.
- Testar a rota com valores variáveis de `X-Forwarded-For` e demonstrar que não escolhem a chave de quota quando não há proxy confiável configurado.

### 2.2 Validação e numeração de ADRs

- Restaurar no validador a unicidade dos identificadores numéricos e exigir `Status` e `Decisores`. Não exigir sequência sem lacunas: o padrão atual manda continuar a numeração, mas não declara lacunas inválidas; o número novo será maior que o maior identificador já usado, incluindo ADR legada congelada.
- Resolver a colisão atual entre duas ADRs `0003`, incluindo filename, referências, índice gerado e status da decisão. Preservar os identificadores já publicados; a ADR `0003` adicional será renumerada para o próximo número disponível após verificar referências.
- Manter a lista explícita de ADRs legadas congeladas; não alterar seu conteúdo nem adicionar ADRs novas a ela.
- Testar: duplicata reprova; lacuna isolada não reprova; ADR sem `Status` ou `Decisores` reprova; ADR legada listada permanece ignorada; ADR nova não pode ser congelada implicitamente.

### 2.3 Contratos e lockfile

- Regenerar `docs/api/openapi.json` para incluir todas as rotas públicas e administrativas de teen bases, parâmetros, schemas e respostas reais, sem introduzir alterações não relacionadas.
- Alinhar `package-lock.json` à versão do `package.json` sem atualizar dependências não relacionadas.
- Critério: comparação automatizada/inspeção comprova que a OpenAPI representa as rotas registradas e que os metadados de versão do lockfile e manifesto coincidem.

### 2.4 Frontend: diálogo e tema

- Fazer `team-modal` operar como diálogo modal real: abertura pela API modal nativa (`showModal()`), fechamento correspondente, foco contido enquanto aberto, fundo inerte, Escape e retorno do foco ao acionador. Preservar animação apenas se não quebrar o ciclo nativo de fechamento.
- Alinhar os seletores dos tokens escuros ao mecanismo efetivamente usado pela aplicação (`body.dark-mode` ou atributo/classe em `:root`), escolhendo um mecanismo único e verificando os quatro temas existentes: Claro, Escuro, Capycro e Alto Contraste.
- Critérios observáveis: fundo não recebe foco/interação enquanto modal aberto; Escape fecha; foco retorna ao elemento acionador; tema Claro fica claro sob preferência escura do sistema; tema Escuro aplica tokens escuros e mantém contraste/legibilidade nos cards alterados.

### 2.5 Integridade do binário Gitleaks

- O workflow usará checksum SHA-256 versionado no próprio repositório para a versão exata do Gitleaks fixada, revisado junto com a mudança de versão e validado antes da extração/execução. O arquivo de checksums obtido da mesma release deixa de ser fonte de confiança. Sem assinatura independente já configurada, não adicionar mecanismo de assinatura nem dependência nesta correção.
- Critérios: alteração do binário falha antes da extração/execução; atualização legítima do Gitleaks exige atualização explícita e revisável do checksum versionado; execução legítima continua escaneando o repositório.

### 2.6 Coerência documental

- Ajustar a ADR `ddd-pragmatico` para explicitar adoção gradual se esse for o comportamento decidido, sem afirmar que todos os handlers já usam Use Cases quando não usam.
- Atualizar o estado do plano de Abraços/Bases Teen para distinguir tarefas concluídas e pendentes ou identificá-lo claramente como roteiro histórico; não alterar a feature funcional.

## 3. Fora de escopo

- Implementar as correções nesta etapa; esta entrega termina com spec criticada e submetida à aprovação.
- Refatorar arquitetura de backend para Use Cases/UoW além do alinhamento documental explicitamente descrito.
- Alterar a regra/limite de quota, o contrato funcional do formulário, os dados Firestore ou criar migrações.
- Reorganizar ou reverter o restante dos 116 arquivos, incluindo mudanças independentes de AI Guides, frontend ou harness não listadas nos achados.
- Deploy, publicação, push, commits, atualização de dependências ou alteração de infraestrutura compartilhada.
- Avaliação visual completa do site fora dos componentes/modal/tema citados.

## 4. Histórias e critérios BDD

### História A — Visitante protegido por quota

**Como** operador do serviço, **quero** que a quota seja derivada de uma identidade de rede confiável, **para** impedir que um cliente a contorne alterando headers.

```gherkin
Cenário: header encaminhado arbitrário não troca a identidade da quota
  Dado que a aplicação não configurou um proxy explicitamente confiável
  Quando o mesmo cliente envia pedidos com diferentes valores de X-Forwarded-For
  Então todos usam a identidade derivada da conexão confiável
  E a quota de cinco pedidos por janela continua aplicada

Cenário: quota e pedido têm resultado atômico
  Dado que a quota ainda permite uma submissão
  Quando a gravação do pedido falha dentro da transação
  Então a quota não é consumida
  E nenhum pedido parcial é criado
```

### História B — ADRs verificáveis

**Como** mantenedor, **quero** que o validador detecte numeração ambígua e metadados ausentes, **para** evitar referências conflitantes e decisões sem contexto mínimo.

```gherkin
Cenário: números duplicados são bloqueados
  Dado que duas ADRs numeradas têm o mesmo identificador
  Quando o validador é executado
  Então termina com falha e identifica a duplicidade

Cenário: ADR sem metadados obrigatórios é bloqueada
  Dado que uma ADR não contém Status ou Decisores
  Quando o validador é executado
  Então termina com falha indicando o campo ausente

Cenário: ADR legada explicitamente congelada continua tolerada
  Dado que uma ADR anterior consta na lista legada
  Quando o validador é executado
  Então essa ADR é ignorada sem permitir congelar automaticamente uma ADR nova
```

### História C — Contratos do projeto sincronizados

**Como** consumidor e mantenedor da API, **quero** encontrar as rotas teen-bases na especificação OpenAPI e versões coerentes nos manifestos, **para** integrar e instalar o projeto sem divergências.

```gherkin
Cenário: OpenAPI contém as rotas reais
  Dado que os routers teen-bases estão registrados na aplicação
  Quando a especificação é gerada ou validada
  Então as rotas públicas e administrativas e seus schemas/respostas constam no JSON versionado

Cenário: manifesto e lockfile têm a mesma versão
  Dado que package.json declara uma versão
  Quando o lockfile é validado
  Então a versão raiz do package-lock.json é idêntica
```

### História D — Diálogo e tema acessíveis

**Como** pessoa que navega por teclado ou leitor de tela, **quero** um diálogo realmente modal e temas que correspondam à seleção da aplicação, **para** operar a página sem interagir com conteúdo de fundo ou receber cores incoerentes.

```gherkin
Cenário: modal prende interação e restaura foco
  Dado que o diálogo de biografia está aberto por ativação do cartão
  Quando navego por teclado ou pressiono Escape
  Então o foco permanece no diálogo enquanto aberto
  E Escape fecha o diálogo
  E o foco retorna ao cartão que o acionou

Cenário: seleção explícita do tema prevalece sobre o sistema
  Dado que a preferência do sistema é escura
  Quando o usuário seleciona o tema Claro
  Então os tokens dos cartões permanecem claros
  Quando o usuário seleciona o tema Escuro
  Então os tokens escuros são aplicados aos cartões e textos relacionados
```

### História E — Workflow de segredo autenticado

**Como** responsável por CI, **quero** validar a autenticidade do binário Gitleaks por canal independente antes de executá-lo, **para** reduzir risco de comprometimento da release usada no scan.

```gherkin
Cenário: binário adulterado não executa
  Dado que o binário baixado não corresponde à assinatura ou checksum confiável
  Quando o workflow valida a ferramenta
  Então o job falha antes de executar o binário

Cenário: binário autêntico executa o scan
  Dado que a assinatura ou checksum passa na validação
  Quando o workflow roda
  Então Gitleaks executa o scan normalmente
```

## 5. Riscos e decisões em aberto

- **Premissa ADR:** os guias exigem continuar a numeração, mas não definem continuidade sem lacunas; esta spec fixa unicidade, permite lacunas históricas e define próxima ADR como maior número usado + 1. A colisão `0003` será resolvida sem renumerar a ADR mais antiga, após confirmar e atualizar referências.
- **Gitleaks:** checksum SHA-256 da versão fixada será armazenado no repositório e revisado em diff; o checksum da mesma release não será usado como raiz de confiança. A revisão do checksum continua sendo um controle de mantenedor, não uma assinatura criptográfica independente.
- **Plano da feature:** atualizar checkboxes da implementação executada para concluídos e deixar apenas passos comprovadamente pendentes abertos. Preservar o documento como plano de execução rastreável, não convertê-lo em roteiro histórico.
- **Proxy Cloud Run:** a validação local não comprova como a borda altera `X-Forwarded-For`. Nenhum valor de `trusted_hosts` deve ser presumido; deployment continua bloqueado até verificar a origem confiável ou aceitar explicitamente a limitação de clientes agrupados pelo endereço de conexão observado.
- **UI:** verificação precisa incluir teste automatizado de interação e inspeção em navegador nos quatro temas; snapshots isolados não provam foco/inércia.

### 5.1 Alternativas avaliadas

| Domínio | Lean | Recomendada | Robusta |
|---|---|---|---|
| Identidade da quota | Remover middleware de proxy e usar peer de conexão, aceitando agrupamento atrás do proxy | Usar somente allowlist de proxies comprovada na plataforma; se não comprovável, aplicar opção Lean | Restringir ingress/edge e estabelecer identidade de cliente em infraestrutura controlada, com validação de deploy |
| ADR | Corrigir duplicidade e exigir unicidade/metadados; lacunas históricas são permitidas | Igual à Lean, com testes de regressão para legado, duplicidade e metadados | Adicionar verificação de referências cruzadas e execução obrigatória em CI |
| OpenAPI/versão | Atualização manual focalizada dos artefatos | Gerar OpenAPI pelo alvo oficial, validar rotas e sincronizar versão do lockfile | CI compara OpenAPI gerado com o versionado e valida versão do lockfile automaticamente |
| Modal/tema | Ajuste nativo de dialog e alinhamento dos seletores atuais | Testes de teclado/foco e quatro temas além da correção mínima | Testes E2E em navegador com leitor de tela/contraste e regressão visual |
| Gitleaks | Fixar SHA-256 conhecido e revisado no repositório para a versão exata | Igual à Lean; a mudança do checksum deve ser explícita no diff e o binário validado antes da extração | Proveniência/SLSA ou assinatura criptográfica com chave de confiança provisionada fora do workflow |

**Escolha:** abordagem recomendada por domínio; nenhuma infraestrutura nova, dependência, API pública ou migração é autorizada por esta spec. A alternativa robusta de ingress é uma decisão separada se a plataforma não fornecer uma origem confiável verificável. Para Gitleaks, o checksum versionado é uma âncora operacional de revisão, não autenticação independente contra comprometimento do repositório ou de mantenedores; fortalecer esse modelo exige decisão e provisionamento de confiança fora do workflow.

## 6. Validação e saída

- Backend: testes direcionados de quota e rota, incluindo wrapper transacional, IP/header e falha atômica; depois `cd backend && uv run pytest`.
- ADR: testes/fixtures de unicidade, lacunas, metadados e legado; rodar `python3 .agents/scripts/adr/validate_adrs.py` e gerador do índice; verificar links e referências.
- OpenAPI: gerar pelo alvo documentado no projeto, validar JSON e comparar rotas/schemas com aplicação.
- Frontend: testes Angular do modal e do tema, build e inspeção da jornada por teclado nos quatro temas. Cobrir os estados realmente afetados: modal fechado, aberto, fechando (se houver animação), Escape, foco inicial/retorno e tema Claro/Escuro/Capycro/Alto Contraste; não criar estados loading/empty/error para telas sem mudança de fluxo.
- Animação/transparência: se a transição do modal for mantida, respeitar `prefers-reduced-motion: reduce` (fechamento sem animação não essencial) e `prefers-reduced-transparency: reduce` (remover/reduzir blur); qualquer loop imperativo alterado deve derivar de tempo decorrido e animar apenas `transform`/`opacity`. Se nenhum loop/efeito for alterado, registrar como não aplicável.
- Gitleaks: validar fluxo em execução simulada/controlada, comprovando rejeição antes da execução em caso de integridade inválida.
- Documentos e versões: checar ADR/plano e igualdade das versões `package.json`/`package-lock.json`.
- Erros HTTP: preservar o envelope atual; RFC 9457 não faz parte desta correção cirúrgica, pois não foi identificado achado de incompatibilidade nesse contrato.
- Ao final: `git diff --check`; revisão dos diffs restrita aos arquivos desta spec; manter intactas todas as alterações pré-existentes fora do escopo.

## 7. Rollout e rollback

- Alterações locais e reversíveis; sem migração de dados prevista.
- Não realizar deploy, push ou alteração em infraestrutura compartilhada neste escopo.
- A correção de quota deve ser validada primeiro em ambiente de teste compatível com Cloud Run antes de depender de headers encaminhados em produção.
- Rollback por reversão dos arquivos de código/config/documentação específicos, sem remover nem restaurar alterações independentes do working tree.

## 8. Governança DACI e riscos de produto

- **Driver:** responsável técnico pela correção.
- **Approver:** usuário/mantenedor do projeto.
- **Contributors:** backend, frontend/a11y, CI/security e manutenção de ADR/OpenAPI.
- **Informed:** mantenedores e consumidores dos contratos afetados.
- **Valor:** risco baixo; evita bypass de limite e drift de contrato.
- **Usabilidade:** risco médio; modal deve preservar foco, Escape e interação visual.
- **Factibilidade:** risco médio; maior incerteza é a origem de IP no Cloud Run e o método de autenticação do binário.
- **Viabilidade:** sem nova coleta de dados ou mudança de retenção; preserva LGPD e endpoints existentes.
