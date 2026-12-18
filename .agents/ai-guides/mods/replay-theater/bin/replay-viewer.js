#!/usr/bin/env node
/**
 * Replay Theater - Visualizador de Diffs e Auditoria no Terminal
 */

import { existsSync, readFileSync, realpathSync } from 'node:fs';
import { resolve, relative, isAbsolute, dirname, basename, join } from 'node:path';
import { execFileSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { createHash } from 'node:crypto';

const c = {
  reset: '\x1b[0m',
  bold: '\x1b[1m',
  magenta: '\x1b[35m',
  green: '\x1b[32m',
  red: '\x1b[31m',
  yellow: '\x1b[33m',
  cyan: '\x1b[36m',
  gray: '\x1b[90m',
  bgMagenta: '\x1b[45m\x1b[37m',
};

function safeRealpath(targetPath) {
  let curr = resolve(targetPath);
  const segments = [];
  while (!existsSync(curr)) {
    const parent = dirname(curr);
    if (parent === curr) break;
    segments.unshift(basename(curr));
    curr = parent;
  }
  try {
    const realCurr = realpathSync(curr);
    return segments.length > 0 ? join(realCurr, ...segments) : realCurr;
  } catch {
    return resolve(targetPath);
  }
}

function getHistoryPath() {
  const projectDir = process.env.CLAUDE_PROJECT_DIR || process.cwd();
  const localCache = resolve(projectDir, '.cache', 'replay-history.json');
  if (existsSync(localCache)) return localCache;
  const hash = createHash('md5').update(projectDir).digest('hex').slice(0, 8);
  const fallback = resolve(tmpdir(), `replay-history-${hash}.json`);
  return fallback;
}

function getRecentFiles() {
  const p = getHistoryPath();
  try {
    if (existsSync(p)) {
      const list = JSON.parse(readFileSync(p, 'utf-8'));
      // Remove duplicatas preservando os mais recentes
      const unique = [...new Set(list.map((item) => item.file))];
      return unique;
    }
  } catch {}
  return [];
}

function showDiffs() {
  const files = getRecentFiles();

  console.log(`\n${c.bgMagenta} 🎬 REPLAY THEATER - AUDITOR DE DIFFS DE SESSÃO ${c.reset}\n`);

  if (files.length === 0) {
    console.log(`${c.gray}Nenhum arquivo modificado recentemente registrado nesta sessão.${c.reset}`);
    try {
      const gitStatus = execFileSync('git', ['status', '--short'], {
        encoding: 'utf-8',
        timeout: 5000,
        maxBuffer: 2 * 1024 * 1024,
      }).trim();
      if (gitStatus) {
        console.log(`\n${c.bold}Alterações pendentes no Git:${c.reset}`);
        console.log(gitStatus);
      }
    } catch {}
    return;
  }

  console.log(`${c.bold}Arquivos modificados registrados (${files.length}):${c.reset}`);
  files.forEach((f, idx) => {
    console.log(`  ${c.cyan}[${idx + 1}]${c.reset} ${f}`);
  });

  console.log('\n' + '─'.repeat(60) + '\n');

  const projectDir = process.env.CLAUDE_PROJECT_DIR || process.cwd();
  const gitCwd = existsSync(projectDir) ? projectDir : process.cwd();
  let repoRoot;
  try {
    repoRoot = execFileSync('git', ['rev-parse', '--show-toplevel'], {
      cwd: gitCwd,
      encoding: 'utf-8',
      timeout: 5000,
    }).trim();
  } catch (err) {
    if (gitCwd !== process.cwd()) {
      try {
        repoRoot = execFileSync('git', ['rev-parse', '--show-toplevel'], {
          cwd: process.cwd(),
          encoding: 'utf-8',
          timeout: 5000,
        }).trim();
      } catch (e) {
        console.log(`${c.red}Não foi possível determinar raiz do repositório Git: ${e.message}${c.reset}`);
        return;
      }
    } else {
      console.log(`${c.red}Não foi possível determinar raiz do repositório Git: ${err.message}${c.reset}`);
      return;
    }
  }

  const realRepoRoot = safeRealpath(repoRoot);

  const repoRelFiles = [];
  const seen = new Set();
  for (const f of files) {
    let candidate;
    if (isAbsolute(f)) {
      candidate = f;
    } else if (existsSync(resolve(projectDir, f))) {
      candidate = resolve(projectDir, f);
    } else if (existsSync(resolve(process.cwd(), f))) {
      candidate = resolve(process.cwd(), f);
    } else {
      candidate = resolve(projectDir, f);
    }
    const realCandidate = safeRealpath(candidate);
    const rel = relative(realRepoRoot, realCandidate);
    if (rel && !rel.startsWith('..') && !isAbsolute(rel)) {
      const normalizedRel = rel.split('\\').join('/');
      if (!seen.has(normalizedRel)) {
        seen.add(normalizedRel);
        repoRelFiles.push(normalizedRel);
      }
    }
  }

  if (repoRelFiles.length === 0) {
    console.log(`${c.yellow}Nenhum arquivo modificado pertence ao repositório Git atual.${c.reset}`);
    return;
  }

  try {
    const diffOutput = execFileSync('git', ['diff', '--color=always', '--', ...repoRelFiles], {
      cwd: realRepoRoot,
      encoding: 'utf-8',
      timeout: 5000,
      maxBuffer: 10 * 1024 * 1024,
    });
    if (diffOutput.trim()) {
      console.log(diffOutput);
    } else {
      console.log(`${c.yellow}Nenhum diff não-commitado pendente no Git para esses arquivos.${c.reset}`);
    }
  } catch (err) {
    console.log(`${c.red}Não foi possível obter git diff: ${err.message}${c.reset}`);
  }
}

showDiffs();
