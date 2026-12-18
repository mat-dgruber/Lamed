# Backend de Abraços — fluxo de aprovação, persistência do admin e endurecimento

Data: 2026-12-10
Status: auditada pelo `/plan-criticize` (risk score 35/100; os apontamentos restantes são de UI e animação e não se aplicam, ver seção 11.1); aprovada pelo usuário em 2026-12-10
Artefato: `docs/ai/specs/` (padrão do harness)
Origem: revisão `/architecture-review` + `/review` do módulo `backend/app/modules/teen_bases/` e do trecho de teen-bases em `backend/app/modules/admin/`
Relacionada: `docs/ai/specs/2026-12-10-abracos-redesign-design.md` (frontend; depende apenas da seção 4.3 desta spec)
Estilo arquitetural: **enxuto** (ADR 0001, `backend_style: enxuto`)

## 1. Objetivo

Tornar o fluxo administrativo de Abraços real em produção e consistente:

- Hoje o admin escreve só em memória (`admin/router.py:135,150-152`), então nada chega ao Firestore que o site público lê.
- Aprovar um pedido (`admin/use_cases.py:951-993`) só troca o status; não atualiza a base nem o contador.
- Incremento e merge não são atômicos; o cache público não é invalidado pelo admin; o texto livre do pedido pode carregar dados pessoais.

## 2. Escopo

Dentro:

1. Store Firestore para os dados de teen-bases usados pelo admin, atrás do mesmo DI do módulo público.
2. Fluxo de aprovação transacional: pedido `pending` → `used` atualiza a base e os KPIs na mesma transação.
3. Atomicidade em incremento (`Increment`) e merge (transação).
4. Cache público e admin coerentes após escrita do admin.
5. Bloqueio de e-mail e telefone no texto do pedido (LGPD Art. 14).
6. `total` do ranking correto (frontend depende disso).
7. Listagem de pedidos paginada no admin.
8. Testes das rotas e do fluxo admin; ADR da decisão.

Fora do escopo:

- O store do admin para artigos, bundles e vídeos. O `AdminContentStore` inteiro hoje devolve `InMemory`; isso é um problema maior e fica para outra spec (ponto em aberto 1).
- Rate limit distribuído (ponto em aberto 3).
- Autenticação e RBAC do admin (ADR 0004, sem mudanças).
- Mudanças no frontend além da seção 4.3.

## 3. Decisões (confirmadas em 2026-12-10)

| Tema | Proposta | Alternativa descartada |
|---|---|---|
| Aprovação | `used` incrementa a base automaticamente, na mesma transação | Admin continuar incrementando à mão: o contador diverge da fila |
| Persistência do admin | Novo Protocol enxuto `TeenBasesAdminStore` só com os métodos de teen-bases, com impl. Firestore e in-memory | Implementar o `AdminContentStore` inteiro: escopo maior que o problema |
| Atomicidade | `Increment` + transação do Firestore | Lock em memória: não vale entre instâncias |
| In-memory (dev/testes) | Uma única instância serve rota pública e admin | Duas instâncias, como hoje: a fila nunca chega ao admin |
| PII | Validação no schema, regex curta, erro 422 | Detecção por ML: excessivo |
| Erros HTTP | Mantém RFC 9457 existente (`problem_response`) | n/a |

## 4. Design

### 4.1 Store do admin para teen-bases

- Novo Protocol `TeenBasesAdminStore` em `teen_bases/repository.py`, com: `get_teen_base`, `save_teen_base`, `upsert_teen_bases_chunk`, `list_teen_bases`, `get_hug_request`, `list_hug_requests(status, limit)`, `save_hug_request`, `approve_hug_request`, `increment_base`, `merge_bases`, `recalculate_abracos_kpis`.
- Implementações: `FirestoreTeenBasesAdminStore` (coleções `teen_bases`, `hug_requests`, doc `meta/abracos_kpis`) e `InMemoryTeenBasesAdminStore`.
- O `AdminTeenBasesUseCase` passa a depender desse Protocol, não do `AdminContentStore`. Escolha por `should_use_firestore()`, como no módulo público.
- Em dev, o repositório público de pedidos e o store do admin compartilham o mesmo estado em memória, para a fila chegar ao admin.
- Chamadas Firestore novas rodam em `asyncio.to_thread` com timeout explícito de 10 s.

