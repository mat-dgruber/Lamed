# Relatório de Auditoria Red Team — Lamed v2 (`@goldfish-critic`)

- **Data:** 2026-12-08
- **Agente:** `@goldfish-critic` (Fresh Context / Read-Only / Model: Pro)
- **Escopo:** `docs/adrs/0001-adopt-ddd-pragmatico.md`, `docs/ai/specs/lamed-v2/00-spec-master.md` a `12-seo-aeo-geo.md`, `docs/ai/plans/2026-12-08-lamed-v2-maestro-execution-plan.md`
- **Veredito:** 🔴 **REPROVADO — Bloqueado para Onda 0 até aplicar as correções abaixo**

---

## 🔴 7 Achados Críticos

1. **[CRÍTICO-01] Colisão destrutiva na coleção `teen_bases` + falta de API para Trilhas de Estudo:**
   - `06` e `10` definem dois schemas incompatíveis para `teen_bases` (`is_active` vs `active`, `resources[]`/`leader_contact` vs `hugs_count`/`normalized_key`), e não há módulo backend para Trilhas de Estudo.
   - **Correção:** Reservar `teen_bases` exclusivamente para Abraços (`10`) padronizando `is_active`; remover schema duplicado de `06` e definir fonte das Trilhas (`series_id` + `books[]` ou `study_trails`).
2. **[CRÍTICO-02] Contradição de ZIP em tempo real + Risco de OOM Kill (`512Mi`) e Injection em `import-drive-folder`:**
   - `00` e `04` ainda citam `JSZip` e `StreamBundleZip`, contradizendo `09` e o Plano. Além disso, baixar `.mp4`/`.mov` + áudio + slides em `/tmp` (`tmpfs` em RAM) estoura `512Mi` no Cloud Run; `folder_id` e `lesson_key` precisam de validação regex estrita.
   - **Correção:** Remover `JSZip`/`StreamBundleZip`/`/bundles/{id}/download-zip`; proibir `.mp4`/`.mov` dentro do ZIP; limite `<= 80MB` (`HTTP 413`), Cloud Run `1Gi` / `concurrency=40`, `timeout=60s` no import, validação regex estrita e `drive.readonly`.
3. **[CRÍTICO-03] Prerender estático congelando `/` e `/siga-nos` + SEO endpoints (`sitemap.xml`, `rss.xml`, `llms.txt`, `robots.txt`) em host errado:**
   - Prerender em `/` e `/siga-nos` congela o Bundle da Semana no HTML inicial; e os endpoints de SEO só existem no Cloud Run da API, retornando `404` no domínio `lamed148.com.br`.
   - **Correção:** Mudar `/` e `/siga-nos` para `RenderMode.Server` com cache CDN (`s-maxage=300`) + proxy no servidor SSR (`server.ts`/`apphosting.yaml`) expondo `/sitemap.xml`, `/rss.xml`, `/llms.txt`, `/llms-full.txt` e `/robots.txt` no domínio principal.
4. **[CRÍTICO-04] Risco de estouro de 1 MiB em `meta/abracos_summary` e limite de 500 ops/batch no Firestore:**
   - Embutir `top_bases` inteiro no summary servido para Home/`/apoie`/`/sobre` desperdiça banda e quebra ao passar de ~3.300 bases; imports em lote de 386 vídeos ou CSV histórico podem exceder 500 ops/batch.
   - **Correção:** Separar `meta/abracos_kpis` (~2KB) do ranking; chunkar batches em `<= 400 ops` com recálculo determinístico dos summaries ao final.
5. **[CRÍTICO-05] Contradição RBAC (`admin` vs `editor`), `Bearer` vs `HttpOnly` e ausência de `firestore.rules` / `storage.rules`:**
   - `00`/`09`/`10` exigem só `admin` enquanto `08`/Plano usam `admin` + `editor`; faltam tarefas de criação, teste e deploy de `firestore.rules` e `storage.rules`.
   - **Correção:** Congelar matriz única RBAC em `00`, formalizar na `ADR 0004` o modelo de sessão (Session Cookie `HttpOnly` ou exceção documentada) e incluir `firestore.rules` + `storage.rules` na Onda 0/4.
