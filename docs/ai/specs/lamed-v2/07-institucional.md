# Subspec 07 — Páginas Institucionais (`/sobre`, `/apoie`, `/contato`, `/siga-nos`, Legais)

> **Rotas:** `/sobre` e `/siga-nos` (`RenderMode.Server` + `Cache-Control: public, max-age=60, s-maxage=300, stale-while-revalidate=3600`); `/apoie`, `/contato`, `/termos-de-uso`, `/politica-de-privacidade` (`RenderMode.Prerender` estático).  
> **Direção Visual:** **Variante B** no `/sobre` (Editorial Narrativo + Faixa de Manifesto + Split) e cards orgânicos nas demais.

---

## 1. Sobre (`/sobre`) — Variante B (Experiência Editorial em 5 Blocos)

1. **Bloco 1 — Hero Editorial Claro em Moldura `#2c1e10`:**
   - Headline em **Caecilia 800** apresentando a essência do projeto + texto de abertura enxuto (`<= 60ch`).
   - **Recorte Côncavo Inferior Direito:** Mini-card com números vivos (`tabular-nums`) alimentados por `meta/stats` e `meta/abracos_kpis` (~2 KB, sem array `top_bases`).
2. **Bloco 2 — Faixa Escura de Manifesto (`#2c1e10`) — A Letra Lamed (`ל`):**
   - Destaque tipográfico/SVG da 12ª letra do alfabeto hebraico (`ל`), evidenciando visualmente que ela se eleva acima da linha de base.
   - 3 micro-cards horizontais (*Aprender — lamad*, *Ensinar — limmed*, *Elevar o Coração*) sintetizando a missão sem paredes de texto.
3. **Bloco 3 — Linha do Tempo Visual ("De um vídeo improvisado em 2020 ao Brasil inteiro"):**
   - Narrativa real estruturada em **4 marcos visuais** (com fotos reais de bastidores de 2020 disponíveis em `Lamed-old/frontend/public/assets/Imagens/`, otimizadas em WebP/AVIF com `loading="lazy"`):
     - **A Semente:** Infância com os livros da CPB em família e inspiração no estilo visual do *Bible Project*.
     - **Março de 2020:** A pausa de duas semanas na quarentena e a gravação do primeiro vídeo amador para ajudar a própria classe de Adolescentes.
     - **A Virada:** O crescimento orgânico para classes em todo o Brasil e no exterior, conduzido nas horas vagas como ministério.
     - **O Ecossistema Hoje:** YouTube (`@Lamed148`), Artigos Exegéticos, Bundles semanais, Guia de Estudos e Mapa de Abraços Teen.
   - **Destaque Editorial (`<blockquote>`):** A oração que acompanha cada publicação (*"Todo vídeo ou artigo postado tem um propósito; não importa o número de views..."*).
4. **Bloco 4 — Split 50/50 (Abordagem Bíblica & Público):**
   - **Esquerda (`#940312`, texto `#fffaf2`):** *Como Estudamos* — Método histórico-gramatical, consulta ao hebraico/grego, fidelidade às Escrituras e linguagem acessível sem elitismo.
   - **Direita (`#fffaf2`, texto `#2c1e10`):** *Para Quem Fazemos* — Adolescentes (13–17), jovens (18–35) e professores/líderes da Escola Sabatina (*Roteiro Teen*), com acesso 100% gratuito.
5. **Bloco 5 — Galeria da Equipe (`<lmd-notched-card>` + Modal Acessível):**
   - 5 cards com fotos reais (`docs/assets/team/`), nome, papel e trecho do versículo favorito:
     - **Matheus Diniz** (Apresentador)
     - **Neila Oliveira** (Roteirista e Apresentadora)
     - **Maria Izabela** (Escritora e Pesquisadora)
     - **Levi Gruber** (Diretor de Arte)
     - **Lucas Nóbrega** (Design e Editor de Vídeos)
   - Clicar no botão circular do entalhe (`↗`) abre modal acessível (`role="dialog"`, `aria-modal="true"`, foco preso, fechamento por `Esc`) exibindo a bio completa e o versículo integral.
6. **Fechamento (Pontes de Navegação):**
   - Dois CTAs orgânicos conectados ao restante da plataforma: *"Veja quem nos acompanha no Mapa"* (`/abracos`) e *"Ajude a manter o Lamed gratuito"* (`/apoie`).

---

## 2. Apoie (`/apoie`) — 100% Ecossistema YouTube + Transparência (v2)

1. **Hero de Transparência e Impacto (`#2c1e10` + `#fffaf2`):**
   - Headline *"Transparência e Impacto"* + 2 indicadores em destaque (`tabular-nums`):
     - **55%** direcionados a **projetos sociais e missionários**.
     - **45%** mantidos no caixa do Lamed para novos projetos, produção de conteúdo e despesas operacionais.
   - **Visualização Leve (FinOps/Performance):** Substituir `Chart.js` (~200KB) por **gráfico donut/barra em SVG nativo** com cores de marca (`#940312` e `#f8941b`) + tabela textual acessível para leitores de tela.
2. **Card Escultural Principal — Clube de Membros no YouTube:**
   - Destaque principal em bloco escuro `#2c1e10` com CTA âmbar `#f8941b` para `https://www.youtube.com/channel/UC2PYvVmcJBLt9ymvBpnXO9A/join`.
   - Lista de benefícios (apoio recorrente, selos/recursos exclusivos, cancelamento livre) + selo *"Processado com segurança pelo Google / YouTube"*.