### 4.2 Fluxo de aprovação

Máquina de estados do pedido:

- `pending` → `used` (aprovar) e `pending` → `archived` (descartar).
- `archived` → `pending` (reabrir).
- `used` → qualquer outro: **proibido** (409), porque o contador já subiu.

Aprovar (`PATCH /admin/teen-bases/requests/{id}` com `status=used`), numa única transação Firestore:

1. Lê o pedido dentro da transação. Se já estiver `used`, devolve o registro atual sem incrementar (idempotente com dois admins).
2. Localiza a base por `normalized_key` (`normalize_key(país, UF, cidade, nome)`, já existente). Existe: `Increment(1)` e `last_hug_at`. Não existe: cria a base com `hugs_count=1`.
3. Grava no pedido `status`, `resolved_at`, `expire_at` (30 dias) e o novo campo opcional `base_id`.
4. Depois do commit: recalcula `meta/abracos_kpis`, invalida os caches e grava o audit log.

Campo novo `base_id: str | None = None` em `HugRequestRecord`. É aditivo e o schema ignora campos extras, então o código antigo continua lendo (Expand and Contract, ADR 0003).

### 4.3 Contrato público

- `GET /teen-bases/ranking`: `total` passa a ser o número de resultados que casam com os filtros, **antes** do `limit`. O contrato continua `{items, total}` e `total >= len(items)`. O frontend usa `items.length` para o que foi exibido e `total` para a contagem anunciada.
- `q` ganha `max_length=100`.
- `POST /teen-bases/requests`: sem mudança de rota; novo erro 422 de PII (seção 4.5).
- Erros existentes preservados: 401 App Check, 429 com `Retry-After`, 422.

### 4.4 Atomicidade e cache

- `increment`: `firestore.Increment(delta)` e `last_hug_at`, sem ler antes.
- `merge`: transação que soma `hugs_count` no destino, desativa a origem e preserva a primeira data de abraço.
- Cache: as rotas admin de teen-bases usam o mesmo `SingleFlightCache` do módulo público (`get_teen_bases_cache`) e invalidam as chaves `teen_bases:kpis` e `teen_bases:ranking` após cada escrita.
- Cabeçalho público: `Cache-Control: public, max-age=60, s-maxage=60, stale-while-revalidate=300` (hoje `s-maxage=300`, `stale-while-revalidate=3600`). Valores aprovados (ponto em aberto 4).

### 4.5 PII no pedido

- Em `HugRequestCreate`, validador sobre `message`, `base_name` e `church_or_district`: rejeita e-mail (`\S+@\S+\.\S+`) e sequências de 8 ou mais dígitos após remover espaço, hífen e parênteses.
- Erro: 422 padrão do schema, com mensagem "Não inclua telefone ou e-mail." O frontend mostra no campo.
- Fica explícito no código que é uma defesa barata, não uma garantia (nomes por extenso do tipo "zero oito um" passam).

### 4.6 Listagem de pedidos

- `list_hug_requests(status, limit)`: filtro e `order_by("created_at", desc)` no Firestore, `limit` padrão 100, máximo 500.
- Cursor de paginação fica para quando passar de 500 pedidos.

### 4.7 Duplicação e organização

- `_compute_kpis` (`teen_bases/repository.py:15`) e `compute_abracos_kpis` (`admin/repositories.py:359`) viram uma função única, reutilizada pelas duas.
- Mover o `AdminTeenBasesUseCase` para `teen_bases/admin_use_cases.py` entra só se o diff ficar menor com isso; senão fica onde está.

## 5. Arquivos afetados

