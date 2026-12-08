# Brand Guideline — Projeto Lamed (`@Lamed148`)

> Guia de identidade visual, verbal e editorial do ecossistema **Lamed** (`lamed148.com.br`, YouTube `@Lamed148`, Instagram `@lamed148`, TikTok `@lamed148`).

---

## 1. Essência e Posicionamento da Marca

- **Nome:** **Lamed** (com handle unificado `@Lamed148` / `@lamed148`).
- **Propósito:** Tornar o estudo bíblico profundo acessível, visualmente atraente e conectado à vida real de adolescentes, jovens e professores da Escola Sabatina.
- **Símbolo e Origem (ל):** A 12ª letra do alfabeto hebraico, *Lamed*, significa simultaneamente **"aprender"** e **"ensinar"**, tendo como pictograma o cajado do pastor/condutor. A letra se eleva acima da linha de base — simbolizando a busca por elevar a mente e o coração a Deus.
- **Personalidade da Marca:**
  - **Acolhedora e Didática:** Explica temas teológicos complexos sem elitismo acadêmico.
  - **Biblicamente Rigorosa:** Fundamentada no método histórico-gramatical, com uso de hebraico, grego e contexto histórico.
  - **Jovem e Visual:** Inspirada em referências como *Bible Project*, utiliza infográficos, mapas mentais, slides e vídeos dinâmicos.

---

## 2. Paleta de Cores Institucional

A identidade cromática do Lamed transmite **calor humano, tradição literária/pergaminho e energia jovem**, evitando o visual frio ou genérico.

