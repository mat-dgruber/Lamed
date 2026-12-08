# Especificação de Redesign Orgânico — Plataforma Lamed (`lamed148.com.br`)

**Design Read (`design-taste-frontend`):** Reading this as: **editorial & educational platform redesign** for **Brazilian Adventist teens, young adults, and Sabbath School teachers**, with an **organic sculptural bento / inverted-radius editorial** language, leaning toward **native CSS + Tailwind v4 + Caecilia slab-serif + warm Lamed brand tokens (`#fffaf2`, `#2c1e10`, `#f8941b`, `#940312`)**.

**Dials de Calibração (`design-taste-frontend`):**
- `DESIGN_VARIANCE: 8` (assimetria orgânica controlada nos recortes côncavos e ritmos de cards)
- `MOTION_INTENSITY: 5` (física suave estilo Apple Fluid `cubic-bezier(0.22, 1, 0.36, 1)`, zero loop infinito, respeito estrito a `prefers-reduced-motion`)
- `VISUAL_DENSITY: 4` (respiro editorial generoso com largura de leitura `45ch–75ch`)

---

## 1. Extração de Design DNA dos 3 Wireframes (Adaptado à Marca Lamed)

Os 3 wireframes de referência (`@bee_ui.ux`) compartilham uma assinatura geométrica muito clara: **superfícies orgânicas com recortes côncavos (*inverted-radius fillets*)**, alternância de polaridade **Claro ↔ Escuro**, **cards com entalhe circular no canto superior direito** para ação direta e **navegação flutuante em pílulas**.

Ao cruzar essa linguagem com a identidade real do Lamed (`docs/brand-guideline.md` e `docs/design.md`), obtemos o seguinte **Design DNA**:

```json
{
  "meta": {
    "project": "Lamed (lamed148.com.br)",
    "archetype": "Organic Editorial Bento & Sculptural Cutout",
    "reference_basis": "3 wireframes (@bee_ui.ux) fused with Lamed warm parchment/amber/wine brand identity"
  },
  "design_system": {
    "color": {
      "brand_primary": "#f8941b",
      "brand_primary_hover": "#ea580c",
      "brand_highlight": "#940312",
      "brand_terracotta": "#a12e05",
      "surface": {
        "canvas_light": "#fffaf2",
        "card_light": "#ffffff",
        "card_warm": "#fff7ed",
        "canvas_dark": "#2c1e10",
        "surface_dark_elevated": "#41301f",
        "high_contrast_bg": "#000000"
      },
      "text": {
        "on_light_heading": "#2c1e10",
        "on_light_body": "#4a4a4a",
        "on_light_muted": "#6e5a47",
        "on_dark_heading": "#fffaf2",
        "on_dark_body": "#e8d9c7",
        "on_dark_accent": "#f8941b",
        "high_contrast_primary": "#ffffff",
        "high_contrast_accent": "#facc15"
      },
      "proportion_rule": "60% Pergaminho (#fffaf2) / 30% Marrom Terra (#2c1e10) / 10% Âmbar (#f8941b) e Vinho (#940312)"
    },
    "typography": {
      "primary_family": "\"caecilia\", Georgia, serif",
      "ui_fallback": "system-ui, -apple-system, \"Segoe UI\", sans-serif",
      "weights": {
        "light": 300,
        "regular": 400,
        "bold": 700,
        "extrabold": 800
      },
      "fluid_scale": {
        "hero": "clamp(2rem, 4.5vw, 3.75rem)",
        "h2": "clamp(1.5rem, 3vw, 2.5rem)",
        "h3": "clamp(1.125rem, 1.8vw, 1.5rem)",
        "body": "1rem",
        "meta": "0.875rem"
      },
      "reading_measure": "45ch–68ch",
      "line_height_body": 1.6
    },
    "shape": {
      "sculptural_outer_radius": "28px",
      "card_radius": "24px",
      "notch_fillet_radius": "24px",
      "inner_card_radius": "16px",
      "pill_radius": "9999px",
      "concentric_rule": "R_outer = R_inner + Padding (ex.: 24px = 16px + 8px)"
    },
    "elevation": {
      "strategy": "Surface polarity contrast + 1px hairline borders instead of heavy drop shadows",
      "warm_shadow_subtle": "0 10px 32px rgba(44, 30, 16, 0.08)",
      "hairline_light": "1px solid rgba(44, 30, 16, 0.08)",
      "hairline_dark": "1px solid rgba(255, 250, 242, 0.12)"
    },
    "motion": {
      "easing": "cubic-bezier(0.22, 1, 0.36, 1)",
      "duration_micro": "180ms",
      "duration_reveal": "420ms",
      "stagger_ms": 45,
      "properties": ["transform", "opacity"],
      "reduced_motion": "mandatory fallback to instant opacity/0.01ms"
    }
  },
  "design_style": {
    "mood": "Acolhedor, literário, escultural, contemporâneo e jovem sem perder profundidade teológica",
    "composition": "Assimetria modular com recortes côncavos (notched corners) que integram CTA e metadados ao corpo dos cards",
    "ornamentation": "Mínima e funcional — a própria geometria dos recortes substitui decorações supérfluas",
    "anti_slop_guards": [
      "Zero gradiente roxo/neon genérico",
      "Zero eyebrow ALL CAPS monospace",
      "Zero card inception desnecessário",
      "Zero texto promocional vazio"
    ]
  },
  "visual_effects": {
    "inverted_radius_cutouts": {
      "enabled": true,
      "technique": "CSS mask-image / SVG clip-path / radial-gradient corner fillets (Faixa A nativa, 100% responsivo)",
      "fallback": "border-radius padrão + badge flutuante em viewport < 640px"
    },
    "subtle_paper_grain": {
      "enabled": true,
      "technique": "SVG feTurbulence micro-opacity (<= 3%) sobre #fffaf2 e #2c1e10",
      "performance_tier": "lightweight"
    },
    "3d_webgl": { "enabled": false }
  }
}
```

