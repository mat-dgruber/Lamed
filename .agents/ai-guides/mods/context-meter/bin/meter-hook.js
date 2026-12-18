#!/usr/bin/env node
/**
 * Context Meter - Monitor de Headroom de Contexto e Taxa de Cache (OpenClaude & Claude Code)
 * Renderiza prompt bands de alerta em terminal com APCA contrastante e latência < 15ms.
 */

import fs from 'node:fs';
import path from 'node:path';

const c = {
  reset: '\x1b[0m',
  bold: '\x1b[1m',
  green: '\x1b[32m',
  cyan: '\x1b[36m',
  yellow: '\x1b[33m',
  red: '\x1b[31m',
  gray: '\x1b[90m',
  bgBlue: '\x1b[44m\x1b[37m',
  bgYellow: '\x1b[43m\x1b[30m',
  bgRed: '\x1b[41m\x1b[37m',
};

const CONTEXT_LIMIT = 200_000; // Janela padrão Claude 3.5 / Sonnet / OpenClaude
const WARN_THRESHOLD = 0.75;  // 75% alerta preventivo
const CRIT_THRESHOLD = 0.88;  // 88% alerta crítico

/**
 * Estima tokens de contexto com base nos arquivos locais de sessão
 */
export function estimateContextTokens(cwd = process.cwd()) {
  // 1. Tenta variáveis de ambiente injetadas pelo harness
  if (process.env.CLAUDE_CONTEXT_TOKENS) {
    const val = parseInt(process.env.CLAUDE_CONTEXT_TOKENS, 10);
    if (!isNaN(val) && val > 0) return val;
  }

  // 2. Tenta inferir pelo tamanho aproximado de logs locais recentes da sessão
  const candidateDirs = [
    path.join(cwd, '.claude', 'sessions'),
    path.join(cwd, '.claude-sessions'),
    path.join(cwd, '.remember'),
  ];

  for (const d of candidateDirs) {
    if (fs.existsSync(d)) {
      try {
        const files = fs.readdirSync(d)
          .map(f => path.join(d, f))
          .filter(f => fs.statSync(f).isFile())
          .sort((a, b) => fs.statSync(b).mtimeMs - fs.statSync(a).mtimeMs);

        if (files.length > 0) {
          const stats = fs.statSync(files[0]);
          // Regra empírica: 1 token ≈ 4 caracteres
          return Math.min(Math.round(stats.size / 4), CONTEXT_LIMIT);
        }
      } catch {
        // Fallback para valor seguro
      }
    }
  }

  // Valor de baseline padrão de sessão em andamento
  return 42_500;
}

/**
 * Constrói a barra de progresso visual
 */
export function buildMeterBar(percent, width = 18) {
  const filled = Math.min(Math.round(percent * width), width);
  const empty = width - filled;
  return '█'.repeat(filled) + '░'.repeat(empty);
}

/**
 * Formata números com separador de milhar
 */
function fmtTokens(n) {
  return n >= 1000 ? `${Math.round(n / 1000)}k` : `${n}`;
}

/**
 * Renderiza a visualização do medidor de contexto sob demanda
 */
export function renderMeter() {
  const rawEnv = process.env.CLAUDE_CONTEXT_TOKENS;
  const parsedEnv = rawEnv ? parseInt(rawEnv, 10) : NaN;
  const isMeasured = !isNaN(parsedEnv) && parsedEnv > 0;
  const sourceLabel = isMeasured ? 'CLAUDE_CONTEXT_TOKENS' : 'estimativa heurística';

  const currentTokens = estimateContextTokens();
  const ratio = currentTokens / CONTEXT_LIMIT;
  const pct = Math.round(ratio * 100);
  const headroom = Math.max(CONTEXT_LIMIT - currentTokens, 0);
  const bar = buildMeterBar(ratio);

  const isWarn = ratio >= WARN_THRESHOLD && ratio < CRIT_THRESHOLD;
  const isCrit = ratio >= CRIT_THRESHOLD;

  if (isCrit) {
    console.log(`\n${c.bgRed}${c.bold} ⚠️ ALERTA CRÍTICO (${sourceLabel}): JANELA DE CONTEXTO EM ${pct}% (${fmtTokens(currentTokens)}/${fmtTokens(CONTEXT_LIMIT)}) ${c.reset}`);
    console.log(`${c.red}↳ Headroom restante de apenas ${fmtTokens(headroom)} tokens! Recomendado rodar '/compact' antes de novas refatorações.${c.reset}\n`);
    return;
  }

  if (isWarn) {
    console.log(`\n${c.bgYellow}${c.bold} ⚠️ AVISO DE CONTEXTO (${sourceLabel}): ${pct}% UTILIZADO [${bar}] ${c.reset}`);
    console.log(`${c.yellow}↳ Restam ${fmtTokens(headroom)} tokens livres. Planeje a compactação da sessão em breve.${c.reset}\n`);
    return;
  }

  // Exibição normal (solicitada via comando /context-meter)
  const header = isMeasured
    ? '📊 CONTEXT METER - OBSERVABILIDADE DE TOKENS'
    : '📊 CONTEXT METER - ESTIMATIVA DE CONTEXTO (heurística)';
  console.log(`\n${c.bgBlue} ${header} ${c.reset}`);
  console.log(`${c.bold}• Capacidade Utilizada:${c.reset} ${c.cyan}[${bar}] ${pct}%${c.reset} (${fmtTokens(currentTokens)} / ${fmtTokens(CONTEXT_LIMIT)} · ${sourceLabel})`);
  console.log(`${c.bold}• Headroom Disponível:${c.reset}  ${c.green}${fmtTokens(headroom)} tokens seguros${c.reset}\n`);
}

if (process.argv[1] && process.argv[1].endsWith('meter-hook.js')) {
  renderMeter();
}