| Arquivo | Mudança |
|---|---|
| `teen_bases/repository.py` | Protocol e impls do store admin; KPIs compartilhados |
| `teen_bases/schemas.py` | `base_id` em `HugRequestRecord`; validador de PII |
| `teen_bases/router.py` | `total` do ranking, `max_length` de `q`, `Cache-Control` |
| `teen_bases/use_cases.py` | Ranking devolve total antes do corte |
| `admin/use_cases.py` | `AdminTeenBasesUseCase` usa o novo Protocol; aprovação transacional; estados |
| `admin/router.py` | DI do store de teen-bases e cache compartilhado |
| `admin/repositories.py` | Remove a função de KPIs duplicada |
| `tests/unit/` | Novos testes (seção 8) |
| `docs/adrs/0005-aprovacao-transacional-de-abracos.md` | Novo ADR |
| `docs/domains/` | Regras de negócio de Abraços, se o domínio já existir |

## 6. Restrições

- Sem dependências novas (`google-cloud-firestore` já está no projeto).
- Sem mudança de rota nem de contrato incompatível; mudanças de schema só aditivas.
- Escritas de admin continuam atrás de `require_editor`/`require_admin` e CSRF (ADR 0004).
- O texto do pedido continua sem dado pessoal; nenhum campo pessoal novo é coletado.
- Firestore: transações limitadas a 500 escritas; aqui no máximo 3 por operação.

## 7. Resiliência, casos de borda e contrato de erro

- **Timeouts:** 10 s explícitos nas chamadas Firestore novas. Sem retry manual: a transação do Firestore já refaz em conflito.
- **Idempotência:** aprovar duas vezes devolve o mesmo resultado, sem incrementar de novo. `POST /teen-bases/requests` continua sem chave de idempotência (ponto em aberto 5).
- **Concorrência:** dois admins aprovando o mesmo pedido; dois incrementos simultâneos na mesma base; duas aprovações de pedidos da mesma base nova (sem duplicar a base, pela consulta por `normalized_key` dentro da transação).
- **Fronteiras de dados:** pedido sem UF em BR (já 422); UF fora da lista; nome com acento e caixa diferentes (resolvido por `normalize_key`); `message` com 300 caracteres; lista com 0 pedidos.
- **Falha parcial:** se a transação falhar, nada muda. Se o recálculo de KPIs ou a invalidação de cache falhar depois do commit, o dado está certo e o cache expira sozinho em até 60 s; o erro é logado, e a resposta de aprovação não vira 500.
- **Erros HTTP:** RFC 9457 via `problem_response`. Tipos novos: `invalid-status-transition` (409) e `hug-request-not-found` (404, já existe).
- **Degradação:** se o Firestore estiver indisponível, rotas públicas de leitura seguem servindo cache; rotas admin devolvem 503 com `Retry-After`.

## 8. Testes e verificação

- **Aprovação:** cria a base quando não existe; incrementa quando existe; segunda aprovação não incrementa; `used` → outro estado devolve 409; pedido inexistente devolve 404.
- **Atomicidade:** merge grava destino e origem juntos ou nenhum; dois incrementos concorrentes somam ambos (fake de Firestore com transação).
- **Cache:** após escrita do admin, `GET /teen-bases/kpis` reflete o novo valor sem esperar o TTL.
- **PII:** e-mail, telefone com e sem máscara e texto normal ("Base Alfa 148").
- **Ranking:** `total` com e sem `limit`; `q` acima de 100 caracteres devolve 422.
- **Rotas admin:** increment, import, merge, PATCH e GET de pedidos com papel correto e sem permissão (403).
- **Suíte:** `uv run pytest tests/unit -q` sem regressão (baseline: 18 testes de teen-bases passando) e `make lint`.
- **Smoke com Firestore:** roteiro manual no emulador (aprovar, conferir `teen_bases` e `meta/abracos_kpis`).

## 9. Rollback