6. **[CRÍTICO-06] LGPD Art. 14 (Menores) em `teen_bases`/`hug_requests` e Stored XSS em Rich Text:**
   - `leader_contact` (`06`) e `requester_name` (`10`) sem job/TTL de purge violam minimização de dados; Rich Text precisa de sanitização dupla explícita.
   - **Correção:** Remover `leader_contact` e `requester_name`; configurar **Firestore TTL Policy** (`expire_at`) em `hug_requests`; sanitização `nh3` no backend + zero `bypassSecurityTrustHtml` (`DOMPurify`) no Angular.
7. **[CRÍTICO-07] Dependências ocultas e quebras no DAG do Plano Maestro:**
   - `app.routes.ts`/`main.py` sem dono de Fan-In, Onda 2 dependendo de `<lmd-kpi-abracos>` da Onda 3, `openapi-diff` rodando na Onda 0 antes de `openapi.json` existir, `/db-documentar` fora de ordem e backfill de `.zip`s legados ausente na Onda 5B.
   - **Correção:** Atribuir Fan-In de `app.routes.ts`/`main.py` ao Conductor, mover `meta/stats` + `abracos_kpis` read-only para Onda 1, atualizar `openapi.json` e `/db-documentar` por onda e incluir backfill dos `.zip`s legados + staging preview antes do cutover DNS.

---

## 🟠 6 Achados Altos

1. **[ALTO-01] FinOps & Cache CDN:** Remover promessa de purge instantâneo na CDN (`Cache-Control: public, max-age=60, s-maxage=300, stale-while-revalidate=3600`), normalizar `?utm_*`/`?fbclid`/`?igshid` na chave de cache e documentar custos reais de App Hosting + Storage em `southamerica-east1` vs `us-central1`.
2. **[ALTO-02] App Check no `/contato` e Rate Limit:** Remover App Check do `/contato` (Formspree não valida; usar reCAPTCHA/Turnstile nativo do Formspree); habilitar App Check Replay Protection em `POST /teen-bases/requests` e ler IP confiável à direita em `X-Forwarded-For`.
3. **[ALTO-03] Índices Firestore & Busca `?q=`:** Versionar `firestore.indexes.json` completo (13+ índices), adicionar backfill de `resource_types[]`, evitar combinar cursor com `?q=` no Firestore (usar índice leve em cache Single-Flight para acervo `< 500` docs) e calcular `meta/stats` por transição real de `is_active`.
4. **[ALTO-04] Dataset Bíblico & Imagens do Drive:** Definir dataset JSON estático de versão bíblica de domínio público (zero dependência HTTP externa) e espelhar infográficos em WebP no Storage em vez de hotlink frágil `lh3.googleusercontent.com`.
5. **[ALTO-05] Contradições de Segurança (`PIX`, `DENY`, `/scalar`, CSP):** Remover `PIX` residual de `00:§4`, usar `X-Frame-Options: DENY` + `frame-ancestors 'none'`, restringir `/scalar` em produção e especificar allowlist completa da CSP.
6. **[ALTO-06] SSR Angular:** Mini-script inline no `<head>` anti-FOUC de tema, aguardar resolução da rota antes de flushar headers (`404` só em `404`, `503` + `no-store` em falha do backend) e `og:image >= 1200px` (`maxresdefault.jpg` / capa WebP `1200×630`).

---

## 🟡 3 Achados Médios

1. **[MÉDIO-01]** Registrar prevalências do Lamed (Caecilia, RFC 9457, ícones) na `ADR 0001`/`AGENTS.md` e corrigir `GRAPH-08/09` no harness.
2. **[MÉDIO-02]** Unificar `docs/design.md`, `docs/brand-guideline.md` e `docs/architecture/system-design.md` com `01-design-system-e-shell.md` (contraste real `#2c1e10` em `#f8941b` = `7.11:1`).
3. **[MÉDIO-03]** Remover módulo `contact` fantasma do FastAPI, redirecionar `/bases-adolescentes` → `/abracos`, desativar JSON-LD no `<lmd-breadcrumbs>` em `/admin/*` e definir conversão WebP client-side (Canvas) antes do upload.
