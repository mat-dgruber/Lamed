# Catálogo de Conteúdos e Taxonomia — Projeto Lamed

> Dados agregados diretamente dos endpoints públicos da API (`articles`, `bundles`, `videos`), do `sitemap.xml`, do `rss.xml` e do `llms-full.txt` em 08/12/2026.

---

## 1. Quatro Eixos Temáticos (Taxonomia Oficial)

1. **Hermenêutica e Exegese Bíblica:** Análise histórico-gramatical, estudo de termos no Hebraico, Aramaico e Grego Koiné, contexto histórico, geográfico e arqueológico.
2. **Lição da Escola Sabatina (Guia de Estudos):** Resumos semanais e material de apoio para professores e alunos da Lição dos Adolescentes (*Roteiro Teen*) e Jovens.
3. **Teologia Sistemática e Doutrinas Bíblicas:** Teontologia, Cristologia, Pneumatologia, Soteriologia, Escatologia, Eclesiologia e apologética bíblica.
4. **Vida Cristã e Cosmovisão:** Ética cristã, saúde mental, relacionamentos, pressão dos pares e vivência comunitária para o jovem contemporâneo.

---

## 2. Inventário Quantitativo Atual

| Tipo de Conteúdo | Quantidade Observada | Observações |
| :--- | :--- | :--- |
| **Artigos Teológicos (`/articles/`)** | **28 artigos** | 15 escritos por **Maria Izabela** e 13 por **Lamed**. |
| **Bundles de Estudo (`/bundles/`)** | **44 bundles** | Ligados às lições semanais; somam **259 recursos anexos** no Google Drive. |
| **Vídeos Ativos na API (`/videos/`)** | **68 vídeos** | 64 vídeos longos + 4 Shorts catalogados na galeria do site. |
| **Vídeos Totais no YouTube (`@Lamed148`)** | **386 vídeos** | Distribuídos em **27 playlists trimestrais** (2º Tri 2020 a 4º Tri 2026). |

---

## 3. Anatomia dos Bundles Semanais (`/bundle/:id`)

Cada bundle semanal centraliza múltiplos formatos para atender diferentes perfis de aprendizado e facilitar o trabalho do professor da Escola Sabatina. Nos 44 bundles analisados, foram contabilizados **259 recursos**:

| Tipo de Recurso | Quantidade Total | Formato / Entrega |
| :--- | :--- | :--- |
| `infografico` | 91 | Imagens/infográficos principais e secundários via Google Drive |
| `video` | 49 | Vídeos principais e complementares (YouTube / Google Drive) |
| `slides` | 45 | Apresentações PowerPoint / Slides para aula |
| `audio` | 43 | Podcasts / Áudios de estudo |
| `pdf` | 27 | PDFs gerais da lição e esboços |
| `mapa_mental` | 3 | Mapas mentais de estudo |
| `guia` | 1 | Guia estruturado |

O usuário pode baixar itens individualmente ou baixar todo o pacote compactado em `.zip` (via **JSZip** no navegador ou via `/bundles/{id}/download-zip`).

---

## 4. Amostra de Artigos Recentes (`rss.xml` / API)

- *A Pressão e o Posicionamento dos Cristãos em Meio aos Conflitos* (Maria Izabela, 11/08/2026) — Tags: `pressão social`, `fidelidade`, `Lutero`, `Calvino`, `Olivetan`, `reforma protestante`, `Daniel`.
- *Inversão de Valores do século* (28/07/2026)
- *Ousadia para viver o Evangelho* (21/07/2026)
- *Transformados para transformar* (11/02/2026)
- *Estêvão: Fé, Coragem e o Legado do Primeiro Mártir* (05/02/2026)
- *Do Fracasso à Vitória: O Dia que Mudou a História dos Discípulos (e a Sua)* (08/01/2026)
- *Da Espera à Ação: Quando o "Olhar para Cima" vira "Olhar para Fora"* (01/01/2026)
- *A Escolha do Getsêmani: Onde o Amor Venceu o Medo* (04/11/2025)
- *Máscaras Ocultas – A maldição da figueira e a relação com a nossa vida espiritual* (03/10/2025)
- *Fé para Amar o Próximo - Cristo Derruba Muros que Nunca Pediu que Fossem Levantados* (30/07/2025)

---

## 5. Modelo de Dados (API REST / Firestore)

- **Article:** `id`, `title`, `subtitle`, `summary`, `cover_image`, `content` (Rich Text), `highlights`, `tags[]`, `author`, `is_active`, `published_at`, `created_at`, `updated_at`.
- **Bundle:** `id`, `title`, `description`, `week_number`, `author`, `video_id`, `thumbnail_url`, `article_content`, `article_url`, `resources[]` (`title`, `type`, `url`), `related_video_urls[]`, `is_active`, `published_at`, `created_at`, `updated_at`.
- **Video:** `id` (YouTube ID), `title`, `is_short`, `is_active`, `published_at`, `created_at`.