- Sem migração de dados: o campo `base_id` é opcional e ignorado pelo código antigo.
- Reverter os commits restaura o comportamento anterior, em que o admin grava em memória.
- O que não volta sozinho: contadores já incrementados por aprovações feitas com o código novo. Mitigação: o audit log guarda o `delta` e o `request_id` de cada aprovação; correção manual no console do Firestore, por script a partir do audit log.
- Entrega em fatias, cada uma reversível: (1) store Firestore + atomicidade; (2) aprovação transacional; (3) cache e `total`; (4) PII e paginação.

## 10. Segurança e conformidade

- LGPD Art. 14: nenhum dado pessoal novo; bloqueio de e-mail e telefone no texto livre; audit log sem PII (blocklist existente em `admin/repositories.py:28`).
- Autorização: rotas admin mantêm `require_editor`/`require_admin` e CSRF; sem exposição de PII na listagem.
- Rate limit e App Check do POST público ficam como estão (seção 11).

## 11. Pontos em aberto

1. **Store do admin para o resto do conteúdo:** `get_admin_store()` devolve `InMemory` também para artigos, bundles e vídeos. Precisa de spec própria; esta cobre só teen-bases. **Decidido (2026-12-10):** fora do escopo; o usuário trata em separado.
2. **Aprovar incrementa automaticamente?** **Decidido (2026-12-10):** sim, aprovar incrementa automaticamente.
3. **Rate limit distribuído:** o limite de 5 por minuto por IP vale por instância. Com N instâncias no Cloud Run, a cota efetiva é N×5. **Decidido (2026-12-10):** mantido por instância, fora do escopo; revisar se houver abuso (opções: limite no Firestore/Redis ou `max-instances` baixo).
4. **Cache público:** reduzir `s-maxage` de 300 para 60 e `stale-while-revalidate` de 3600 para 300 muda custo e latência no CDN. **Decidido (2026-12-10):** valores aprovados.
5. **Idempotência do POST público:** envios repetidos do mesmo pedido são aceitos (limitados só pelo rate limit). Avaliar deduplicação por hash dos campos numa janela curta.
6. **Desfazer uma aprovação:** `used` é terminal nesta spec. Se for preciso desfazer pela UI, exige um fluxo de reversão com decremento.
7. **IDs de documentos em `teen_bases`:** confirmar como os IDs existentes foram gerados, para a criação de bases na aprovação seguir o mesmo padrão.

## 11.1 Domínios não aplicáveis

- **Design UI/UX, WCAG 2.2, APCA e tokens:** não se aplica. Esta spec não altera tela nem estilo. Os estados de interface (loading, vazio, erro, sucesso), contraste e foco estão na spec do frontend (`2026-12-10-abracos-redesign-design.md`, seções 4, 5, 6 e 13).
- **Animação e motion (`deltaTime`, `prefers-reduced-motion`, `prefers-reduced-transparency`):** não se aplica. Nenhuma animação nem loop imperativo no backend; a regra de movimento está na spec do frontend, seção 13.

## 12. ADR

Cria `docs/adrs/0005-aprovacao-transacional-de-abracos.md` (formato MADR): contexto (admin em memória e aprovação sem efeito), decisão (store Firestore enxuto e aprovação transacional), alternativas (implementar o `AdminContentStore` inteiro; manter incremento manual), consequências (aprovação irreversível pela UI; `base_id` no pedido).

## 13. Critérios de aceite

- Uma aprovação feita no admin aparece em `teen_bases`, em `meta/abracos_kpis` e no ranking público em até 60 s.
- Aprovar duas vezes o mesmo pedido não altera o contador.
- Dois incrementos simultâneos na mesma base somam os dois.
- Texto com e-mail ou telefone é rejeitado com 422 e mensagem clara.
- `GET /teen-bases/ranking` devolve `total` igual ao número de bases que casam, mesmo com `limit` menor.
- Rotas admin de teen-bases têm testes; suíte sem regressão; lint limpo.
- ADR 0005 criado.
