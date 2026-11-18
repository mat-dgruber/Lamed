# Spec de Design — Abraços do Lamed: Mapa e Ranking de Bases Teen

- **Data:** 2026-11-17
- **Status:** Aguardando aprovação do usuário
- **Brainstorm:** superpowers:brainstorming (4 seções aprovadas em 2026-11-17)
- **Artefato:** padrão canônico `docs/ai/specs/` (AGENTS.md — nunca `docs/superpowers/`)
- **Stack:** Angular standalone + signals (frontend) · FastAPI + Firestore (backend) · Pydantic
- **Auditoria:** `/plan-criticize` executado em 2026-11-17 (risk 85 → blindado na v2 deste documento)

---

## 1. Contexto e Objetivo

Nos vídeos do Lamed, ao final, sempre enviamos abraços para as bases teen das classes das igrejas que nos acompanham. As bases pedem esses abraços por comentários no YouTube, Instagram ou WhatsApp, e a equipe os adiciona aos vídeos.

**Objetivo:** expor no site um **mapa do Brasil + pódio/ranking das bases que pediram abraços**, com entrada híbrida (formulário público + importação de comentários YouTube + cadastro manual), fila de revisão administrativa e destaque na Home e no `/apoie`.

**Resultados esperados:**
- Página pública `/abracos` com mapa coroplético (27 UFs) e pódio das top bases.
- Formulário público para pedir abraço, com revisão antes de publicar.
- Admin em `/admin/abracos` com fila de aprovação, CRUD de contadores e importador YouTube.
- Widgets de impacto (cards KPI) na Home e no `/apoie`.

---

## 2. Decisões de Design (aprovadas)

| # | Pergunta | Decisão |
|---|----------|---------|
| 1 | Entrada/gestão | **Híbrida**: formulário público + importação YouTube + manual, todos em fila de revisão (`pending`) |
| 2 | Visualização | **Mapa SVG do Brasil (27 UFs, choropleth) + Pódio** das top bases |
| 3 | Colocação | **Página dedicada `/abracos`** + widget na Home + bloco no `/apoie` |
| 4 | Fluxo admin | **Aprovação direta** (aprovar → `hugs_count += 1` imediato) + CRUD manual de contadores |
| 5 | Arquitetura de dados | **Abordagem A**: agregado `teen_bases` + fila `hug_requests` |
| 6 | Gráficos | **Port do Podio (Moxen) em `/abracos` sem botão de voto + cards KPI estilo Preferido (Moxen) na Home/Apoie** |

### 2.1 Restrições declaradas

- **Infra:** apenas serviços já existentes (Firestore, FastAPI, Angular). Nenhum novo serviço, fila ou dependência de runtime.
- **Segredos:** zero credenciais novas — importador YT usa `YOUTUBE_API_KEY` já em RAM.
- **Cota YouTube:** importação somente manual pelo admin (workflow do YT está desabilitado no repo); quota é limitada e não há cron.
- **Cobertura:** piso backend atual (67%) não pode cair; meta 80%.
- **Escopo de dados:** coleções 100% novas — nenhum dado existente é lido ou transformado por esta feature.

---

## 3. Modelo de Dados (Firestore)

### 3.1 Coleção `teen_bases` (read-model agregado)

Documento por base, deduplicado por chave normalizada.

```jsonc
{
  "normalized_key": "ibc jovem|sao paulo|sp",   // PK lógica: nome|cidade|uf normalizados
  "name": "IBC Jovem",
  "city": "São Paulo",
  "uf": "SP",                                    // validado contra lista das 27 UFs
  "hugs_count": 12,                              // incremento atômico na aprovação
  "church": "Igreja Batista Central",            // opcional
  "contact": "@handle",                          // opcional; não exposto publicamente
  "first_request_at": "<timestamp>",
  "last_hug_at": "<timestamp>",
  "active": true                                 // soft-delete no CRUD admin
}
```

**Normalização de `normalized_key`:** lowercase → trim → colapsar espaços → remover acentos (`São Paulo` → `sao paulo`). `key = f"{nome}|{cidade}|{uf}"` em minúsculas.

### 3.2 Coleção `hug_requests` (fila de escrita)