3. **2 Cards Orgânicos Complementares (`<lmd-notched-card>`):**
   - **Recurso "Valeu" (Super Thanks) nos Vídeos:** Explicação de apoio avulso com preview real `docs/assets/brand/valeu.png` (`loading="lazy"`) e link para o canal.
   - **Apoio Gratuito — Multiplique o Alcance:** Checklist (assistir até o fim, curtir, compartilhar nos grupos) + botão de compartilhamento (`navigator.share` com fallback copiar link e feedback `aria-live="polite"`).
4. **Selo de Segurança Anti-Golpe (Obrigatório):**
   - Aviso explícito de que **todas as doações financeiras atuais ocorrem exclusivamente pelo ecossistema do YouTube** e que o Lamed **não realiza cobranças nem recebe PIX ou transferências bancárias avulsas** na v2.
5. **Widget de Impacto Real (`<lmd-kpi-abracos>`):**
   - Como `/apoie` usa `RenderMode.Prerender`, `<lmd-kpi-abracos>` renderiza placeholder neutro no HTML estático e busca `meta/abracos_kpis` (~2 KB) + `meta/stats` exclusivamente no client (`afterNextRender` / `isPlatformBrowser`), garantindo build sem dependência da API e números sempre atuais.
6. **Roadmap Futuro (PIX sem expor CPF/nome pessoal):**
   - Previsto apenas para fase futura mediante **intermediador de pagamentos/crowdfunding** (ex.: LivePix / Apoia.se — onde o PIX exibe o CNPJ da plataforma) ou **abertura de CNPJ de Associação Sem Fins Lucrativos (399-9)** com conta PJ dedicada.

---

## 3. Contato (`/contato`) — Acolhimento, FAQ e Formspree

- **Layout 2 Colunas (Desktop) / Empilhado (Mobile):**
  - **Coluna Lateral (Apoio e Confiança):**
    1. **Atendimento Direto & SLA:** E-mail oficial `lamedchanel@gmail.com`, prazo habitual *"até 48 horas úteis"* e links sociais canônicos vindos de uma constante única `LAMED_SOCIAL_LINKS` (corrigindo os handles legados `@LamedOficial` / `@lamed.oficial` do código anterior para **`@Lamed148` / `@lamed148`**).
    2. **Pedidos de Oração:** Card dedicado em destaque acolhedor garantindo sigilo e oração diária da equipe para mensagens com o assunto *"Pedido de oração"*.
    3. **FAQ Rápida (Accordion acessível `aria-expanded` / `aria-controls`):** 4 perguntas frequentes (materiais PDF gratuitos, uso dos vídeos na igreja, como apoiar, prazo de resposta) + FAQ JSON-LD (`FAQPage`) para SEO/AEO.
  - **Coluna Principal (Formulário):**
    - Campos: Nome (`minLength: 2`), E-mail, Assunto (6 opções canônicas: *Dúvida sobre estudos*, *Pedido de oração*, *Sugestão de tema*, *Parcerias/Institucional*, *Problemas técnicos*, *Outro*), Mensagem (`minLength: 10`, contador de caracteres `tabular-nums`) e campo **Honeypot** oculto anti-bot.
    - **Envio (Zero Custo de Backend/SMTP):** Mantém integração direta com **Formspree** (`environment.formspreeUrl`) com **reCAPTCHA/Turnstile nativo habilitado no painel do Formspree** + campo **Honeypot** oculto (sem App Check no Formspree, pois SaaS externo não valida token App Check), 6 estados de botão (`aria-busy="true"`), sucesso claro e erro amigável com retry.

---

## 4. Siga-nos (`/siga-nos`) — Hub Link-in-Bio Mobile-First

Pensada para o tráfego que chega da bio do Instagram, TikTok e descrição do YouTube (90%+ mobile):

1. **Topo Compacto da Marca:** Avatar `lamed-logo.png`, nome **Lamed (`@Lamed148`)** e tagline curta (*"Estudo bíblico profundo para adolescentes, jovens e professores"*).
2. **Card Dinâmico em Destaque — Material da Semana (Topo):**
   - Consome `meta/home_summary` (1 leitura em cache CDN) para destacar automaticamente a **Lição da Semana** com 1 toque para **Abrir Bundle / Baixar `.ZIP`** ou **Assistir Aula**.
3. **Pilha de Ações & Redes Sociais (Alvos táteis `>= 52px`, estética orgânica):**
   - **YouTube (`https://www.youtube.com/@Lamed148`)** — Aulas semanais & Shorts
   - **Instagram (`https://www.instagram.com/lamed148/`)** — Bastidores, avisos & reflexões
   - **TikTok (`https://www.tiktok.com/@lamed148`)** — Vídeos curtos dinâmicos
   - **Mapa & Ranking de Abraços (`/abracos`)** — Veja sua Base Teen no Ranking
   - **Apoie o Lamed (`/apoie`)** — Clube de Membros YouTube (55% social/missionário)
   - **Fale Conosco / Pedido de Oração (`/contato`)**
   - **Artigos & Site Completo (`/`)**
4. **Legais (`/termos-de-uso` e `/politica-de-privacidade`):** Conformidade LGPD (transparência sobre cookies GA4/GTM, Formspree no `/contato`, ausência de exposição de dados pessoais de menores em `/abracos` e ausência de venda de dados).
