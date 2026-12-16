#!/usr/bin/env node
/**
 * Terminal Browser v2.0 - Launcher Resiliente com Detecção Dual-Harness (OpenClaude + Antigravity)
 * Suporte a Kitty Graphics Protocol, WezTerm, fallbacks TUI em cascata e verificação de sockets.
 */

import { execFileSync, spawn } from 'node:child_process';
import { platform } from 'node:os';
import net from 'node:net';

const c = {
  reset: '\x1b[0m',
  bold: '\x1b[1m',
  green: '\x1b[32m',
  cyan: '\x1b[36m',
  yellow: '\x1b[33m',
  red: '\x1b[31m',
  gray: '\x1b[90m',
  bgBlue: '\x1b[44m\x1b[37m',
  bgMagenta: '\x1b[45m\x1b[37m',
};

const MAX_URL_LENGTH = 2048;

function hasCommand(cmd) {
  try {
    const whichCmd = platform() === 'win32' ? 'where' : 'which';
    execFileSync(whichCmd, [cmd], { stdio: 'ignore' });
    return true;
  } catch {
    return false;
  }
}

/**
 * Sanitiza a URL de entrada bloqueando esquemas maliciosos e limitando tamanho.
 */
export function sanitizeUrl(raw) {
  let rawUrl = (raw || 'http://localhost:3000').trim();

  if (rawUrl.length > MAX_URL_LENGTH) {
    console.warn(`${c.yellow}⚠️ URL excede tamanho máximo permitido (${MAX_URL_LENGTH} caracteres). Truncando para padrão.${c.reset}`);
    return 'http://localhost:3000';
  }

  // Se já contém esquema (ex: javascript:, file:, data:, ftp:) que não seja http/https, rejeita
  if (/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(rawUrl)) {
    if (!rawUrl.startsWith('http://') && !rawUrl.startsWith('https://')) {
      console.warn(`${c.red}⚠️ Protocolo não autorizado. Utilizando http://localhost:3000.${c.reset}`);
      return 'http://localhost:3000';
    }
  } else {
    rawUrl = `http://${rawUrl}`;
  }

  try {
    const parsed = new URL(rawUrl);
    if (!['http:', 'https:'].includes(parsed.protocol)) {
      throw new Error(`Protocolo '${parsed.protocol}' não autorizado. Apenas http: e https: são permitidos.`);
    }
    return parsed.href;
  } catch (err) {
    console.warn(`${c.red}⚠️ URL inválida (${err.message}). Utilizando http://localhost:3000.${c.reset}`);
    return 'http://localhost:3000';
  }
}

const SENSITIVE_PARAMS = new Set([
  'token', 'auth', 'secret', 'key', 'password',
  'access_token', 'api_key', 'apikey', 'code', 'jwt', 'session', 'sig',
]);

function maskSingleUrl(urlStr) {
  const parsed = new URL(urlStr);
  if (parsed.username) parsed.username = '***';
  if (parsed.password) parsed.password = '***';
  for (const key of parsed.searchParams.keys()) {
    if (SENSITIVE_PARAMS.has(key.toLowerCase())) {
      parsed.searchParams.set(key, '******');
    }
  }
  return parsed.toString();
}

/**
 * Mascara credenciais e parâmetros de consulta sensíveis (inclusive URLs em mensagens de erro).
 */
export function maskSensitiveUrl(urlStr) {
  const raw = String(urlStr ?? '');
  const trimmed = raw.trim();
  if (/^https?:\/\/\S+$/i.test(trimmed)) {
    try {
      return maskSingleUrl(trimmed);
    } catch {
      return raw;
    }
  }
  return raw.replace(/https?:\/\/[^\s"'<>)]+/gi, (match) => {
    try {
      return maskSingleUrl(match);
    } catch {
      return match;
    }
  });
}

/**
 * Verifica se a porta local está escutando conexões TCP (com timeout de 3.000 ms).
 */
export async function probeLocalPort(hostname, port, timeoutMs = 3000) {
  return new Promise((resolve) => {
    const socket = new net.Socket();
    socket.setTimeout(timeoutMs);

    socket.on('connect', () => {
      socket.destroy();
      resolve(true);
    });

    socket.on('timeout', () => {
      socket.destroy();
      resolve(false);
    });

    socket.on('error', () => {
      socket.destroy();
      resolve(false);
    });

    socket.connect(port, hostname);
  });
}

/**
 * Executa probe com retries exponenciais e jitter.
 */
async function checkServerReadiness(urlStr) {
  try {
    const parsed = new URL(urlStr);
    const host = parsed.hostname.toLowerCase();
    const isLocal =
      ['localhost', '127.0.0.1', '0.0.0.0', '[::1]', '::1'].includes(host) ||
      host.endsWith('.localhost');

    if (!isLocal) {
      return true; // URLs remotas não exigem probe TCP local
    }

    const probeHost = host.startsWith('[') && host.endsWith(']') ? host.slice(1, -1) : parsed.hostname;
    const port = parsed.port ? parseInt(parsed.port, 10) : (parsed.protocol === 'https:' ? 443 : 80);
    const retries = [200, 450, 900];

    for (let i = 0; i <= retries.length; i++) {
      const isOnline = await probeLocalPort(probeHost, port, 1000);
      if (isOnline) return true;

      if (i < retries.length) {
        const jitter = Math.floor(Math.random() * 50);
        await new Promise((r) => setTimeout(r, retries[i] + jitter));
      }
    }

    return false;
  } catch {
    return true;
  }
}

/**
 * Detecção de Ambiente: OpenClaude vs Google Antigravity
 */