```jsonc
{
  "status": "pending",          // pending | approved | rejected | imported
  "origin": "site",             // site | youtube | manual
  "base_name": "IBC Jovem",
  "city": "São Paulo",
  "uf": "SP",
  "church": "…",                // opcional
  "message": "…",               // opcional, ≤ 500 chars
  "author_name": "…",           // opcional; NÃO exposto publicamente (LGPD)
  "youtube_comment_id": null,   // dedupe quando origin=youtube
  "youtube_video_id": null,
  "created_at": "<timestamp>",
  "resolved_at": null,
  "resolved_by": null           // uid do admin
}
```

**Invariante:** `approved` em `hug_requests` ⟺ transação que fez upsert em `teen_bases` + `hugs_count += 1`.

---

## 4. Modelos Pydantic (`backend/models.py`)

| Modelo | Campos principais |
|--------|-------------------|
| `TeenBase` | `normalized_key, name, city, uf, hugs_count, church?, active, first_request_at, last_hug_at` |
| `HugRequestCreate` | `base_name, city, uf (lista 27 UFs), church?, message? (≤500), author_name?, honeypot?` |
| `HugRequest` | `HugRequestCreate + id, status, origin, created_at, youtube_comment_id?` |
| `TeenBaseSummary` | `uf_counts: dict[uf, int]`, `total_bases`, `total_hugs`, `top_bases: list[TeenBase]` (limite 10) |

---

## 5. Endpoints

### Público (`backend/routes/teen_bases.py`, novo router registrado em `main.py`)

| Método | Rota | Descrição |
|--------|------|-----------|
| `GET` | `/teen-bases/summary` | `TeenBaseSummary` para mapa + pódio + KPIs. Cache HTTP 300s. |
| `POST` | `/teen-bases/requests` | Cria `hug_requests` com `status=pending`, `origin=site`. Honeypot + rate-limit. |

### Admin (`Depends(get_admin)`)

| Método | Rota | Descrição |
|--------|------|-----------|
| `GET` | `/admin/teen-bases/requests?status=pending` | Fila de revisão. |
| `POST` | `/admin/teen-bases/requests/{id}/approve` | **Transação Firestore**: upsert `teen_bases` (por `normalized_key`) + `hugs_count += 1` + `status=approved`. Idempotente (re-aprovar → 200 sem duplo incremento). |
| `POST` | `/admin/teen-bases/requests/{id}/reject` | `status=rejected`. |
| `POST` | `/admin/teen-bases` | Cadastro manual → cria `hug_requests` (`origin=manual`, `status=pending`); reaproveita o fluxo de aprovação (fila única para todas as origens). |
| `PATCH` | `/admin/teen-bases/{normalized_key}` | CRUD: ajuste manual de contador (`+1/-1` ou set), edição de campos, `active=false`. |
| `POST` | `/admin/teen-bases/import-youtube` | Importa comentários de pedidos de abraço (ver §7.3). |

---

## 6. Frontend — UI/UX

### 6.1 Página pública `/abracos` (rota lazy em `app.routes.ts`)

1. **Hero:** título "Abraços do Lamed" + contadores (bases / abraços enviados).
2. **Mapa SVG do Brasil:** 27 UFs como paths individuais, choropleth por `hugs_count` (mesma cor em 4 temas), hover/focus com tooltip (UF, bases, abraços), clique filtra o pódio. Semântica: `<svg role="img">` + tabela de dados acessível como alternativa (WCAG).
3. **Pódio (port do Moxen Podio):** top 10 bases ordenadas por `hugs_count` com reordenação animada (mola). **Sem botão de voto** (spam). `aria-live="polite"`, respeita `prefers-reduced-motion`.
4. **Formulário "Peça um abraço":** nome da base, cidade, UF (select 27 UFs), igreja?, mensagem?, honeypot oculto. Padrão de validação/rate-limit do `contato.ts` existente. Mensagem de sucesso: "Recebemos seu pedido! Ele entra na fila e será publicado após revisão."
5. **Lista de bases aprovadas** (nome, cidade, UF, abraços) — sem `author_name` (LGPD).

**Estados completos de UI (obrigatórios):**

| Estado | Comportamento |
|--------|---------------|
| Loading | Skeleton no mapa/pódio/cards; sem spinner infinito (timeout → error) |
| Empty | "Nenhuma base ainda — seja a primeira a pedir um abraço!" + CTA para o formulário |
| Error | Mensagem acionável com botão "Tentar novamente" (retry manual) |
| Partial | `summary` parcial (ex.: só totais) renderiza o que há; mapa degrada para lista |
| Success | Confirmação inline no formulário após `POST` 201 |

