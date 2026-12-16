# Spec de Design — Refinamento Editorial de UI/UX do Painel Admin

- **Data:** 2026-12-11
- **Status:** Aguardando aprovação
- **Escopo:** `frontend/src/app/admin/` (Shell + 7 telas administrativas) e `ToastService` (`frontend/src/app/shared/ui/toast-region/toast.service.ts`)
- **Abordagem escolhida:** Refinamento Editorial Completo (Abordagem A) com preservação integral das 7 rotas `/admin/*` e contratos de API existentes.

---

## 1. Problema e Objetivo

Os 7 prints atuais do `Lamed Admin` mostram que o painel funciona tecnicamente, mas expõe jargão de infraestrutura diretamente para quem opera o conteúdo no dia a dia:
- Termos internos como `lesson_key (YYYY-Q#-L##)`, `quarter_key`, `is_short`, `GA4 em fallback`, `LGPD Art. 14`, `+30d TTL`, `Custom Claims`, `audit_logs`, `actor_uid_hash`, `covers/`, `bundles-zips/` e `meta/*` dificultam a compreensão.
- Há inconsistência visual entre os cabeçalhos de telas (algumas têm *eyebrow* e botão à direita, outras não), botões desalinhados no card de atalhos da Visão Geral, placeholder de busca truncado no topo e link `"Ver site público"` cortado no rodapé da sidebar.
- Existem ruídos de estado: `"NaN"` no KPI *Bases Alcançadas* quando `bases_reached` vem indefinido, e toast de erro de *Abraços* permanecendo visível ao navegar para *Armazenamento*.

**Objetivo:** Tornar o painel intuitivo para editores não-técnicos, com linguagem 100% em português simples, hierarquia visual uniforme, separação clara entre **Editorial** e **Administração**, e estados de erro/vazio claros — sem quebrar rotas ou contratos de API.

---

## 2. Arquitetura de Informação & Shell (`admin-shell.component.ts`)

### 2.1 Sidebar Agrupada (preservando rotas `/admin/*`)
Manter os 7 itens e suas rotas exatas, organizados em dois grupos visuais com título discreto (`text-[11px] font-extrabold uppercase tracking-wider text-[var(--text-muted)]` quando expandida):

| Grupo | Rótulo Novo | Rótulo Anterior | Rota | Visibilidade |
| :--- | :--- | :--- | :--- | :--- |
| **Editorial** | Visão Geral | Visão Geral | `/admin` | Todos |
| **Editorial** | Materiais da Semana | Bundles | `/admin/bundles` | Todos |
| **Editorial** | Artigos | Artigos | `/admin/articles` | Todos |
| **Editorial** | Vídeos | Vídeos | `/admin/videos` | Todos |
| **Editorial** | Abraços | Abraços | `/admin/abracos` | Todos |
| **Administração** | Arquivos & Cache | Armazenamento | `/admin/storage` | Apenas `admin` |
| **Administração** | Equipe & Histórico | Equipe & Auditoria | `/admin/settings` | Apenas `admin` |

### 2.2 Ajustes no Shell
- **Busca rápida no topo:** encurtar placeholder para `"Ir para seção..."` para nunca truncar no container atual; manter navegação rápida por teclado/seleção para as 7 seções.
- **Rodapé da sidebar (`"Ver site público"`):** garantir `shrink-0` no container do rodapé e `overflow-y-auto` apenas na lista `<nav>` central, evitando que o link seja cortado em viewports menores.
- **Limpeza de toasts de erro entre rotas:** assinar `Router.events` (`NavigationEnd`) no `AdminShellComponent` (com `takeUntilDestroyed`) para limpar apenas toasts de erro/aviso ativos (`toastService.clearByTone('danger')`), impedindo que alertas de falha de uma tela vazem para a seguinte sem apagar confirmações de sucesso pós-navegação.

---

## 3. Padrão Visual Único de Cabeçalho

Todas as 7 telas passarão a seguir exatamente a mesma estrutura de `<header>`:

```html
<header class="flex flex-wrap items-end justify-between gap-4">
  <div>
    <p class="text-xs font-extrabold uppercase tracking-wider text-[var(--brand-accent)]">
      <!-- Eyebrow da área -->
    </p>
    <h1 class="mt-1 text-2xl font-extrabold text-[var(--text-primary)] sm:text-3xl">
      <!-- Título em português simples -->
    </h1>
    <p class="mt-1 text-sm text-[var(--text-muted)]">
      <!-- Subtítulo curto opcional em linguagem humana -->
    </p>
  </div>
  <div class="flex flex-wrap items-center gap-2.5">
    <!-- Ação secundária (ghost) + Ação principal (amber) -->
  </div>
</header>
```

---

## 4. Refinamentos por Tela

### 4.1 Visão Geral (`admin-dashboard.component.ts`)
- **Correção de `NaN`:** em `formattedBasesReached`, validar `typeof val === 'number' && Number.isFinite(val)` com fallback para `0` (ou `'—'` quando `overview()` for `null`).
- **Aviso de métricas:** trocar *"Telemetria GA4 indisponível: Exibindo contadores do Firestore e atalhos semanais em modo degradado."* por *"Estatísticas de acesso indisponíveis no momento. Os números do catálogo continuam atualizados."*
- **Card "Atalhos da Semana":**
  - Subtítulo simples: *"Acesso rápido às tarefas mais comuns da semana."*
  - Grid `sm:grid-cols-2` com os 4 botões tendo altura mínima uniforme (`min-h-[44px]`) e rótulos de 1 linha:
    1. *"Importar do Drive"* (ação primária)
    2. *"Novo Artigo"*
    3. *"Atualizar Vídeos"*
    4. *"Registrar +1 Abraço"*