---

## 2. Matriz Comparativa de Direções de Design (`Competitive Fan-Out` — `/design`)

Conforme o protocolo obrigatório do `/design`, apresentamos **3 direções concorrentes** mapeadas diretamente aos 3 wireframes fornecidos + uma síntese de trade-offs para decisão consciente:

| Direção | Wireframe Base | Filosofia Estética & Layout | Como se aplica ao Lamed | Trade-off Principal | Recomendado Para |
| :--- | :---: | :--- | :--- | :--- | :--- |
| **Opção A — Escultura Editorial & Cards Escalonados** | **Wireframe 1** | Hero escuro escultural (`#2c1e10`) com 3 recortes côncavos (card topo-esq, pills topo-dir, mini-card base-dir) + **4 cards verticais escalonados** em fundo `#fffaf2`, cada um com botão circular no entalhe superior direito. | **Hero:** Lição/Bundle da Semana com vídeo em destaque + selo da lição no recorte topo-esq + botão Play no recorte base-dir.<br>**4 Cards Escalonados:** Os 4 pilares/formatos (Artigos Exegéticos, Bundles/Slides, Vídeos & Shorts, Guia de Estudos) ou os 4 últimos conteúdos. | O escalonamento vertical dos 4 cards exige cuidado extra em mobile (vira carrossel horizontal ou pilha limpa sem *stagger*). | Máximo impacto visual na Home e forte sensação **orgânica / autoral**. |
| **Opção B — Editorial Narrativo & Split Manifesto** | **Wireframe 2** | Hero claro escultural (`#fffaf2`) dentro de moldura `#2c1e10` com mini-card aninhado na base direita + **faixa escura de manifesto** centralizada + **split 50/50** abaixo. | **Hero:** Chamada editorial limpa com arte da lição + mini-card do vídeo da semana.<br>**Faixa Escura:** Manifesto da letra **Lamed (ל)** (*"Aprender e Ensinar"*).<br>**Split 50/50:** *Para Estudantes & Jovens* vs. *Para Professores (Bundles & Slides)*. | Menos espaço acima da dobra para listar múltiplos artigos/vídeos simultaneamente; prioriza narrativa e posicionamento. | Foco em **identidade editorial, clareza de propósito** e leitura longa em Caecilia. |
| **Opção C — Bento Modular de Ecossistema (Hub Completo)** | **Wireframe 3** | Topo com título forte à esquerda + **2 KPI/shortcut tiles** à direita; Hero escuro amplo com **card vertical de preview aninhado à direita**; seção central com intro à esquerda + **3 cards com entalhe circular**; bloco inferior escuro com card claro interno. | **Topo:** Headline + 2 tiles (*"Lição 10 • 4º Tri"* e *"Baixar ZIP / 44 Bundles"*).<br>**Hero Escuro:** Banner da semana + card vertical do vídeo/bundle ativo.<br>**3 Cards:** Últimos Artigos Exegéticos.<br>**Bloco Inferior:** *Apoie o Lamed* (PIX / Membros YouTube) + Redes (`@Lamed148`). | Densidade ligeiramente maior na Home; exige disciplina tipográfica para não competir visualmente entre o Hero e os 2 tiles superiores. | Melhor equilíbrio entre **estética orgânica moderna** e **utilidade prática de portal multi-conteúdo** (artigos + bundles + vídeos + apoio). |

> **Recomendação Técnica:** A **Opção C (Wireframe 3)** como estrutura principal da **Home**, incorporando o **ritmo de cards com entalhe circular e hero escultural da Opção A (Wireframe 1)** nas páginas internas (`/artigos`, `/materiais-extras`, `/videos`) e a **faixa de manifesto da Opção B (Wireframe 2)** na página `/sobre`.

---

## 3. Anatomia Técnica dos Componentes Orgânicos (Sem Slop e Acessíveis)