Acessibilidade WCAG 2.2: foco visível não obscurecido (2.4.11, `scroll-padding` em header sticky), contraste nos 4 temas via tokens semânticos existentes (APCA `Lc ≥ 75` corpo / `≥ 60` textos grandes), HTML semântico e navegação por teclado no mapa (UFs focáveis).

### 6.2 Home (`/`)

- Widget "Impacto": 2–3 **cards KPI estilo Moxen Preferido** (bases que já pediram, abraços enviados, estado com mais bases) + CTA "Ver o mapa". Dados do mesmo `GET /teen-bases/summary`.

### 6.3 `/apoie`

- Bloco de destaque com o mesmo `summary`: frase de impacto + cards KPI + link para `/abracos`.

### 6.4 Navegação e temas

- Link "Abraços" na navbar (rota lazy, carrega JS do pódio só na rota).
- Adaptar variáveis `--po-*` do Podio e tokens dos cards aos **4 temas do Lamed** (Claro, Escuro, Capycro, Alto Contraste) via tokens existentes do projeto.
- Responsivo (breakpoint ≤ 480px como no original), `:focus-visible`, HTML semântico.

---

## 7. Port dos componentes Moxen

**Licença (LICENCIA.txt do Moxen):** uso e modificação livres em projet próprios; proibido redistribuir como recurso/template. Manter comentário de atribuição Moxen nos arquivos portados.

### 7.1 Podio → `/abracos` (decisão: port, não wrapper)

- **Não** envolver o JS original em Angular (criaria DOM fora dos templates, brigando com change detection/`@for`/testes).
- Extrair o **motor de molas** (`resorte`, `avanza`, `parado`, curva `muelle` → `linear()`) para um serviço Angular (~40 linhas) + componente `PodioComponent`.
- Remover: botão de voto (`.po-votar`, `empuje`, `alVotar`, `+1`), loop de votação de exemplo, loader CSV.
- Manter: reordenação com mola, rolagem de posto (Web Animations), seta ▲/▼, barra de porcentagem, `prefers-reduced-motion` (snap direto), `aria-live`.
- **Motion seguro (herdado do original, obrigatório no port):** loops em `requestAnimationFrame` derivam movimento de `dt` real (seguro 60/120Hz, sem frame-rate fixo); animações restritas a `transform`/`opacity` (compositor GPU, zero layout thrashing); fallback completo sob `prefers-reduced-motion: reduce`.
- Dados: input do componente = `TeenBase[]` do `summary` (percentual = `hugs_count / total`).

### 7.2 Cards KPI estilo Preferido → Home/Apoie

- Portar apenas os **cards KPI com chips ▲▼** (comparação simples), sem seletor de período 7/30/90d e sem CSV — YAGNI: contagens são acumulativas.
- Input: `TeenBaseSummary`.

### 7.3 Importador YouTube (reuso de `youtube_sync.py`)

- Endpoint admin dispara leitura de comentários dos vídeos do canal (`CHANNEL_ID = "UC2PYvVmcJBLt9ymvBpnXO9A"`, `YOUTUBE_API_KEY` já em RAM — **nenhuma nova credencial**).
- Filtro: apenas `topLevelComment`, termos-chave ("abraço", "base"), dedupe por `youtube_comment_id`.
- Itens novos entram como `hug_requests` com `origin=youtube, status=pending` — **nunca** direto aprovados.
- Sem cron/workflow: importação manual do admin (controle de quota; o workflow do YouTube está desabilitado no repo).

---

## 8. Segurança e LGPD

- **POST público:** honeypot (campo oculto) + rate-limit (padrão do `contato`) + validação Pydantic (UF ∈ lista 27, `message ≤ 500`).
- **Importador YT:** só rota admin autenticada; usa chave existente; nenhum segredo novo.
- **Aprovação:** transação Firestore (evita race de duplo incremento).
- **LGPD:** `author_name` nunca aparece em respostas públicas; `contact` só no admin. Nenhum dado sensível em logs.
- **XSS:** saídas renderizadas via binding Angular (auto-escaping); mensagem do pedido exibida como texto.
- **Contrato de erros:** seguir o padrão existente `HTTPException(status_code, detail=...)` do FastAPI — consistente com o frontend atual. RFC 9457 (`application/problem+json`) está documentado em `main.py:32` como alvo para nova versão de API; adotá-lo **não** faz parte desta feature (evita dois formatos de erro em paralelo no mesmo app). Nenhum stack trace ou detalhe interno vaza na resposta.

---

## 9. Testes

