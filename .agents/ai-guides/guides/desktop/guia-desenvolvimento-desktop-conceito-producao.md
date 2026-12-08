# 🖥️ Guia Mestre: Desenvolvimento Desktop — Do Conceito à Produção

<div align="center">

[![Padrão](https://img.shields.io/badge/Padrão-Electron%2043–45%20%7C%20Chromium%20Sandbox-3B82F6?style=for-the-badge)](../../README.md)
[![Status](https://img.shields.io/badge/Status-Normativo%20Corporativo-10B981?style=for-the-badge)](../../README.md)
[![Plataformas](https://img.shields.io/badge/Plataformas-macOS%20%7C%20Windows%20%7C%20Linux-6366F1?style=for-the-badge)](../../README.md)

<p align="center">
  <b>Manual canônico e arquitetural para engenharia de software desktop com Electron, Tauri 2 e ecossistema multiplataforma moderno.</b>
</p>

</div>

> **Versão do Electron:** o time do Electron suporta apenas as 3 últimas linhas estáveis (43, 44 e 45 em dez/2026); migre um major por vez. Fonte: [Electron Releases Timeline](https://www.electronjs.org/docs/latest/tutorial/electron-timelines) (acesso em 2026-12-07).

---

```yaml heuristics
guide: desenvolvimento-desktop
version: 4
requires: [padrao-criacao-adrs]
heuristics:
  - id: DSK-01
    title: Checklist de engenharia desktop em .agents/rules/desenvolvimento-desktop.md
    when: 'sh "$AI_GUIDES_RUNTIME/templates/detect_stack.sh" desktop && ! test -f .agents/rules/desenvolvimento-desktop.md'
    do: |
      mkdir -p .agents/rules
      awk 'NR==1&&/^---$/{fm=1;print;next} fm&&/^---$/{fm=0} fm&&/^(paths|globs): \[/{next} {print}' "$AI_GUIDES_RUNTIME/templates/rules/desenvolvimento-desktop.md" > .agents/rules/desenvolvimento-desktop.md
    update: |
      if test -f .agents/rules/desenvolvimento-desktop.md && grep -q '<!-- Fonte canônica:' .agents/rules/desenvolvimento-desktop.md && { grep -q '^\(paths\|globs\): \[' .agents/rules/desenvolvimento-desktop.md || ! grep -q '^paths:' .agents/rules/desenvolvimento-desktop.md; }; then
        awk 'NR==1&&/^---$/{fm=1;print;next} fm&&/^---$/{fm=0} fm&&/^(paths|globs): \[/{next} {print}' "$AI_GUIDES_RUNTIME/templates/rules/desenvolvimento-desktop.md" > .agents/rules/desenvolvimento-desktop.md
      fi
      if test -f .claude/rules/desenvolvimento-desktop.md && grep -q '<!-- Fonte canônica:' .claude/rules/desenvolvimento-desktop.md && ! grep -q '^paths:' .claude/rules/desenvolvimento-desktop.md; then
        cp "$AI_GUIDES_RUNTIME/templates/rules/desenvolvimento-desktop.md" .claude/rules/desenvolvimento-desktop.md
      fi
    verify: "grep -q 'Checklist Canônico de Engenharia Desktop' .agents/rules/desenvolvimento-desktop.md && ! grep -q '^\\(paths\\|globs\\): \\[' .agents/rules/desenvolvimento-desktop.md"

  - id: DSK-02
    title: Blindagem de segurança Electron (nodeIntegration, contextIsolation, sandbox e webviewTag seguros)
    when: |
      sh "$AI_GUIDES_RUNTIME/templates/detect_stack.sh" desktop && git grep -q --untracked -iE "(nodeIntegration[[:space:]]*:[[:space:]]*true|contextIsolation[[:space:]]*:[[:space:]]*false|sandbox[[:space:]]*:[[:space:]]*false|webviewTag[[:space:]]*:[[:space:]]*true)" -- '*.ts' '*.js' '*.tsx' '*.jsx' ':(exclude,glob)**/test*/**' ':(exclude,glob)**/__tests__/**' ':(exclude,glob)**/*test*' ':!.agents' ':!docs'
    do: "agent: No webPreferences de toda BrowserWindow, declare nodeIntegration: false, contextIsolation: true, sandbox: true e webviewTag: false, expondo APIs apenas via preload/contextBridge."
    verify: |
      ! sh "$AI_GUIDES_RUNTIME/templates/detect_stack.sh" desktop || ! git grep -q --untracked -iE "(nodeIntegration[[:space:]]*:[[:space:]]*true|contextIsolation[[:space:]]*:[[:space:]]*false|sandbox[[:space:]]*:[[:space:]]*false|webviewTag[[:space:]]*:[[:space:]]*true)" -- '*.ts' '*.js' '*.tsx' '*.jsx' ':(exclude,glob)**/test*/**' ':(exclude,glob)**/__tests__/**' ':(exclude,glob)**/*test*' ':!.agents' ':!docs'

  - id: DSK-03
    title: Referência canônica do guia de desenvolvimento desktop no AGENTS.md
    when: 'sh "$AI_GUIDES_RUNTIME/templates/detect_stack.sh" desktop && ! grep -q ''desenvolvimento-desktop'' AGENTS.md'
    do: "agent: Adicione a referência ao guia-desenvolvimento-desktop-conceito-producao.md na seção de governança do AGENTS.md."
    verify: "grep -q 'desenvolvimento-desktop' AGENTS.md"
```

---

## 📚 Sumário Executivo

1. **Princípios Fundamentais da Engenharia Desktop**
2. **Arquitetura Multi-Processo (Main, Preload, Renderer, UtilityProcess)**
3. **Comunicação Inter-Processos (IPC) Tipada e Segura**
4. **Ciclo de Vida da Aplicação e das Janelas**
5. **Controle de Instância Única e Deep Linking**
6. **Tooling Moderno (electron-vite, TypeScript e Módulos Nativos)**
7. **Empacotamento e Distribuição com electron-builder**
8. **Checklist Canônico de Lançamento (Release Readiness)**

---

## 1. Princípios Fundamentais da Engenharia Desktop

Desenvolver para desktop impõe responsabilidades de sistema:

- **Residência Contínua:** Diferente de uma aba de navegador que fecha após a tarefa, o app desktop roda por dias ou semanas. Vazamentos acumulativos de memória degradam a máquina do usuário.
- **Isolamento de Privilégios (Mínimo Privilégio):** O código que renderiza a interface Web nunca deve ter permissões irrestritas de ler o disco ou disparar comandos de shell sem validação expressa do processo pai.
- **Respeito às Convenções Nativas:** Aplicações desktop corporativas devem parecer e se comportar como cidadãos nativos de primeira classe em cada sistema operacional (macOS, Windows e Linux), respeitando menus, atalhos de teclado, bandeja e temas visuais do sistema.

---

## 2. Arquitetura Multi-Processo

O Electron é estruturado na separação de processos herdada do Chromium:

```mermaid
graph TD
    OS([💻 Sistema Operacional]) <--> Main[⚙️ Main Process<br/>- Node.js Runtime<br/>- Janelas, Menus, Tray<br/>- Hardware & Lifecycle]

    Main <-->|MessageChannel / parentPort| Utility[🛠️ Utility Process<br/>- Tarefas pesadas<br/>- better-sqlite3<br/>- Criptografia / Parsing]

    Main <-->|IPC Seguro / contextBridge| Preload[🛡️ Preload Script<br/>- Ponte de isolamento<br/>- ContextIsolation<br/>- Expõe APIs validadas]

    Preload <-->|window.desktopAPI| Renderer[🎨 Renderer Process<br/>- Chromium DOM<br/>- React / Vue / UI<br/>- ZERO Node.js direto]
```

### 2.1 Responsabilidades por Processo:

1. **Main Process (`main.ts`):** Orquestrador central. Gerencia o ciclo de vida do aplicativo (`app`), cria janelas (`BrowserWindow`), monta menus nativos e trata eventos do SO. Deve permanecer leve para não travar o loop de eventos global.
2. **Utility Process (`utilityProcess`):** Introduzido para desacoplar tarefas computacionalmente intensivas (I/O em disco, compressão, sincronização pesada de rede, consultas síncronas a banco de dados). Possui acesso a Node.js, mas não possui janela associada, consumindo fração mínima de RAM.
3. **Preload Script (`preload.ts`):** O firewall da aplicação. Executa em um contexto intermediário com acesso ao `contextBridge` e métodos controlados de `ipcRenderer`.
4. **Renderer Process (`renderer/`):** A camada pura de apresentação visual (React, Vue, Svelte, Tailwind CSS). Operando sob sandbox estrito, desconhece APIs de sistema operacional.

---

## 3. Comunicação Inter-Processos (IPC) Tipada e Segura

### 3.1 Padrão Request-Response (Invoke / Handle)

Nunca exponha `ipcRenderer.send` de forma aberta no frontend. Utilize funções assíncronas tipadas através do `contextBridge`:

```typescript
// src/common/ipc-contracts.ts
export interface UserPreferences {
  theme: "light" | "dark" | "system";
  autoLaunch: boolean;
}

export interface DesktopAPI {
  getAppVersion: () => Promise<string>;
  loadPreferences: () => Promise<UserPreferences>;
  savePreferences: (prefs: UserPreferences) => Promise<{ success: boolean }>;
}
```

Implementação no **Preload Script**:

```typescript
// src/preload/index.ts
import { contextBridge, ipcRenderer } from "electron";
import type { DesktopAPI, UserPreferences } from "../common/ipc-contracts";

const api: DesktopAPI = {
  getAppVersion: () => ipcRenderer.invoke("app:get-version"),
  loadPreferences: () => ipcRenderer.invoke("settings:load"),
  savePreferences: (prefs: UserPreferences) => {
    // Checagem de conveniência (feedback rápido). NÃO é fronteira de confiança:
    // o Main Process revalida sender e payload.
    if (!prefs || typeof prefs.theme !== "string") {
      return Promise.reject(new Error("Payload de preferências inválido."));
    }
    return ipcRenderer.invoke("settings:save", prefs);
  },
};

contextBridge.exposeInMainWorld("desktopAPI", api);
```

Registro no **Main Process** — a fronteira de confiança real. Todo handler valida o remetente pela **origem** do frame (`event.senderFrame.origin`) contra uma allowlist e revalida o payload, pois um renderer comprometido pode chamar `ipcRenderer.invoke` sem passar pela checagem do preload (checklist "17. Validate the sender of all IPC messages": https://www.electronjs.org/docs/latest/tutorial/security, acesso em 2026-12-06):

```typescript
// src/main/ipc-handlers.ts
import { ipcMain, app, type IpcMainInvokeEvent } from "electron";
import type { UserPreferences } from "../common/ipc-contracts";

// Origem da UI empacotada (servida via protocol.handle em esquema customizado).
const APP_ORIGIN = "app://main";

function assertTrustedSender(event: IpcMainInvokeEvent): void {
  // Use a origem, não a URL: about:blank, blob: e documentos sandboxed não identificam quem os controla;
  // o frame pode ser null se já foi destruído.
  if (event.senderFrame?.origin !== APP_ORIGIN) {
    throw new Error("Remetente IPC não autorizado.");
  }
}

function isUserPreferences(value: unknown): value is UserPreferences {
  if (typeof value !== "object" || value === null) return false;
  const p = value as Record<string, unknown>;
  return ["light", "dark", "system"].includes(p.theme as string) && typeof p.autoLaunch === "boolean";
}

export function registerIPCHandlers(): void {
  ipcMain.handle("app:get-version", (event) => {
    assertTrustedSender(event);
    return app.getVersion();
  });

  ipcMain.handle("settings:load", async (event): Promise<UserPreferences> => {
    assertTrustedSender(event);
    // Busca no repositório / store local seguro
    return { theme: "system", autoLaunch: true };
  });

  ipcMain.handle("settings:save", async (event, prefs: unknown) => {
    assertTrustedSender(event);
    if (!isUserPreferences(prefs)) {
      throw new Error("Payload de preferências inválido.");
    }
    // Salvar em banco ou arquivo local com tratamento de erro
    return { success: true };
  });
}
```

### 3.2 Typed IPC no Tauri 2 com Specta ou TauRPC

Em aplicações desktop desenvolvidas com **Tauri 2**, a invocação manual `invoke('command_name', { payload })` baseada em strings mágicas e interfaces duplicadas no TypeScript introduz falhas sutis de serialização e desserialização entre Rust e o Frontend.

Adota-se o padrão **Typed IPC com Geração Automática de Contratos**:

1. **Definição de Tipos e Comandos no Rust (com Specta / TauRPC):**
   ```rust
   // src-tauri/src/commands.rs
   use specta::Type;
   use serde::{Serialize, Deserialize};

   #[derive(Serialize, Deserialize, Type)]
   pub struct AppConfig {
       pub theme: String,
       pub hardware_acceleration: bool,
   }

   #[tauri::command]
   #[specta::specta]
   pub fn get_config() -> AppConfig {
       AppConfig {
           theme: "system".into(),
           hardware_acceleration: true,
       }
   }
   ```

2. **Geração Contínua de Bindings TypeScript (`src/bindings.ts`):**
   O Specta exporta os tipos equivalentes durante o ciclo de build do Cargo, sincronizando contratos bidirecionais de forma determinística.
3. **Consumo Seguro no Frontend:**
   O frontend (React, Vue, Svelte) consome os comandos com tipagem estrita em tempo de compilação:
   ```typescript
   import { commands } from './bindings';

   const config = await commands.getConfig(); // 100% tipado com autocomplete!
   ```
   Qualquer alteração de campo ou tipo na estrutura Rust quebra imediatamente a compilação do TypeScript no CI, impedindo bugs de incompatibilidade em produção.
4. **Capabilities e Permissions (fronteira de segurança):**
   Tipagem não é autorização. Conceda a cada janela (por *label*, não título) só as permissões necessárias em `src-tauri/capabilities/*.json`; por padrão, os comandos do app ficam acessíveis a todas as janelas — restrinja com `AppManifest::commands` no `build.rs`. A API só é exposta a origens remotas se declaradas em `"remote": { "urls": [...] }`. Fonte: https://v2.tauri.app/security/capabilities/ (acesso em 2026-12-07).
   ```json
   {
     "$schema": "../gen/schemas/desktop-schema.json",
     "identifier": "main-capability",
     "windows": ["main"],
     "permissions": ["core:default"]
   }
   ```

---

## 4. Ciclo de Vida da Aplicação e das Janelas

### 4.1 Inicialização em Fases e Eliminação de White Flash

O surgimento de tela branca ("white flash") ocorre quando o Chromium exibe a janela antes de compilar o primeiro frame da interface. A inicialização canônica resolve isso:

```typescript
// src/main/window.ts
import { BrowserWindow, shell } from "electron";
import path from "path";

const EXTERNAL_HOSTS = new Set(["docs.empresa.com", "suporte.empresa.com"]);

export function createMainWindow(): BrowserWindow {
  const mainWindow = new BrowserWindow({
    width: 1200,
    height: 800,
    show: false, // 1. Inicia oculta
    backgroundColor: "#111827", // 2. Cor de fundo combinando com o tema escuro
    webPreferences: {
      preload: path.join(__dirname, "../preload/index.js"),
      sandbox: true,
      contextIsolation: true,
      nodeIntegration: false,
    },
  });

  // 3. Exibe somente quando o primeiro frame for renderizado
  mainWindow.once("ready-to-show", () => {
    mainWindow.show();
  });

  // 4. Nega novas janelas; só repassa ao navegador do SO HTTPS de hosts da allowlist
  //    (nunca shell.openExternal com conteúdo não confiável — ver guia de segurança desktop, §6)
  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    const parsed = URL.canParse(url) ? new URL(url) : null;
    if (parsed?.protocol === "https:" && EXTERNAL_HOSTS.has(parsed.hostname)) {
      void shell.openExternal(parsed.href); // Abre no navegador padrão do SO
    }
    return { action: "deny" };
  });

  return mainWindow;
}
```

### 4.2 Gerenciamento de Fechamento por Plataforma (macOS vs Windows/Linux)

No macOS, aplicações residem no Dock mesmo após todas as janelas serem fechadas. No Windows e Linux, fechar a última janela geralmente encerra o processo:

```typescript
// src/main/index.ts
import { app, BrowserWindow } from "electron";
import { createMainWindow } from "./window";

let mainWindow: BrowserWindow | null = null;

app.whenReady().then(() => {
  mainWindow = createMainWindow();

  app.on("activate", () => {
    // macOS: reabre a janela se clicada no dock e nenhuma janela estiver aberta
    if (BrowserWindow.getAllWindows().length === 0) {
      mainWindow = createMainWindow();
    }
  });
});

app.on("window-all-closed", () => {
  // Encerra imediatamente no Windows e Linux; mantém vivo no macOS
  if (process.platform !== "darwin") {
    app.quit();
  }
});
```

---

## 5. Controle de Instância Única e Deep Linking

### 5.1 Bloqueio de Múltiplas Instâncias (`requestSingleInstanceLock`)

Fonte da API (`second-instance`, `open-url`, `setAsDefaultProtocolClient`): [electronjs.org/docs/latest/api/app](https://www.electronjs.org/docs/latest/api/app) (acesso em 2026-12-07).

Evita corrupção de arquivos de banco SQLite causados por duas instâncias do app escrevendo no mesmo diretório de dados:

```typescript
// src/main/single-instance.ts
import { app, type BrowserWindow } from "electron";
import { sanitizeDeepLink } from "./deep-link"; // guia de segurança desktop, §7

type DeepLink = NonNullable<ReturnType<typeof sanitizeDeepLink>>;

// Chame antes de `app.whenReady()`: no macOS, o `open-url` que abriu o app chega cedo.
export function setupSingleInstance(
  getMainWindow: () => BrowserWindow | null,
  onDeepLink: (link: DeepLink) => void,
): boolean {
  const hasLock = app.requestSingleInstanceLock();

  if (!hasLock) {
    app.quit();
    return false;
  }

  // Deep link é entrada não confiável: só segue adiante se passar no allowlist
  const handle = (rawUrl?: string) => {
    const link = rawUrl ? sanitizeDeepLink(rawUrl) : null;
    if (link) onDeepLink(link);
  };

  // Windows/Linux: a URL chega como argumento da segunda instância
  app.on("second-instance", (_event, commandLine) => {
    const win = getMainWindow();
    if (win) {
      if (win.isMinimized()) win.restore();
      win.focus(); // checklist: foco na janela existente
    }
    handle(commandLine.find((arg) => arg.startsWith("meuapp://")));
  });

  // macOS: a URL chega pelo evento open-url (exige CFBundleURLTypes no Info.plist)
  app.on("open-url", (_event, url) => handle(url));

  app.setAsDefaultProtocolClient("meuapp");
  return true;
}
```

---

## 6. Tooling Moderno: electron-vite & TypeScript

A configuração padrão recomendada adota **`electron-vite`**, que provê build ultra-rápido para os 3 alvos (`main`, `preload`, `renderer`):

```typescript
// electron.vite.config.ts
import { defineConfig, externalizeDepsPlugin } from "electron-vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  main: {
    plugins: [externalizeDepsPlugin()],
  },
  preload: {
    plugins: [externalizeDepsPlugin()],
  },
  renderer: {
    plugins: [react()],
  },
});
```

---

## 7. Empacotamento e Distribuição com electron-builder

### 7.1 Configuração Canônica (`electron-builder.yml`)

```yaml
appId: com.empresa.desktopapp
productName: DesktopApp
directories:
  output: dist
  buildResources: build

files:
  - out/**/*
  - package.json

mac:
  category: public.app-category.productivity
  target:
    - target: dmg
      arch: [x64, arm64, universal]
  hardenedRuntime: true
  gatekeeperAssess: false
  entitlements: build/entitlements.mac.plist
  entitlementsInherit: build/entitlements.mac.plist

win:
  target:
    - target: nsis
      arch: [x64]

linux:
  target:
    - target: AppImage
    - target: deb
  category: Utility

nsis:
  oneClick: false
  allowToChangeInstallationDirectory: true
  createDesktopShortcut: always
```

---

## 8. Checklist Canônico de Lançamento (Release Readiness)

| Item                | Verificação                                                                  | Status |
| :------------------ | :--------------------------------------------------------------------------- | :----: |
| **Segurança**       | `nodeIntegration: false`, `contextIsolation: true` e `sandbox: true` ativos. |  [ ]   |
| **CSP**             | Content Security Policy declarada impedindo scripts inline e `eval()`.       |  [ ]   |
| **Navegação**       | `setWindowOpenHandler` bloqueia links externos não autorizados.              |  [ ]   |
| **Fuses**           | `@electron/fuses`: `RunAsNode` e `EnableNodeCliInspectArguments` desligados; `EnableEmbeddedAsarIntegrityValidation` e `OnlyLoadAppFromAsar` ligados ([docs](https://www.electronjs.org/docs/latest/tutorial/fuses), acesso em 2026-12-07). |  [ ]   |
| **Inicialização**   | Janela oculta com `show: false` até o evento `ready-to-show`.                |  [ ]   |
| **Instância Única** | `requestSingleInstanceLock()` ativo com foco na janela existente.            |  [ ]   |
| **macOS**           | Binários assinados com Apple Developer ID e notarizados via `notarytool`.    |  [ ]   |
| **Windows**         | `app.setAppUserModelId()` definido para notificações estáveis.               |  [ ]   |
| **Linux**           | Ícones empacotados em múltiplos tamanhos para AppImage e pacotes `.deb`.     |  [ ]   |
