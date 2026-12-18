# Subspec 06 — Guia de Estudos & Leitor Bíblico (`/guia-de-estudos`)

> **Rotas:** `/guia-de-estudos` (`RenderMode.Server` + cache CDN); `/bases-adolescentes` responde **redirect `301` → `/abracos`** (onde vive o módulo `teen_bases`, especificado exclusivamente na [Subspec 10](10-abracos-e-ranking-teen.md)).  
> **Direção Visual:** **Variante A** (catálogo de trilhas) + painel de leitura bíblica limpo em `65ch`.

---

## 1. Propósito do Módulo

1. **Leitor Bíblico Integrado (`/bible/chapter` e `/bible/verse`):** Permite consultar capítulos e versículos bíblicos diretamente na plataforma e alimenta a **Gaveta Bíblica (`<lmd-bible-drawer>`)** nos Artigos e Bundles.
2. **Trilhas de Estudo:** Agrupa automaticamente os `articles` por **Série (`series_id`)**, **Pilar Editorial (`pillar`)** e **Livro Bíblico (`books[]`)**, conectando os `bundles` correspondentes via `lesson_key` sem duplicar coleções nem criar silos.

---

## 2. Interface & Fluxos

- **Leitor / Consulta Bíblica:**
  - Seletores acessíveis de Livro, Capítulo e Versículo (busca rápida e teclado).
  - Texto bíblico em **Caecilia Regular (`1.05rem`, `line-height: 1.75`)** com números de versículo em `tabular-nums` e botão copiar referência formatada.
- **Trilhas de Estudo:**
  - Cards com entalhe agrupados por série/livro bíblico (derivados do índice leve de `articles` em cache Single-Flight, enriquecidos com link para o `bundle` via `lesson_key`), com progresso visual da trilha e links diretos para leitura/vídeo.
- **4 Estados:** Skeleton específico para o leitor bíblico e trilhas; estado *Empty* amigável; estado *Error* RFC 9457; *Success*.

---

## 3. Backend (DDD Pragmático) — Dataset Bíblico Estático (Zero Dependência HTTP Externa)

- **Fonte Bíblica (Domínio Público / Zero Copyright Risk):** Dataset JSON estático em português de domínio público (ex.: **Almeida Corrigida Fiel / Bíblia Livre — BLIVRE**) embarcado no pacote backend (ou carregado uma única vez do Cloud Storage em cache de leitura imutável).
  - **Vantagens:** Latência `< 5ms`, custo **\$0**, zero falha de API terceira, zero risco de copyright (evitando NVI/NTLH/ARA proprietárias).
- **Use Cases:**
  - `GetBibleChapter(book, chapter, version="blivre")`
  - `GetBibleVerse(book, chapter, verse, version="blivre")`
  - `ListStudyTrails()` (agrega `articles` por `series_id` e `books[]` sobre o cache Single-Flight — zero nova coleção Firestore necessária na v2).
- **Endpoints:**
  - `GET /bible/chapter?book=&chapter=&version=`
  - `GET /bible/verse?book=&chapter=&verse=&version=`
  - `GET /study-trails/`

---

## 4. Testes

- **Unit (Pytest):** Validação de referências bíblicas (livro/capítulo/versículo inexistente → `422` RFC 9457), busca por abreviação PT-BR (`Gn`, `Mc`, `Ap`) e agregação de `ListStudyTrails`.
- **E2E (Playwright):** Consulta de capítulo, cópia de versículo, abertura de trilha e verificação do redirect `301` de `/bases-adolescentes` → `/abracos`.
