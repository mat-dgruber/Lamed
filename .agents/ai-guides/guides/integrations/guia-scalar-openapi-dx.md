# Guia de Integração e Padronização Scalar: Documentação e DX de APIs OpenAPI 3.1

<!-- 
=================================================================================
LOG DE MANUTENÇÃO E GOVERNANÇA INSTITUCIONAL
=================================================================================
Data       | Responsável                              | Descrição da Alteração
-----------|------------------------------------------|--------------------------------------------------
2026-09-09 | Comitê Corporativo de Arquitetura        | Reestruturação canônica na categoria de Integrações
           | & Engenharia de Software                 | com adoção exclusiva dos pacotes oficiais da suíte
           |                                          | @scalar (npm, PyPI e CDN jsdelivr), eliminando
           |                                          | dependências de forks e credenciais privadas.
2026-09-27 | Eduardo Batista                          | SCALAR-03 descobre o import que funciona antes de
           |                                          | escrever o alvo openapi e o grava
           |                                          | com o mesmo runner e variáveis; verify estático (alvo
           |                                          | existe + JSON 3.1) e execução provada no smoke do G6.
2026-09-29 | Matheus Diniz                            | Atualização Zero-Cloud e IA: recomendação de modelo
           |                                          | gemini-3.8-flash nativo para chat e ask AI,
           |                                          | remoção de proxy.scalar.com público em favor de chamadas
           |                                          | diretas ou proxy interno corporativo (Zero-Trust).
2026-10-14 | Eduardo Batista                          | AGENTS.md como instrução única: referência SCALAR-06 passa a ser verificada no AGENTS.md. Bloco na versão 2.
2026-12-07 | Matheus Diniz                            | SCALAR-04 e §8 passam do pacote de diff da suíte Scalar (inexistente no npm, E404) para oasdiff/oasdiff-action fixada por SHA. Heurística na versão 5; script auxiliar removido.
=================================================================================
-->

> **Este guia define o padrão normativo corporativo para documentação interativa e Developer Experience (DX) de APIs RESTful baseadas em OpenAPI 3.1**, utilizando a suíte de ferramentas oficiais mantidas pelo projeto **Scalar** (`@scalar/api-reference`, `scalar-fastapi`, `@scalar/express-api-reference`, `@scalar/hono-api-reference` e distribuição oficial via CDN).