### Backend (pytest, AAA; piso atual 67% → meta 80%)
- Normalização de `normalized_key` (acentos, caixa, espaços, dedupe de grafias diferentes).
- `POST /teen-bases/requests`: validação, honeypot, rate-limit.
- `approve`: upsert + incremento; idempotência (segunda chamada não duplica).
- `PATCH` contador: `+1/-1` e limites (não negativo).
- Importador: mocks do cliente YT (filtro topLevel, dedupe `comment_id`, keyword match).

### Frontend (Karma, specs co-localizadas, ≥ meta atual)
- `PodioComponent`: reordenação, `reduced-motion` (snap), entrada de dados.
- Formulário de pedido: estados inválidos, sucesso, honeypot.
- Widgets KPI: render dos valores do mock de summary.
- Rota lazy `/abracos` registrada; link na navbar.

---

## 10. Ordem de Execução (fatias verticais)

1. **Backend core:** models + router público + transação de aprovação + testes pytest.
2. **Importador YT:** endpoint admin + mocks/testes.
3. **Frontend `/abracos`:** serviço de dados + Podio portado + mapa SVG + formulário + testes.
4. **Widgets:** cards KPI na Home e no `/apoie` + link navbar.
5. **Admin `/admin/abracos`:** fila de revisão + CRUD de contadores + gatilho de importação.
6. **Documentação/qualidade:** `graphify update .`, `npm lint` + `lint:css`, `npm test`, `cd backend && uv run pytest` antes dos commits convencionais atômicos.

---

## 11. Pre-Mortem, Rollback e Contingência

### 11.1 Pre-Mortem ("quebrou às 3h da manhã")

| Cenário | Causa raiz provável | Reação do sistema |
|---------|---------------------|-------------------|
| Contador divergente da fila | Aprovação fora da transação / duplo clique | Transação única de aprovação + idempotência testada (§9); re-aprovar não incrementa 2× |
| Double-submit do formulário | Usuário clicou 2× / reenvio | Honeypot + rate-limit + desabilitar botão durante `POST` |
| Pódio/mapa vazios | Nenhuma base aprovada ainda | Empty state com CTA (§6.1) — degradação graciosa, não tela branca |
| Falha do importador YT | Quota cedida / API indisponível | Erro 4xx/5xx com retry manual; fila `pending` existente não é afetada |
| `GET /teen-bases/summary` lento / Firestore lento | Rede do cliente | Skeleton + timeout → estado Error com retry; cache 300s absorve repetição |

**Blast radius:** apenas rotas novas + coleções novas. Nenhuma rota, coleção ou tela existente é modificada — falha total da feature degrada para "página vazia/erro", sem impacto em videos, auth, admin ou contato.

### 11.2 Rollback

- **Sem migração de schema:** coleções `teen_bases`/`hug_requests` são aditivas; nenhum dado legado é transformado.
- **Rollback de código:** reverter os commits da feature (rotas lazy, widgets, router backend) — o site volta ao estado anterior imediatamente.
- **Rollback de dados:** coleções podem ficar inertes ou serem apagadas pelo console Firestore sem efeito colateral.
- **Contingência parcial:** se só o pódio/mapa quebrar, os widgets KPI e o formulário seguem funcionando (independentes no frontend); se o formulário quebrar, o admin mantém cadastro manual + importador YT.

---

## 12. Fora de Escopo (YAGNI)

- Botão de voto público / votação em tempo real no pódio.
- Seletor de período (7/30/90 dias) nos KPIs.
- Cron/workflow de importação YouTube (importação é manual, pelo admin).
- Etapa extra "pauta de gravação" no fluxo de aprovação.
- Pinos por cidade no mapa (decidido: mapa por UF).
- Novas credenciais/segredos.

---

## 13. Critérios de Aceite

- [ ] `GET /teen-bases/summary` retorna mapa (27 UFs), top 10 e totais; cache 300s.
- [ ] Formulário público cria `pending`; honeypot e rate-limit ativos.
- [ ] Aprovação no admin incrementa `hugs_count` exatamente 1× (idempotente).
- [ ] `/abracos` mostra mapa clicável, pódio animado e formulário; funciona nos 4 temas e com `prefers-reduced-motion`.
- [ ] Home e `/apoie` exibem cards KPI com link para `/abracos`.
- [ ] Importador YT cria `pending` com dedupe por `comment_id`, só via rota admin.
- [ ] Nenhum `author_name` em resposta pública.
- [ ] Suites backend/frontend verdes + lint limpo antes do commit.