### 2.1. Cores Primárias da Marca
| Cor | Hex | Nome Sugerido | Aplicação |
| :--- | :--- | :--- | :--- |
| ![#f8941b](https://via.placeholder.com/16/f8941b/f8941b.png) | **`#f8941b`** | **Laranja Âmbar Lamed** | Cor principal da marca; CTAs, destaques, ícones e energia visual |
| ![#940312](https://via.placeholder.com/16/940312/940312.png) | **`#940312`** | **Vermelho Vinho** | Cor de destaque/ênfase (`--color-destaque`); selos, chamadas teológicas e profundidade |
| ![#fffaf2](https://via.placeholder.com/16/fffaf2/fffaf2.png) | **`#fffaf2`** | **Creme Pergaminho** | Fundo editorial padrão; remete a papel/livro e reduz fadiga visual na leitura longa |
| ![#2c1e10](https://via.placeholder.com/16/2c1e10/2c1e10.png) | **`#2c1e10`** | **Marrom Terra** | Rodapés, fundos escuros editoriais e contraste quente |

### 2.2. Cores de Apoio e Expansão
| Hex | Papel |
| :--- | :--- |
| **`#fa761f`** / **`#ea580c`** | Variações vibrantes de laranja para links em fundo escuro, badges e hover states |
| **`#a12e05`** / **`#c2410c`** | Tons terracota/queimados para profundidade e gradientes |
| **`#ab1805`** | Vermelho tijolo complementar |
| **`#fff7ed`** / **`#fed7aa`** | Fundos suaves aquecidos para cards de estudo e chamadas de apoio |
| **`#41301f`** / **`#e8d9c7`** | Superfície elevada e texto de leitura no modo escuro editorial |
| **`#4a4a4a`** / **`#2c1e10`** | Cinza chumbo e Marrom Terra para texto corrido, títulos e contraste `7.11:1` sobre `#f8941b` (WCAG AAA) |
| **`#1c130a`** / **`#120c06`** | **Dark Canvas (`#1c130a`)** e superfície escultural do Tema Escuro v2 |

### 2.3. Gradientes Oficiais
- **Gradiente Âmbar (Energia / CTA):** `linear-gradient(135deg, #ea580c, #c2410c)` ou `linear-gradient(90deg, #ea580c, #f97316)`
- **Gradiente Vinho (Destaque / Profundidade):** `linear-gradient(135deg, #b8061a, #940312)`
- **Gradiente Pergaminho (Superfície de Cards):** `linear-gradient(145deg, #ffffff, #fff7ec)` e `linear-gradient(135deg, #fff7ed, #ffedd5)`

---

## 3. Tipografia da Marca

### 3.1. Família Principal: **Caecilia**
O Lamed adota a fonte **Caecilia** (uma *slab-serif* humanista da Adobe Typekit), que une **legibilidade editorial de livro/Bíblia** com **modernidade e presença digital**.

- **Uso:** Títulos, subtítulos, corpo de artigos e interface (`font-family: "caecilia", Georgia, serif`).
- **Fallback:** `Georgia, serif`.

### 3.2. Hierarquia de Pesos (Typekit `wub6ikz.css`)
| Peso | Estilo | Aplicação Recomendada |
| :--- | :--- | :--- |
| **300 (Light)** | Normal / Itálico | Citações bíblicas longas, subtítulos delicados e notas de rodapé |
| **400 (Regular)** | Normal / Itálico | Corpo de artigos teológicos (`1rem`, `line-height: 1.6`, `45ch–68ch`), descrições e textos de apoio |
| **700 (Bold)** | Normal / Itálico | Títulos `H3`, cards, botões, destaques de parágrafo e chamadas principais |
| **800 (ExtraBold)** | Normal / Itálico | Títulos *Hero*, `H2`, numeração de lições (ex.: `Lição 10`, `tabular-nums`) e capas de vídeo/thumbnail |

---

## 4. Linguagem Visual e Componentes de Marca

- **Formas Orgânicas e Arredondadas:** Botões em formato pílula (`25px` a `9999px`) e cards com cantos amplos (`16px` a `24px`), transmitindo proximidade e acessibilidade.
- **Ativos Visuais Oficiais (copiados para `docs/assets/`):**
  - **Logo principal:** [lamed-logo.png](assets/brand/lamed-logo.png)
  - **Fundos institucionais:** [Fundo_Lamed.png](assets/brand/Fundo_Lamed.png) e [Fundo_Lamed-total.png](assets/brand/Fundo_Lamed-total.png) (usado nas páginas `/sobre`, `/apoie` e `/siga-nos`)
  - **Favicons e App Icons:** [favicon.svg](assets/favicon/favicon.svg), [favicon.ico](assets/favicon/favicon.ico), [favicon-96x96.png](assets/favicon/favicon-96x96.png), [apple-touch-icon.png](assets/favicon/apple-touch-icon.png), [web-app-manifest-192x192.png](assets/favicon/web-app-manifest-192x192.png), [web-app-manifest-512x512.png](assets/favicon/web-app-manifest-512x512.png)
  - **Fotos da Equipe (`docs/assets/team/`):** [Matheus Diniz](assets/team/matheus-diniz.jpg), [Neila Oliveira](assets/team/neila-oliveira.jpg), [Maria Izabela](assets/team/maria-izabela.jpg), [Levi Gruber](assets/team/levi-gruber.jpg) e [Lucas Nóbrega](assets/team/lucas-nobrega.jpg)
- **Materiais Didáticos (Bundles):** Infográficos, mapas mentais e slides devem manter a paleta quente (`#fffaf2`, `#f8941b`, `#940312`, `#2c1e10`) para coerência entre o site, a sala de aula e as redes sociais.

---

## 5. Tom de Voz e Diretrizes por Canal

| Canal | Formato | Tom e Padrão Editorial |
| :--- | :--- | :--- |
| **Site (`lamed148.com.br`)** | Artigos exegéticos e Bundles semanais | Claro, fundamentado, estruturado com referências bíblicas e línguas originais (Hebraico/Grego) |
| **YouTube (`@Lamed148`)** | Aulas semanais da Lição dos Adolescentes e Shorts | Conversacional, direto, perguntas provocativas nos títulos (ex.: *"O Que Você Faria Se..."*), numeração clara da Lição |
| **Instagram (`@lamed148`)** | Reels, carrosséis e avisos | Dinâmico, visual, convites para os estudos da semana e pílulas de reflexão |
| **TikTok (`@lamed148`)** | Vídeos verticais curtos | Ritmo ágil, respostas diretas a dúvidas bíblicas e cortes de alto impacto para adolescentes/jovens |

---

## 6. Regras Práticas (Do & Don't)

### Faça (Do)
- Use `#fffaf2` como fundo editorial para leitura longa, `#f8941b` / `#940312` para guiar a atenção e `#2c1e10` sobre `#f8941b` (`7.11:1` AAA) nos botões de ação primária.
- Utilize **Caecilia Bold (`700`) / ExtraBold (`800`)** nos títulos e **Regular (`400`)** no corpo com `line-height: 1.6`.
- Mantenha consistência de handle (`@Lamed148` / `@lamed148`) e atribuição clara nos materiais.
- Na página `/apoie`, comunique que o apoio financeiro na v2 ocorre **100% pelo ecossistema YouTube** (Clube de Membros e Super Thanks "Valeu", **sem PIX na v2**), com transparência `55%` social/missionário e `45%` operação.
- Respeite os modos de acessibilidade (Dark Mode `#1c130a` / `#2c1e10` e High Contrast `#000000` + `#facc15`).

### Evite (Don't)
- Não substitua a paleta quente por fundos branco-frio (`#ffffff`) chapados em páginas editoriais longas quando `#fffaf2` for o padrão da seção.
- Não use fontes genéricas decorativas no lugar da **Caecilia** em peças oficiais.
- Não use cantos totalmente retos (`0px`) em botões ou cards principais da marca — a identidade visual é arredondada e acolhedora.
- Não utilize referências antigas de handles (`@LamedOficial` ou `@lamed.oficial`); o padrão oficial vigente é **`@Lamed148` / `@lamed148`**.