- **Hints dos KPIs:**
  - *Visitantes (30d)* → `"Sem leitura no momento"` (quando indisponível) / `"Últimos 30 dias"`
  - *Usuários Agora* → `"Sem leitura ao vivo"` / `"Ativos nos últimos 30 min"`
  - *Materiais & Artigos* → `"X materiais · Y artigos"`
  - *Bases Alcançadas* → `"Comunidades registradas"`
- **Painéis secundários:** *Top 5 Conteúdos* e *Origens de Acesso* com mensagens vazias amigáveis (*"Os acessos aparecerão aqui quando as estatísticas estiverem conectadas."*).

### 4.2 Materiais da Semana (`admin-bundles.component.ts`)
- **Eyebrow:** `Operação Editorial` · **Título:** `Materiais da Semana` · **Subtítulo:** `Organize os pacotes de estudo de cada lição.`
- **Botão principal:** `Novo Material` (mantém a opção de importar pasta do Drive dentro do fluxo de criação).
- **Busca:** `"Buscar por título ou código (ex.: 2026-Q2-L01)"`.
- **Formulário:** substituir `lesson_key` visível por *"Código da lição"* com dica `"Formato: AAAA-Q#-L## (ex.: 2026-Q2-L01)"`.

### 4.3 Artigos (`admin-articles.component.ts`)
- **Eyebrow:** `Operação Editorial` · **Título:** `Artigos & Estudos` · **Subtítulo:** `Escreva, revise e publique estudos bíblicos no site.`
- **Busca:** `"Buscar por título, livro ou tema..."` (sem truncamento).

### 4.4 Vídeos (`admin-videos.component.ts`)
- **Eyebrow:** `Operação Editorial` · **Título:** `Vídeos & Shorts` · **Subtítulo:** `Sincronize o canal @Lamed148 e associe os vídeos às lições.`
- **Ações no header:** botão principal `Atualizar do YouTube`; ação secundária `ghost` `Importar histórico (27 playlists)` apenas para `admin`.
- **Filtros:** remover `(quarter_key)` e `(is_short)` dos labels — usar apenas **Trimestre** e **Formato** (`Todos`, `Aulas`, `Shorts`).

### 4.5 Abraços (`admin-abracos.component.ts`)
- **Eyebrow:** `Comunidade & Bases Teen` · **Título:** `Abraços & Bases Teen` · **Subtítulo:** `Registre abraços ao vivo e acompanhe os pedidos enviados pelo site.`
- **Bloco 1 — Registrar +1 Abraço:** placeholder `"Buscar base por nome, cidade ou igreja..."`.
- **Bloco 2 — Pedidos enviados pelo site:**
  - Subtítulo simples: *"Pedidos atendidos ou arquivados são removidos automaticamente após 30 dias."* (substitui jargão `LGPD Art. 14` / `TTL`).
  - Abas: `Pendentes`, `Atendidos`, `Arquivados`.

### 4.6 Arquivos & Cache (`admin-storage.component.ts`)
- **Eyebrow:** `Administração` · **Título:** `Arquivos & Cache` · **Subtítulo:** `Gerencie imagens e pacotes armazenados e atualize os contadores do site.`
- **Botões no header:** `Limpar cache` (ghost) e `Atualizar contadores` (amber).
- **Cards de resumo:** `Espaço usado`, `Arquivos salvos`, `Arquivos sem uso`.
- **Filtros amigáveis:** `Todos`, `Capas`, `Pacotes ZIP`, `Institucional`, `Sem uso` (mapeando internamente para `all`, `covers`, `bundles-zips`, `about`, `orphans`).

### 4.7 Equipe & Histórico (`admin-settings.component.ts`)
- **Eyebrow:** `Administração` · **Título:** `Equipe & Histórico` · **Subtítulo:** `Defina quem pode editar ou administrar o painel e acompanhe as alterações.`
- **Bloco 1 — Equipe autorizada:** label `"E-mail ou identificador do usuário *"`, seletor `"Permissão"` (`Editor` / `Administrador`), botão `"Salvar permissão"`.
- **Bloco 2 — Histórico de alterações:** subtítulo `"Registro das ações realizadas no painel."`; colunas `Ação`, `Área`, `Item`, `Responsável`.

---

## 5. Resiliência & Estados de Erro

- Garantir que `ToastService` possua método `clearByTone(tone: ToastTone)` (além de `clear()`) para limpeza segura de alertas de erro ao trocar de rota no shell.
- Preservar todos os `data-testid` existentes nos componentes do admin para não quebrar contratos de teste, atualizando apenas as asserções de texto nos `.spec.ts`.
- Nos estados de erro das listagens (`StateViewComponent`), usar títulos e descrições orientadas ao usuário (*"Não foi possível carregar esta lista agora. Tente novamente em instantes."*), mantendo o código HTTP apenas no badge discreto já existente.
- Garantir contraste e alvos de toque mínimos (`min-h-[44px]`) e compatibilidade com os 3 temas (`Claro`, `Escuro`, `AAA`).

---

## 6. Critérios de Verificação

1. Todos os testes unitários do módulo admin (`frontend/src/app/admin/**/*.spec.ts`) e `ToastService` atualizados e passando.
2. Build de produção / typecheck do frontend (`npm run build` / `ng test`) sem erros.
3. Nenhuma rota (`/admin`, `/admin/bundles`, `/admin/articles`, `/admin/videos`, `/admin/abracos`, `/admin/storage`, `/admin/settings`) alterada ou quebrada.
4. Revisão visual em desktop e mobile (375px), nos temas Claro, Escuro e AAA.
