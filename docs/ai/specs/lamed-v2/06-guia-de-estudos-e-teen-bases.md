# Subspec 06 — Guia de Estudos & Módulo `teen-bases` (`/guia-de-estudos`)

> **Rotas:** `/guia-de-estudos` e `/bases-adolescentes` (ou sub-rota `/guia-de-estudos/bases`)  
> **Direção Visual:** **Variante A** (catálogo interativo) + painel de leitura bíblica limpo em `65ch`.

---

## 1. Propósito do Módulo

Unir duas frentes complementares de estudo ativo previstas na [ADR 0001](../../../adrs/0001-adopt-ddd-pragmatico.md):
1. **Guia de Estudos & Leitor Bíblico Integrado:** Permite consultar capítulos e versículos bíblicos diretamente na plataforma (via `/bible/chapter` e `/bible/verse`) lado a lado com trilhas e lições semanais.
2. **Módulo `teen-bases` (Abraços & Ranking das Bases Adolescentes):** Detalhado na subspec dedicada [10-abracos-e-ranking-teen.md](10-abracos-e-ranking-teen.md) (Mapa 27 UFs + Internacionais, Pódio/Ranking, Importador histórico, `+1` rápido e Merge anti-duplicata).

---

## 2. Interface & Fluxos

- **Leitor / Consulta Bíblica:**
  - Seletores acessíveis de Livro, Capítulo e Versículo (com busca rápida e suporte a teclado).
  - Texto bíblico renderizado em **Caecilia Regular (`1.05rem`, `line-height: 1.75`)** com números de versículo em `tabular-nums` e botão copiar referência formatada.
- **Trilhas & `teen-bases`:**
  - Cards com entalhe listando trilhas temáticas e bases adolescentes ativas (`is_active=true`), com filtros por categoria/região/trimestre e link direto para o bundle ou vídeo correspondente.
- **4 Estados:** Skeleton específico para o leitor bíblico e lista de bases; estado *Empty* amigável caso uma busca não retorne versículos ou bases; estado *Error* com fallback claro caso a API externa da Bíblia esteja indisponível.

---

## 3. Backend (DDD Pragmático) & Schema Firestore

- **Coleção Firestore (`teen_bases` — nova, aditiva via Expand & Contract):**
  - `id`, `name`, `slug`, `description`, `region` (opcional), `category`, `resources[]`, `leader_contact` (opcional, sem exposição indevida de PII), `is_active`, `created_at`, `updated_at`.
- **Use Cases:**
  - `GetBibleChapter`, `GetBibleVerse` (com cache in-memory/TTL curto no backend para reduzir latência e chamadas externas).
  - `ListTeenBases`, `GetTeenBaseById`, `UpsertTeenBase` (admin).
- **Endpoints:**
  - `GET /bible/chapter?book=&chapter=&version=`
  - `GET /bible/verse?book=&chapter=&verse=&version=`
  - `GET /teen-bases/?limit=20&category=` e `GET /teen-bases/{id}`

---

## 4. Resiliência & Testes

- Timeout de `5s` + Circuit Breaker na integração bíblica externa; cache de capítulos já consultados.
- **Testes:** Unit de validação de referências bíblicas (livro/capítulo inválido → `422` RFC 9457) e CRUD de `teen-bases`; E2E de consulta de capítulo e filtro de bases.
