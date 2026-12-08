# Subspec 10 — Abraços do Lamed: Mapa, Ranking de Bases Teen e Fila de Pedidos (`/abracos`)

> **Rotas:** `/abracos` (pública, SSR/Cache) e `/admin/abracos` (protegida por `role=admin`)  
> **Widgets Integrados:** KPI compacto na Home (`/`) e bloco de impacto em `/apoie`.  
> **Evolução da v1 (`Lamed-old`):** Adiciona suporte a **Igreja/Distrito**, **Abraços Internacionais**, **Merge anti-duplicata**, **Importador CSV/JSON do histórico** e **Read-Model de 1 leitura (`meta/abracos_summary`)**.

---

## 1. Proposta de Valor & Fluxo Operacional (Pragmático / Manual-First)

Nos vídeos semanais do `@Lamed148`, a equipe manda abraços para as **Bases Teen** que acompanham o canal (majoritariamente via comentários no YouTube, com remanejamento manual na gravação).

- **Foco Principal (v2):** Vitrine pública em `/abracos` mostrando o **Mapa do Brasil (27 UFs)**, **Abraços Internacionais**, **Pódio (Top 3)** e **Ranking pesquisável** das bases — alimentado pela **importação da lista histórica completa** e atualizado manualmente no `/admin` com incremento rápido (`+1`).
- **Plus Opcional no Site:** Formulário público leve *"Pedir um Abraço"* que grava na fila `hug_requests` apenas para a equipe **copiar para o roteiro da gravação** (sem automação forçada nem obrigação de vínculo por vídeo).

---

## 2. Privacidade & Conformidade LGPD (Art. 14 — Público Adolescente)

Como o público-alvo inclui menores de 18 anos:
- **Exibido publicamente (`/abracos`):** Apenas dados institucionais/geográficos da base (`name`, `church_or_district`, `city`, `state_code`, `country_code`, `hugs_count`, `last_hug_at`).
- **Nunca exposto publicamente:** Nome pessoal de quem preencheu o formulário (`requester_name`), contato/WhatsApp/handle pessoal ou mensagem privada. Esses campos só aparecem na fila privada do `/admin/abracos` e sofrem purge/anonimização periódica após uso.

---

## 3. Experiência & Interface (`/abracos`)

1. **Hero Escultural + KPIs (`tabular-nums`):**
   - Total de abraços enviados, total de bases alcançadas, estados alcançados (`X / 27 UFs`) e países alcançados.
2. **Mapa Coroplético do Brasil + Bloco "Abraços pelo Mundo":**
   - **SVG nativo das 27 UFs** pintado em escala quente da marca (`#fff3e0` → `#fed7aa` → `#f8941b` → `#a12e05` → `#940312`), com tooltip acessível por mouse e foco de teclado (`tabindex="0"`, `aria-label="São Paulo: 14 bases, 32 abraços"`).
   - Clicar em uma UF filtra automaticamente o ranking abaixo para aquele estado.
   - **Card Lateral "Abraços pelo Mundo":** Lista limpa com bandeira/código do país (`PT`, `US`, `AR`, `AO`, `MZ`, etc.) e contagem — evitando carregar um mapa-múndi pesado para casos raros.
3. **Pódio (Top 3) + Ranking Pesquisável:**
   - Pódio visual em destaque (1º, 2º e 3º lugar) com cards orgânicos.
   - Lista/tabela responsiva com busca instantânea por **nome da base, igreja/distrito ou cidade** e filtro por **UF / Internacional**.
4. **Seção "Pedir um Abraço" (Plus):**
   - Formulário simples (Nome da Base, Igreja/Distrito, Cidade, Estado/País, Mensagem opcional ≤ 300 chars) protegido por **Firebase App Check + Honeypot + Rate Limit**.

---

## 4. Modelo de Dados (Firestore — Compatível com FinOps)

### 4.1. Coleção `teen_bases` (Entidade Principal)
```jsonc
{
  "normalized_key": "br|sp|campinas|base alfa", // country|state|city|name normalizados (sem acento)
  "name": "Base Alfa",
  "church_or_district": "IASD Central",         // opcional
  "city": "Campinas",
  "state_code": "SP",                           // 27 UFs se BR; opcional/região se internacional
  "country_code": "BR",                         // ISO-3166-1 alpha-2 (padrão "BR")
  "hugs_count": 12,
  "first_hug_at": "<timestamp>",
  "last_hug_at": "<timestamp>",
  "active": true
}
```

### 4.2. Read-Model Agregado `meta/abracos_summary` (1 Leitura Firestore!)
Atualizado atomicamente (Unit of Work) a cada escrita no `/admin/abracos`:
- `total_hugs`, `total_bases`, `ufs_reached`, `countries_reached`
- `uf_counts: { "SP": { bases, hugs }, ... }`
- `international_counts: [{ country_code, bases, hugs }]`
- `top_bases: [ ... ]` (ranking ordenado das bases ativas)
- Servido via `GET /teen-bases/summary` com `Cache-Control: public, s-maxage=3600, stale-while-revalidate=86400`.

### 4.3. Coleção `hug_requests` (Fila Leve de Pedidos do Site)
- `id`, `status` (`pending` | `used` | `archived`), `base_name`, `church_or_district`, `city`, `state_code`, `country_code`, `message`, `requester_name` (privado/admin-only), `created_at`, `resolved_at`.

---

## 5. Painel `/admin/abracos` (Gestão Manual Rápida)

1. **Importador em Lote (`POST /admin/teen-bases/import`):**
   - Aceita CSV ou JSON da lista histórica completa (`name, church_or_district, city, state_code, country_code, hugs_count`).
   - Idempotente por `normalized_key` + preview de conflitos/duplicatas antes de confirmar + escrita em lotes atômicos (Unit of Work) + rebuild único de `meta/abracos_summary`.
2. **Incremento Rápido (`+1 Abraço`):**
   - Busca com autocomplete por nome/cidade/igreja → 1 clique em `+1` (`POST /admin/teen-bases/{id}/increment`) atualiza `hugs_count`, `last_hug_at` e `meta/abracos_summary`.
3. **Merge Anti-Duplicata (`POST /admin/teen-bases/merge`):**
   - Permite selecionar `source_id` → `target_id` quando uma mesma base foi cadastrada com grafias diferentes: soma `hugs_count` no destino, preserva o `first_hug_at` mais antigo, desativa `source_id` e atualiza o summary em transação atômica.
4. **Fila de Pedidos do Site:**
   - Lista `pending` com botão **"Copiar para Roteiro"** (formata `"Base Alfa — IASD Central (Campinas/SP)"`) e ações `Marcar como Usado` (opcionalmente já somando `+1` na base) ou `Arquivar`.

---

## 6. Critérios de Aceite & Testes

- **Unit (Pytest):** Normalização `normalized_key` (BR e Internacional), validação de UFs quando `country_code == "BR"`, idempotência do importador CSV/JSON e transação de `merge`.
- **Integration:** `GET /teen-bases/summary` sem vazar `requester_name`; `POST /teen-bases/requests` bloqueando honeypot e rate limit.
- **E2E (Playwright + axe-core):** Navegação por teclado no Mapa SVG das 27 UFs, filtro por estado/busca e envio do formulário nos 3 temas (Claro, Escuro, AAA).