> **OpenAPI 3.2.0:** a versão 3.2 (método `QUERY`, tags hierárquicas, streaming) é aceita pelo SCALAR-03; adote-a quando o gerador da stack suportar, senão mantenha 3.1 (https://spec.openapis.org/oas/v3.2.0.html, acesso em 2026-12-07).

**Regra de ouro de DX:** A qualidade da documentação gerada é proporcional à precisão da especificação OpenAPI fornecida pelo serviço. O renderizador Scalar reflete com fidelidade os schemas, tipos, sumários e políticas de segurança declarados nos contratos da API.

---

## ⚙️ Heurísticas Executáveis

Bloco lido pelo `/setup` e por `skills/setup/scripts/verify_setup.py`. `when`/`verify` são shell (cwd = raiz do projeto, `AI_GUIDES_RUNTIME` aponta para `.agents/ai-guides`). `do` é shell ou começa com `agent:`.

```yaml heuristics
guide: scalar-openapi
version: 5
requires: []
heuristics:
  - id: SCALAR-01
    title: Integração oficial @scalar da stack instalada (§2; nunca forks)
    when: |
      sh "$AI_GUIDES_RUNTIME/templates/detect_stack.sh" api && ! sh "$AI_GUIDES_RUNTIME/templates/in_each.sh" --any api "grep -qs scalar-fastapi pyproject.toml || grep -qs '@scalar/' package.json" && ! git grep -q --untracked -e 'cdn.jsdelivr.net/npm/@scalar' -- '*.php' '*.html' ':!.agents'
    do: |
      agent: Instale conforme §2: FastAPI → uv add scalar-fastapi (ou pip install); Express → @scalar/express-api-reference;
      Hono → @scalar/hono-api-reference; NestJS → @scalar/nestjs-api-reference; Fastify → @scalar/fastify-api-reference;
      Laravel → bundle oficial da CDN (cdn.jsdelivr.net/npm/@scalar/api-reference) na view Blade (§2.D), sem dependência.
    verify: |
      sh "$AI_GUIDES_RUNTIME/templates/in_each.sh" --any api "grep -qs scalar-fastapi pyproject.toml || grep -qs '@scalar/' package.json" || git grep -q --untracked -e 'cdn.jsdelivr.net/npm/@scalar' -- '*.php' '*.html' ':!.agents'

  - id: SCALAR-02
    title: Rota canônica /scalar servindo a referência interativa fora do schema (§2)
    when: |
      sh "$AI_GUIDES_RUNTIME/templates/detect_stack.sh" api && ! git grep -q --untracked -e '/scalar' -- ':!.agents' ':!docs' ':!*.md'
    do: |
      agent: Registre a rota /scalar conforme §2 da stack — FastAPI: @app.get("/scalar", include_in_schema=False) retornando
      get_scalar_api_reference(openapi_url=app.openapi_url, title=..., layout=Layout.MODERN, theme=Theme.KEPLER,
      show_sidebar=True, persist_auth=False); Express/Hono/Nest/Fastify: apiReference({ url: '/openapi.json', theme: 'kepler',
      layout: 'modern' }) montado em /scalar; Laravel: rota + controller + view Blade. Suba a aplicação e confirme que
      GET /scalar responde 200.
    verify: "git grep -q --untracked -e '/scalar' -- ':!.agents' ':!docs' ':!*.md'"
    depends_on: [SCALAR-01]

  - id: SCALAR-03
    title: Contrato OpenAPI 3.1 exportado e versionado em docs/api/openapi.json por um alvo que funciona (§6, §8)
    when: |
      sh "$AI_GUIDES_RUNTIME/templates/detect_stack.sh" api && ! ( { grep -qs '^openapi:' Makefile || grep -qs '"openapi:export"' package.json; } && python3 -c "import json,sys; d=json.load(open('docs/api/openapi.json')); sys.exit(0 if str(d.get('openapi','')).startswith(('3.1', '3.2')) else 1)" )
    do: |
      agent: Não adivinhe o caminho de import nem o PYTHONPATH: descubra o comando que funciona antes de escrever o alvo.
      FastAPI: parta de como o projeto sobe a app (comando do uvicorn/gunicorn no Makefile, Dockerfile, Procfile ou
      compose, com --app-dir e variáveis como PYTHONPATH) e teste as combinações até uma sair 0 — PYTHONPATH vazio, src ou
      .:src × módulo app.main, src.app.main ou o do comando real — sempre com o runner do projeto (uv run, poetry run ou o
      python do venv). Imports mistos (from app… e from src.app… no mesmo código) exigem os dois caminhos. Node: use o
      gerador que o projeto já tem. O alvo make openapi (ou script npm openapi:export) usa EXATAMENTE o comando que
      funcionou (mesmo runner, mesmas variáveis, mesmo módulo) para gravar docs/api/openapi.json (FastAPI:
      <runner> python -c "import json; from <módulo> import app; print(json.dumps(app.openapi(), ensure_ascii=False))").
      Garanta "openapi": "3.1.x" (ou "3.2.x" se o gerador suportar) e securitySchemes na raiz (§6.C). Rode o alvo e confirme exit 0 e o JSON gerado antes
      de concluir; o G6 roda o alvo de novo no smoke test. JSON exportado à mão sem alvo que o regenere não conta.
    verify: |
      { grep -qs '^openapi:' Makefile || grep -qs '"openapi:export"' package.json; } && python3 -c "import json,sys; d=json.load(open('docs/api/openapi.json')); sys.exit(0 if str(d.get('openapi','')).startswith(('3.1', '3.2')) else 1)"
    optional: true

  - id: SCALAR-04
    title: CI bloqueando breaking changes com oasdiff (§8)
    when: |
      sh "$AI_GUIDES_RUNTIME/templates/detect_stack.sh" api && test -d .github/workflows && ! test -f .github/workflows/openapi-diff.yml
    do: |
      mkdir -p .github/workflows
      cp "$AI_GUIDES_RUNTIME/templates/integrations/openapi-diff.yml" .github/workflows/openapi-diff.yml
    verify: "grep -q 'oasdiff/oasdiff-action/breaking@' .github/workflows/openapi-diff.yml"
    depends_on: [SCALAR-03]
    optional: true

  - id: SCALAR-05
    title: Regra sob demanda de DX de API (§6-7) em .agents/rules/scalar-openapi.md
    when: "! test -f .agents/rules/scalar-openapi.md"
    do: |
      mkdir -p .agents/rules
      awk 'NR==1&&/^---$/{fm=1;print;next} fm&&/^---$/{fm=0} fm&&/^(paths|globs): \[/{next} {print}' "$AI_GUIDES_RUNTIME/templates/rules/scalar-openapi.md" > .agents/rules/scalar-openapi.md
    update: |
      if test -f .agents/rules/scalar-openapi.md && grep -q '<!-- Fonte canônica:' .agents/rules/scalar-openapi.md && { grep -q '^\(paths\|globs\): \[' .agents/rules/scalar-openapi.md || ! grep -q '^paths:' .agents/rules/scalar-openapi.md; }; then
        awk 'NR==1&&/^---$/{fm=1;print;next} fm&&/^---$/{fm=0} fm&&/^(paths|globs): \[/{next} {print}' "$AI_GUIDES_RUNTIME/templates/rules/scalar-openapi.md" > .agents/rules/scalar-openapi.md
      fi
      if test -f .claude/rules/scalar-openapi.md && grep -q '<!-- Fonte canônica:' .claude/rules/scalar-openapi.md && ! grep -q '^paths:' .claude/rules/scalar-openapi.md; then
        cp "$AI_GUIDES_RUNTIME/templates/rules/scalar-openapi.md" .claude/rules/scalar-openapi.md
      fi
    verify: "grep -q 'Rota canônica' .agents/rules/scalar-openapi.md && ! grep -q '^\\(paths\\|globs\\): \\[' .agents/rules/scalar-openapi.md"

  - id: SCALAR-06
    title: AGENTS.md referencia o guia
    when: "! grep -q 'guia-scalar-openapi-dx' AGENTS.md 2>/dev/null"
    do: |
      agent: Acrescente ao AGENTS.md, na seção de guias normativos, a linha:
      "- **DX de API (Scalar/OpenAPI 3.1):** Siga `.agents/ai-guides/guides/integrations/guia-scalar-openapi-dx.md` — rota `/scalar` oficial, spec fiel com erros tipados e `securitySchemes`, `docs/api/openapi.json` versionado e CI `openapi-diff` (regra em `.agents/rules/scalar-openapi.md`)." Se a linha da categoria já existir, complete-a com este guia em vez de duplicá-la.
      Se AGENTS.md não existir, aplique antes o guia harness-commit-memoria.
    verify: "grep -q 'guia-scalar-openapi-dx' AGENTS.md"
```

---

## 📚 Fundamentos

### 1. Visão Geral e Arquitetura de Distribuição

O ecossistema Scalar disponibiliza documentação interativa com interface moderna de dois painéis, gerador de snippets em dezenas de linguagens, console de testes integrado (Playground HTTP) e busca ultrarrapida.

A adoção corporativa estabelece tres canais oficiais e homologados de distribuição, todos publicos e auditáveis:

1. **Registro npm Público:**
   - `@scalar/api-reference` (núcleo de renderização universal para browsers e SPAs).
   - `@scalar/express-api-reference` (middleware para aplicações Express / Node.js).
   - `@scalar/hono-api-reference` (middleware leve para Hono / Cloudflare Workers / Node.js).
2. **Registro Python PyPI Oficial:**
   - `scalar-fastapi` (extensão tipada oficial para FastAPI, gerando páginas autocontidas com suporte a temas, enums e múltiplas fontes OpenAPI).
3. **Rede de Distribuição Estática Oficial (CDN):**
   - `https://cdn.jsdelivr.net/npm/@scalar/api-reference` (bundle JavaScript e folha de estilos CSS para serviços legados, arquiteturas monolíticas baseadas em templates de servidor como Laravel Blade, Django Templates, ou páginas HTML estáticas).

---

### 2. Inicialização em Projetos Backend (APIs)

#### A. FastAPI (Python)

A integração recomendada utiliza o pacote oficial `scalar-fastapi`, instalado via PyPI.

##### 1. Instalação

```bash
pip install scalar-fastapi
# ou com gerenciador uv:
uv add scalar-fastapi
```

##### 2. Configuração da Rota Canônica (`/scalar`)

Configure a rota de documentação com `include_in_schema=False` para não poluir o próprio documento OpenAPI exportado:

```python
from fastapi import FastAPI
from scalar_fastapi import Layout, Theme, get_scalar_api_reference

app = FastAPI(
    title="Servico de Pagamentos e Transacoes",
    version="1.0.0",
    description="API corporativa de processamento de pagamentos e liquidacao financeira.",
    openapi_url="/openapi.json",
)


@app.get("/scalar", include_in_schema=False)
async def scalar_docs():
    return get_scalar_api_reference(
        openapi_url=app.openapi_url,
        title=f"{app.title} - Referencia de API",
        layout=Layout.MODERN,
        theme=Theme.KEPLER,
        show_sidebar=True,
        persist_auth=False,  # True só em dev/staging com tokens de sandbox (grava no localStorage)
        # Zero-Cloud (Zero-Trust): requisições diretas por padrão.
        # Se necessário contornar CORS em ambiente local de dev, aponte para proxy corporativo interno.
        scalar_proxy_url=None,
    )
```

##### 3. Suporte a Múltiplas APIs em um Único Painel

Quando o serviço disponibiliza diferentes versões ou contextos de acesso (por exemplo, API de Parceiros e API Administrativa), utilize o parâmetro `sources`:

```python
from fastapi import FastAPI
from scalar_fastapi import OpenAPISource, get_scalar_api_reference

app = FastAPI(title="Gateway de Servicos")


@app.get("/scalar", include_in_schema=False)
async def scalar_multi_spec():
    return get_scalar_api_reference(
        sources=[
            OpenAPISource(title="API Publica v1", url="/v1/openapi.json", default=True),
            OpenAPISource(title="API Administrativa Interna", url="/admin/openapi.json"),
        ],
        title="Catalogo Central de Servicos",
        theme=Theme.KEPLER,
    )
```

---

#### B. Express (Node.js / TypeScript)

Para serviços em Node.js com Express, utilize o pacote oficial `@scalar/express-api-reference`:

##### 1. Instalação

```bash
npm install @scalar/express-api-reference
# ou via pnpm:
pnpm add @scalar/express-api-reference
```

##### 2. Configuração do Middleware

```typescript
import express from 'express';
import { apiReference } from '@scalar/express-api-reference';

const app = express();

// Rota que expoe a especificacao OpenAPI em JSON
app.get('/openapi.json', (req, res) => {
  res.sendFile('/caminho/para/openapi.json', { root: '.' });
});

// Rota interativa do Scalar
app.use(
  '/scalar',
  apiReference({
    url: '/openapi.json',
    theme: 'kepler',
    layout: 'modern',
    showSidebar: true,
  })
);

app.listen(3000, () => {
  console.log('Servidor em execucao: http://localhost:3000/scalar');
});
```

---

#### C. Hono (TypeScript / Edge / Node.js)

Para arquiteturas ultra-leves ou edge runtimes, utilize `@scalar/hono-api-reference`:

##### 1. Instalação

```bash
npm install @scalar/hono-api-reference
```

##### 2. Configuração

```typescript
import { Hono } from 'hono';
import { Scalar } from '@scalar/hono-api-reference';

const app = new Hono();

// Documentacao interativa servida diretamente
app.get(
  '/scalar',
  Scalar({
    theme: 'kepler',
    layout: 'modern',
    url: '/openapi.json',
  })
);

export default app;
```

---

#### D. PHP / Laravel (Template de Servidor)

Em projetos Laravel, a especificação OpenAPI pode ser gerada via ferramentas canônicas como Scramble ou Scribe. O Scalar é renderizado por meio de uma view Blade modular utilizando o script standalone oficial via CDN.

##### 1. Rota no Laravel (`routes/web.php`)

```php
use App\Http\Controllers\ScalarDocsController;
use Illuminate\Support\Facades\Route;

Route::get('/scalar', [ScalarDocsController::class, 'index'])
    ->name('scalar.docs');
```

##### 2. Controller Dedicado (`app/Http/Controllers/ScalarDocsController.php`)

```php
namespace App\Http\Controllers;

use Illuminate\Contracts\View\View;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\App;

class ScalarDocsController extends Controller
{
    public function index(Request $request): View
    {
        if (App::environment('production') && !config('services.scalar.allow_prod', false)) {
            abort(403, 'Acesso restrito em ambiente de producao.');
        }

        return view('scalar.index', [
            'title' => config('app.name') . ' - Documentacao OpenAPI',
            'specUrl' => url(config('scramble.api_path', '/docs/api.json')),
            'proxyUrl' => null, // Zero-Cloud: sem proxy externo por padrão
            'theme' => 'kepler',
            'layout' => 'modern',
        ]);
    }
}
```

##### 3. View Blade (`resources/views/scalar/index.blade.php`)

```blade
<!doctype html>
<html lang="pt-BR">
<head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <title>{{ $title }}</title>
    <style>
        body {
            margin: 0;
            padding: 0;
            height: 100vh;
            width: 100vw;
            overflow: hidden;
        }
    </style>
</head>
<body>
    <div id="app"></div>

    <!-- Versão fixada + SRI: a URL sem versão serve sempre o "latest" do npm (código de terceiros mutável). -->
    <script src="https://cdn.jsdelivr.net/npm/@scalar/api-reference@1.87.0/dist/browser/standalone.js"
            integrity="sha384-+sgZYb2eSTs2GLw3iFI0qYbCoogQntMNTpDj7r+JdL53zyrzVGjlh2zhF9SPmc7M"
            crossorigin="anonymous"></script>
    <!-- Nonce por requisição (Vite::useCspNonce() no middleware): https://laravel.com/docs/vite#content-security-policy-csp-nonce -->
    <script nonce="{{ Vite::cspNonce() }}">
        Scalar.createApiReference('#app', {
            // @json (Js::from) gera literal JS escapado; '{{ }}' usa escape HTML, inseguro dentro de <script>
            // Fonte: https://laravel.com/docs/12.x/blade (acesso em 2026-12-07)
            url: @json($specUrl),
            title: @json($title),
            layout: @json($layout),
            theme: @json($theme),
            showSidebar: true,
            persistAuth: false,
            @if ($proxyUrl) proxyUrl: @json($proxyUrl), @endif
        });
    </script>
</body>
</html>
```

---

### 3. Integração em Aplicações Frontend (SPAs & Portais Web)

#### A. Vanilla / TypeScript / Universal

Em qualquer aplicação JavaScript, instale o pacote oficial `@scalar/api-reference`:

```bash
npm install @scalar/api-reference
```

Inicialize o componente acoplado a qualquer elemento HTML da arvore DOM:

```typescript
import { createApiReference } from '@scalar/api-reference';
import '@scalar/api-reference/style.css';

const container = document.getElementById('api-docs-container');

if (container) {
  createApiReference(container, {
    url: 'https://api.empresa.com/openapi.json',
    theme: 'kepler',
    layout: 'modern',
    showSidebar: true,
    persistAuth: false, // true só em dev/staging com tokens de sandbox
  });
}
```

---

#### B. Angular (Standalone Component)

Em aplicações Angular modernas (v17+ com standalone components), encapsule o Scalar em um componente isolado utilizando `AfterViewInit`, `ElementRef` e `ViewEncapsulation.None` para correta aplicação dos estilos globais do tema:

```typescript
import {
  Component,
  ElementRef,
  AfterViewInit,
  ViewChild,
  ViewEncapsulation,
} from '@angular/core';
import { createApiReference } from '@scalar/api-reference';
import '@scalar/api-reference/style.css';

@Component({
  selector: 'app-scalar-docs',
  standalone: true,
  template: `
    <div #scalarContainer class="scalar-host-wrapper"></div>
  `,
  styles: [`
    .scalar-host-wrapper {
      width: 100%;
      height: 100vh;
      overflow-y: auto;
    }
  `],
  encapsulation: ViewEncapsulation.None,
})
export class ScalarDocsComponent implements AfterViewInit {
  @ViewChild('scalarContainer', { static: true })
  scalarContainer!: ElementRef<HTMLDivElement>;

  ngAfterViewInit(): void {
    if (this.scalarContainer?.nativeElement) {
      createApiReference(this.scalarContainer.nativeElement, {
        url: '/openapi.json',
        theme: 'kepler',
        layout: 'modern',
        showSidebar: true,
        persistAuth: false, // true só em dev/staging com tokens de sandbox
      });
    }
  }
}
```

---

#### C. React / Next.js

Para aplicações React, renderize o container em um `useEffect`:

```tsx
import React, { useEffect, useRef } from 'react';
import { createApiReference } from '@scalar/api-reference';
import '@scalar/api-reference/style.css';

interface ApiReferenceProps {
  specUrl: string;
}

export const ApiDocsViewer: React.FC<ApiReferenceProps> = ({ specUrl }) => {
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (containerRef.current) {
      createApiReference(containerRef.current, {
        url: specUrl,
        theme: 'kepler',
        layout: 'modern',
        showSidebar: true,
        persistAuth: false, // true só em dev/staging com tokens de sandbox
      });
    }
  }, [specUrl]);

  return <div ref={containerRef} style={{ width: '100%', height: '100vh' }} />;
};
```

---

### 4. Distribuição Estática Agnóstica via CDN Oficial

Para portais de documentação desacoplados ou serviços sem runtime Node/Python no frontend, utilize o bundle standalone oficial servido via jsdelivr:

```html
<!doctype html>
<html lang="pt-BR">
<head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <title>Referencia de API Corporativa</title>
    <style>
        body {
            margin: 0;
            padding: 0;
            height: 100vh;
            width: 100vw;
            overflow: hidden;
        }
    </style>
</head>
<body>
    <div id="scalar-app"></div>

    <!-- Bundle oficial da suite Scalar -->
    <!-- Versão fixada + SRI: a URL sem versão serve sempre o "latest" do npm (código de terceiros mutável). -->
    <script src="https://cdn.jsdelivr.net/npm/@scalar/api-reference@1.87.0/dist/browser/standalone.js"
            integrity="sha384-+sgZYb2eSTs2GLw3iFI0qYbCoogQntMNTpDj7r+JdL53zyrzVGjlh2zhF9SPmc7M"
            crossorigin="anonymous"></script>
    <!-- HTML estático não tem nonce por requisição: libere este script na CSP pelo hash ('sha256-<hash do conteúdo>') ou mova-o para um .js servido de 'self'. -->
    <script>
        Scalar.createApiReference('#scalar-app', {
            url: '/openapi.json',
            layout: 'modern',
            theme: 'kepler',
            showSidebar: true,
            persistAuth: false,
            // Zero-Cloud: sem proxyUrl (requisições diretas). O Agent (chat de IA) envia o documento
            // OpenAPI à Scalar na primeira mensagem; desligue-o salvo aprovação explícita.
            // Fonte: https://scalar.com/products/api-references/configuration (acesso em 2026-12-07)
            agent: { disabled: true },
        });
    </script>
</body>
</html>
```

---

### 5. Matriz de Parâmetros e Configurações Homologadas

A tabela abaixo sintetiza os parâmetros suportados no núcleo JS (`@scalar/api-reference`) e mapeados para Python (`scalar-fastapi` em snake_case):

| Parâmetro JS | Parâmetro Python | Tipo | Valor Padrão | Finalidade |
| :--- | :--- | :--- | :--- | :--- |
| `url` | `openapi_url` | string | `undefined` | URL absoluta ou relativa do documento OpenAPI. |
| `content` | `content` | string / dict | `undefined` | Objeto ou string serializada da especificação JSON/YAML. |
| `sources` | `sources` | array | `[]` | Coleção de fontes OpenAPI para alternância de APIs. |
| `title` | `title` | string | `'Scalar'` | Titulo exibido na aba do navegador e no topo da doc. |
| `layout` | `layout` | Layout enum | `'modern'` | Estilo de layout: `modern` (dois painéis) ou `classic` (estilo Swagger). |
| `theme` | `theme` | Theme enum | `'default'` | Tema de cores: `default`, `kepler`, `mars`, `deepSpace`, `moon`, `purple`, `solarized`, `none`. |
| `darkMode` | `dark_mode` | boolean | `true` | Estado inicial do modo escuro. |
| `showSidebar` | `show_sidebar` | boolean | `true` | Exibe barra lateral com hierarquia de tags e endpoints. |
| `hideModels` | `hide_models` | boolean | `false` | Oculta a seção de esquemas de dados (Models / Schemas). |
| `hideSearch` | `hide_search` | boolean | `false` | Remove o campo de busca global. |
| `searchHotKey` | `search_hot_key` | string | `'k'` | Atalho para abertura da busca (Cmd+K / Ctrl+K). |
| `persistAuth` | `persist_auth` | boolean | `false` | Salva credenciais de autenticação de sandbox no localStorage do navegador. Mantenha `false` em produção; habilite apenas em dev/staging com tokens de sandbox. |
| `proxyUrl` | `scalar_proxy_url` | string | `undefined` | URL de proxy para intermediar requisições do console e mitigar bloqueios de CORS. |
| `overrides` | `overrides` | dict | `{}` | Injeção direta de propriedades avançadas de configuração no objeto JS final. |

#### Configuração do Cliente HTTP Padrão via `overrides`

Para padronizar qual linguagem/snippet de código é selecionado por padrão quando o desenvolvedor abre um endpoint, utilize a chave `defaultHttpClient`:

```python
get_scalar_api_reference(
    openapi_url=app.openapi_url,
    overrides={
        "defaultHttpClient": {
            "targetKey": "python",
            "clientKey": "httpx",
        }
    },
)
```

---

### 6. Boas Práticas de Especificação OpenAPI (DX First)

A interface do Scalar atua como um espelho da especificação formal. Para garantir a melhor experiência para engenheiros integradores:

#### A. Estruturação de Tags e Grupos de Rotas

As tags do OpenAPI determinam as seções da navegação lateral. Defina metadados claros para cada tag no nível raiz da especificação:

```python
tags_metadata = [
    {
        "name": "Autenticacao & Tokens",
        "description": "Emissao, renovacao e revogacao de tokens corporativos JWT.",
    },
    {
        "name": "Faturamento",
        "description": "Cobranca, split de pagamentos e consulta de faturas.",
    },
]

app = FastAPI(openapi_tags=tags_metadata)
```

#### B. Respostas Tipadas e Status Codes Canonicos

Evite documentar apenas o caso de sucesso (`200 OK`). Declare explicitamente todas as respostas de falha tratadas pela aplicação (`400 Bad Request`, `401 Unauthorized`, `403 Forbidden`, `404 Not Found`, `409 Conflict`, `422 Unprocessable Entity`):

- Cada status code deve conter um schema tipado de erro: em projetos novos ou sem padronização prévia, adote **por padrão a RFC 9457 (`ProblemDetails`, `application/problem+json`)**; em projetos existentes (especialmente os que utilizam a RFC 7807), sugira a evolução compatível para a RFC 9457 sem forcar quebra de consumidores ativos.
- Inclua exemplos reais (`examples`) para payloads de sucesso e falha, permitindo execução no playground com um clique.

#### C. Declaração de Segurança (Security Schemes)

Declare explicitamente esquemas de autenticação na raiz do OpenAPI e associe-os a **100% das operações** (rotas intencionalmente públicas e revisadas devem declarar `security: []` explicitamente para evitar omissão acidental):

```yaml
components:
  securitySchemes:
    BearerAuth:
      type: http
      scheme: bearer
      bearerFormat: JWT
      description: "Insira o token JWT corporativo emitido pelo Servico de Autenticacao."
security:
  - BearerAuth: []
```

#### D. Especificação de Webhooks Seguros no OpenAPI 3.1

No OpenAPI 3.1, notificações assíncronas enviadas pelo sistema para clientes externos são declaradas formalmente sob a chave raiz `webhooks:`. Toda integração de webhooks corporativos deve implementar a seguinte blindagem criptográfica:

Padrão adotado: **Standard Webhooks** (fonte: https://github.com/standard-webhooks/standard-webhooks/blob/main/spec/standard-webhooks.md, acesso em 2026-12-06).

1. **Assinatura HMAC-SHA256 sobre id, timestamp e corpo:** O emissor envia `webhook-id`, `webhook-timestamp` (epoch UTC em segundos) e `webhook-signature: v1,<base64(HMAC-SHA256)>`. O conteúdo assinado é `{webhook-id}.{webhook-timestamp}.{corpo-bruto}` com segredo compartilhado; assinar só o corpo permite reenviar uma requisição capturada com timestamp novo. O consumidor recalcula sobre os bytes exatos recebidos e compara **em tempo constante** (`hmac.compare_digest` em Python, `crypto.timingSafeEqual` em Node.js), nunca com `==`.
2. **Janela de Tolerância Anti-Replay de 300 Segundos:** Como o timestamp está dentro da assinatura, o consumidor valida obrigatoriamente se:
   $$|\text{now}() - \text{webhook-timestamp}| \le 300\text{ segundos}$$
   Requisições fora da janela de 5 minutos ou com assinatura inválida são descartadas com `HTTP 400 Bad Request`, neutralizando ataques de repetição (*Replay Attacks*) de pacotes interceptados.
3. **Idempotência por Identificador de Evento:** O `webhook-id` identifica atomicamente a ocorrência e se mantém igual nas retentativas. O consumidor armazena o ID com TTL (maior que a janela de tolerância) no Redis para prevenir processamento duplicado em caso de retentativas automáticas da rede.

---

### 7. Ambientes, Segurança e Política de Segurança de Conteúdo (CSP)

#### A. Diferenciação por Ambiente

1. **Desenvolvimento / Staging:**
   - Acesso liberado para desenvolvedores e integradores.
   - Ferramentas de inspeção e documentação habilitadas.
2. **Produção:**
   - **APIs internas/corporativas (RH, financeiro, admin, backoffice):** restrinja obrigatoriamente `/openapi.json`, `/docs`, `/redoc` e `/scalar` à rede corporativa/VPN ou atrás de middleware de autenticação — nunca exponha o mapa de rotas internas anonimamente na internet.
   - **APIs públicas:** caso a documentação seja pública, revise previamente cada endpoint para garantir que não haja rotas administrativas ou operações sem `security` declarada.
   - Oculte painéis de depuração interna (`show_developer_tools="never"`).
   - Não inclua segredos ou tokens sensíveis em exemplos padrão de autenticação.

#### B. Content Security Policy (CSP)

Ao habilitar cabeçalhos rigorosos de CSP na aplicação que serve a documentação:

1. **`script-src`:**
   - Permita a origem oficial caso utilize o bundle da CDN, sem `'unsafe-inline'`: o `<script>` inline de configuração recebe um `nonce` aleatório gerado por requisição (`<script nonce="...">`):
     `script-src 'self' 'nonce-<valor-por-requisição>' https://cdn.jsdelivr.net;`
   - Fixe a versão do bundle e declare `integrity` (SRI) + `crossorigin="anonymous"`; ao atualizar a versão, recalcule o hash: `curl -sL <url-do-bundle> | openssl dgst -sha384 -binary | openssl base64 -A` (versão 1.87.0 e hash conferidos em https://www.jsdelivr.com/package/npm/@scalar/api-reference em 2026-12-06).
2. **`connect-src`:**
   - No modelo Zero-Cloud / Zero-Trust corporativo, chamadas externas para `proxy.scalar.com` ou `api.scalar.com` devem ser evitadas.
   - Para requisições do playground, mantenha `'self'` ou aponte para um proxy interno institucional.
   - Caso utilize o assistente de IA com Google Gemini, permita o endpoint oficial do Google:
     `connect-src 'self' blob: data: https://generativelanguage.googleapis.com;`
3. **`style-src` e `font-src`:**
   - `style-src 'self' 'unsafe-inline' https://cdn.jsdelivr.net;`
   - `font-src 'self' data: https://cdn.jsdelivr.net;`

---

### 8. Prevenção de Breaking Changes em CI/CD (oasdiff)

Para proteger clientes consumidores contra quebras inadvertidas de contrato durante pull requests, use o **oasdiff** pela action oficial `oasdiff/oasdiff-action/breaking`, fixada por SHA (`templates/integrations/openapi-diff.yml`, versão v0.2.4, que usa o oasdiff v1.42.0). O pacote de diff que o guia citava antes (da suíte Scalar) não existe no registro npm (E404, verificado em 2026-12-07), por isso não é usado. O oasdiff não pertence à suíte @scalar: é exceção controlada à regra de pacotes oficiais da §1.

Verificação local (mesma ferramenta do CI):

```bash
oasdiff breaking openapi.base.json docs/api/openapi.json --fail-on ERR
```

O comando sai com código 1 apenas quando há breaking change de severidade `ERR` (por exemplo, endpoint removido sem deprecação).

Regras do workflow:

- `review: 'false'`: a action envia a comparação para oasdiff.com por padrão; desligue o envio para não tirar a spec do CI (Zero-Cloud, LGPD).
- A spec base vem de `git show` com `BASE_REF` em `env:`, sem interpolar `${{ }}` dentro de `run:`.
- `persist-credentials: false` no checkout e `permissions: contents: read`.
- Ao atualizar a action, troque o SHA e o comentário `# vX.Y.Z` juntos e confira o `action.yml` da tag.

---

### 9. Governança do Guia

- **Mantenedor:** Comitê Corporativo de Arquitetura & Engenharia de Software
- **Ciclo de Revisão:** Semestral ou mediante atualização maior de versão da suíte Scalar
- **Conformidade:** Auditoria de zero acoplamento a forks pessoais e credenciais privadas