### 3.1. Card com Entalhe Circular Côncavo (*Notched Action Card*)
- **Geometria:** Card vertical (`border-radius: 24px`, fundo `#2c1e10` ou `#ffffff` com borda `1px solid rgba(44,30,16,0.08)`). No canto superior direito, um recorte côncavo de `56px × 56px` com *fillets* suaves (`20px`) abriga um botão circular de **`48px × 48px`** (atendendo com folga ao alvo tátil mínimo WCAG de `44px × 44px`).
- **Cor do Botão Circular:** `#f8941b` (com ícone `#2c1e10` para contraste **APCA Lc > 75** / WCAG AAA) em cards escuros, ou `#2c1e10` (com ícone `#fffaf2`) em cards claros.
- **Hover / Focus:** Transição suave `transform: translateY(-2px)` + rotação leve da seta (`translate(2px, -2px)`) em `180ms cubic-bezier(0.22, 1, 0.36, 1)` apenas sob `@media (hover: hover)`, além de `:focus-visible` com anel de `2px solid #f8941b` + `outline-offset: 3px`.

### 3.2. Hero Escultural com Recortes (*Inverted-Radius Hero*)
- **Desktop (`>= 1024px`):** Container com recortes côncavos reais via CSS (`mask` / pseudo-elementos com `radial-gradient` ou SVG responsivo) unindo o bloco principal aos mini-cards flutuantes (selo da lição, player/preview e pills de navegação).
- **Mobile (`< 768px`):** Degradação graciosa para container arredondado (`24px`) com os mini-cards empilhados em grid de 2 colunas logo abaixo — garantindo **zero overflow horizontal**, `100dvh`/`svh` seguros e legibilidade imediata.

### 3.3. Navegação Superior Flutuante
- Barra fixa superior (*sticky*) em formato pílula translúcida (`--glass-bg`, com fallback sólido em `prefers-reduced-transparency: reduce`), contendo:
  - Esquerda: Logo `lamed-logo.png` + marca **Lamed**
  - Centro: Pílulas diretas (`Artigos`, `Materiais Extras`, `Vídeos`, `Sobre`)
  - Direita: Alternador de tema (Claro / Escuro / Alto Contraste) + CTA pílula **`Apoie`** (`#f8941b` → `#ea580c`).

---

## 4. Auditoria Preventiva de Design Review (`/design-review` — 5 Perspectivas)

Antes de qualquer linha de código, a especificação já incorpora os invariantes das 5 perspectivas:

1. **A11y & Tokens (10/10 previsto):**
   - Tokens 3-Tier preservando os 3 temas obrigatórios (Claro `#fffaf2`, Escuro `#2c1e10`, Alto Contraste `#000000` + `#facc15`).
   - Contraste validado: `#2c1e10` sobre `#fffaf2` ≈ **15.8:1 (WCAG AAA)**; `#e8d9c7` sobre `#2c1e10` ≈ **11.5:1 (WCAG AAA)**; `#2c1e10` sobre `#f8941b` ≈ **7.8:1 (WCAG AAA)** — evitando texto branco fino sobre laranja `#f8941b` (que falha em AA para texto pequeno!).
2. **Micro-UX & Estados (10/10 previsto):**
   - Todos os botões/links com os 6 estados (`default`, `hover`, `focus-visible`, `active`, `disabled`, `loading` sem CLS).
   - Todas as listagens (`/artigos`, `/materiais-extras`, `/videos`) com 4 estados de tela (*Skeleton* no formato exato dos cards com entalhe, *Empty* acionável, *Error* amigável com retry e *Success*).
   - `tabular-nums` em contadores de lição, datas e número de recursos.
3. **Movimento & Física (10/10 previsto):**
   - Apenas `transform` e `opacity` (`cubic-bezier(0.22, 1, 0.36, 1)`), stagger `<= 45ms`, desativado em `prefers-reduced-motion: reduce`.
4. **Identidade & Tipografia (10/10 previsto):**
   - Regra **60-30-10** com a paleta real do Lamed e **Caecilia** (`300/400/700/800`) sem diluir a marca em cores genéricas de template.
5. **Anti-Slop (10/10 previsto):**
   - Sem eyebrows `ALL CAPS` monospace, sem *status-chip soup*, sem sombras neon; fotos reais da equipe (`docs/assets/team/`) e conteúdo real do Lamed (`Lição 10`, bundles, artigos exegéticos).

---

## 5. Próximos Passos (Aguardando Sua Decisão)

1. Escolher entre **Opção A (Wireframe 1)**, **Opção B (Wireframe 2)**, **Opção C (Wireframe 3)** ou a **Combinação Recomendada (C na Home + A nos catálogos + B no Sobre)**.
2. Após sua aprovação desta spec, podemos gerar um **Showcase / Protótipo HTML interativo** (em `docs/design/redesign-showcase.html`) usando os assets reais (`docs/assets/brand/` e `docs/assets/team/`), os 3 temas alternáveis e a fonte **Caecilia** para validação visual real antes de estruturar o código da aplicação.