function detectEnvironment() {
  const isAntigravity = Boolean(
    process.env.ANTIGRAVITY_APP_DIR ||
    process.env.GEMINI_CLI ||
    process.env.ANTIGRAVITY_WORKSPACE
  );

  const isOpenClaude = Boolean(
    process.env.OPENCLAUDE_RUNTIME ||
    process.env.CLAUDE_PLUGIN_ROOT ||
    !isAntigravity
  );

  return { isAntigravity, isOpenClaude };
}

/**
 * Fluxo Principal de Lançamento
 */
export async function launch() {
  const targetUrl = sanitizeUrl(process.argv[2]);
  const displayUrl = maskSensitiveUrl(targetUrl);
  const env = detectEnvironment();

  console.log(`\n${c.bgBlue} 🌐 TERMINAL BROWSER v2.0 - VISUALIZAÇÃO WEB ${c.reset}`);
  console.log(`${c.bold}• Destino:${c.reset} ${c.cyan}${displayUrl}${c.reset}`);

  // Se executando sob o Google Antigravity
  if (env.isAntigravity) {
    console.log(`\n${c.bgMagenta} ⚡ AMBIENTE GOOGLE ANTIGRAVITY DETECTADO ${c.reset}`);
    console.log(`${c.bold}▸ Link direto da aplicação:${c.reset} [${displayUrl}](${displayUrl})`);
    console.log(`${c.gray}↳ Para automação E2E ou screenshots, utilize o Playwright MCP ou o Browser Subagent (/browser).${c.reset}\n`);

    // Abre no navegador do sistema de forma não-bloqueante
    despacharNavegadorHost(targetUrl);
    return;
  }

  // Verifica se o servidor local está escutando
  const ready = await checkServerReadiness(targetUrl);
  if (!ready) {
    console.log(`${c.yellow}⚠️ Aviso: Porta local fechada ou servidor não respondeu. Certifique-se de que o dev server ('npm run dev') está rodando.${c.reset}`);
  }

  // 1. Tenta split-pane via WezTerm CLI se ativo
  if (process.env.WEZTERM_PANE && hasCommand('wezterm')) {
    console.log(`${c.green}✓ Terminal WezTerm detectado. Abrindo split pane...${c.reset}`);
    try {
      spawn('wezterm', ['cli', 'split-pane', '--horizontal', '--', 'w3m', targetUrl], { stdio: 'ignore', detached: true });
      return;
    } catch {
      // prossegue para próximo fallback
    }
  }

  // 2. Tenta Kitty Graphics Protocol via 'kitten'
  if (process.env.KITTY_WINDOW_ID && hasCommand('kitten')) {
    console.log(`${c.green}✓ Terminal Kitty detectado. Iniciando painel dividido com Kitty...${c.reset}`);
    try {
      spawn('kitten', ['@', 'launch', '--type=window', '--location=vsplit', 'w3m', targetUrl], { stdio: 'ignore', detached: true });
      return;
    } catch {
      // prossegue para próximo fallback
    }
  }

  const hasTty = Boolean(process.stdout.isTTY && process.stdin.isTTY);

  // 3. Tenta binário nativo terminal-browser (exige TTY para stdio: inherit)
  if (hasTty && hasCommand('terminal-browser')) {
    console.log(`${c.green}✓ Iniciando terminal-browser nativo (split TUI)...${c.reset}`);
    spawn('terminal-browser', ['--url', targetUrl], { stdio: 'inherit', detached: true });
    return;
  }

  // 4. Tenta navegador de texto no terminal (w3m ou lynx, exige TTY)
  if (hasTty && hasCommand('w3m')) {
    console.log(`${c.yellow}→ Abrindo visualizador de texto w3m no terminal...${c.reset}`);
    spawn('w3m', [targetUrl], { stdio: 'inherit' });
    return;
  }

  if (hasTty && hasCommand('lynx')) {
    console.log(`${c.yellow}→ Abrindo visualizador de texto lynx no terminal...${c.reset}`);
    spawn('lynx', [targetUrl], { stdio: 'inherit' });
    return;
  }

  // 5. Fallback seguro: navegador padrão do sistema operacional
  despacharNavegadorHost(targetUrl);
}

export function despacharNavegadorHost(targetUrl) {
  const os = platform();
  console.log(`${c.yellow}→ Despachando para o navegador padrão do sistema (${os})...${c.reset}`);

  const logFallback = (err) => {
    const displayUrl = maskSensitiveUrl(targetUrl);
    console.log(`${c.yellow}Aviso: Não foi possível acionar o navegador gráfico: ${maskSensitiveUrl(err.message)}${c.reset}`);
    console.log(`${c.cyan}Acesse manualmente:${c.reset} ${displayUrl} (use a URL original passada como argumento)\n`);
  };

  try {
    if (os === 'darwin') {
      execFileSync('open', [targetUrl], { stdio: 'ignore' });
    } else if (os === 'win32') {
      if (!hasCommand('explorer.exe')) {
        throw new Error('explorer.exe não encontrado no PATH');
      }
      const child = spawn('explorer.exe', [targetUrl], { stdio: 'ignore', detached: true });
      child.on('error', logFallback);
      child.unref();
    } else {
      execFileSync('xdg-open', [targetUrl], { stdio: 'ignore' });
    }
    console.log(`${c.green}✓ Página aberta no navegador.${c.reset}\n`);
  } catch (err) {
    logFallback(err);
  }
}

// Execução
if (process.argv[1] && process.argv[1].endsWith('browser-launcher.js')) {
  launch();
}
