#!/usr/bin/env node
/**
 * Task Board - Launcher TUI Interativo para Planos de Implementação (OpenClaude & Antigravity)
 * Navegação por teclado, escrita atômica e detecção de planos em docs/ai/plans/.
 */

import fs from 'node:fs';
import path from 'node:path';
import readline from 'node:readline';

const c = {
  reset: '\x1b[0m',
  bold: '\x1b[1m',
  green: '\x1b[32m',
  cyan: '\x1b[36m',
  yellow: '\x1b[33m',
  red: '\x1b[31m',
  gray: '\x1b[90m',
  bgBlue: '\x1b[44m\x1b[37m',
  reverse: '\x1b[7m',
};

/**
 * Localiza o plano de implementação mais recente em docs/ai/plans/
 */
export function findLatestPlanFile(baseDir = process.cwd()) {
  const plansDir = path.join(baseDir, 'docs', 'ai', 'plans');
  if (!fs.existsSync(plansDir)) {
    return null;
  }

  try {
    const files = fs.readdirSync(plansDir)
      .filter(f => f.endsWith('.md'))
      .map(f => ({
        name: f,
        fullPath: path.join(plansDir, f),
        mtime: fs.statSync(path.join(plansDir, f)).mtimeMs,
      }))
      .sort((a, b) => b.mtime - a.mtime);

    return files.length > 0 ? files[0].fullPath : null;
  } catch {
    return null;
  }
}

/**
 * Extrai tarefas com checklist (- [ ] ou - [x]) de um arquivo markdown
 */
export function parseTasks(content) {
  const lines = content.split(/\r?\n/);
  const tasks = [];
  let fenceChar = null;

  for (let i = 0; i < lines.length; i++) {
    const trimmed = lines[i].trim();
    if (trimmed.startsWith('```') || trimmed.startsWith('~~~')) {
      const marker = trimmed[0];
      if (!fenceChar) {
        fenceChar = marker;
      } else if (fenceChar === marker) {
        fenceChar = null;
      }
      continue;
    }
    if (fenceChar) continue;

    const match = lines[i].match(/^(\s*)-\s*\[([ xX])\]\s*(.+)$/);
    if (match) {
      tasks.push({
        lineIndex: i,
        indent: match[1],
        done: match[2].toLowerCase() === 'x',
        text: match[3].trim(),
      });
    }
  }

  return tasks;
}

/**
 * Grava o arquivo de plano com garantia de atomicidade (escrita em .tmp e rename)
 */
export function writeTasksAtomically(filePath, originalContent, tasks, expectedMtimeMs = null) {
  if (fs.existsSync(filePath)) {
    const currentStat = fs.statSync(filePath);
    const currentDisk = fs.readFileSync(filePath, 'utf-8');
    if (currentDisk !== originalContent || (expectedMtimeMs !== null && currentStat.mtimeMs !== expectedMtimeMs)) {
      console.log(`\n${c.yellow}Aviso: O arquivo do plano foi modificado externamente durante a visualização. Gravação cancelada para evitar perda de dados.${c.reset}\n`);
      return false;
    }
  }

  const eol = originalContent.includes('\r\n') ? '\r\n' : '\n';
  const lines = originalContent.split(/\r?\n/);

  for (const t of tasks) {
    const check = t.done ? 'x' : ' ';
    lines[t.lineIndex] = `${t.indent}- [${check}] ${t.text}`;
  }

  const updatedContent = lines.join(eol);
  const tmpPath = `${filePath}.tmp.${process.pid}`;

  try {
    fs.writeFileSync(tmpPath, updatedContent, 'utf-8');
    fs.renameSync(tmpPath, filePath);
    return true;
  } catch (err) {
    if (fs.existsSync(tmpPath)) {
      try { fs.unlinkSync(tmpPath); } catch {}
    }
    throw err;
  }
}

/**
 * Renderiza o painel no terminal
 */
function render(filePath, tasks, selectedIndex) {
  // Limpa a tela e posiciona o cursor no topo
  process.stdout.write('\x1b[2J\x1b[0;0H');

  const fileName = path.basename(filePath);
  const total = tasks.length;
  const completed = tasks.filter(t => t.done).length;
  const pct = total > 0 ? Math.round((completed / total) * 100) : 0;

  console.log(`${c.bgBlue} 📋 TASK BOARD - PAINEL INTERATIVO DE TAREFAS ${c.reset}`);
  console.log(`${c.bold}• Plano:${c.reset} ${c.cyan}${fileName}${c.reset}`);
  console.log(`${c.bold}• Progresso:${c.reset} [${completed}/${total}] (${pct}%)\n`);
  console.log(`${c.gray}------------------------------------------------------------${c.reset}`);

  if (tasks.length === 0) {
    console.log(`\n${c.yellow}⚠️ Nenhuma tarefa com checklist (- [ ]) detectada neste plano.${c.reset}`);
    console.log(`${c.gray}↳ Adicione tarefas no formato '- [ ] Descrição' no arquivo do plano.${c.reset}\n`);
    console.log(`${c.gray}Pressione 'q' ou 'Esc' para fechar.${c.reset}`);
    return;
  }

  tasks.forEach((task, idx) => {
    const isSelected = idx === selectedIndex;
    const checkBadge = task.done ? `${c.green}[✓]${c.reset}` : `${c.gray}[ ]${c.reset}`;
    const textStyle = task.done ? `${c.gray}${task.text}${c.reset}` : `${c.bold}${task.text}${c.reset}`;
    const pointer = isSelected ? `${c.cyan}▸${c.reset} ` : '  ';

    if (isSelected) {
      console.log(`${pointer}${checkBadge} ${c.reverse} ${task.text} ${c.reset}`);
    } else {
      console.log(`${pointer}${checkBadge} ${textStyle}`);
    }
  });

  console.log(`${c.gray}------------------------------------------------------------${c.reset}`);
  console.log(`${c.gray}[↑/↓ ou j/k]: Navegar  •  [Espaço]: Alternar status  •  [q/Esc]: Salvar e Sair${c.reset}\n`);
}

/**
 * Modo Não-Interativo (CI / Scripts / Antigravity)
 */
function renderStaticSummary(filePath, tasks) {
  const fileName = path.basename(filePath);
  const total = tasks.length;
  const completed = tasks.filter(t => t.done).length;
  const pct = total > 0 ? Math.round((completed / total) * 100) : 0;

  console.log(`\n${c.bgBlue} 📋 TASK BOARD - RESUMO DO PLANO ${c.reset}`);
  console.log(`${c.bold}• Arquivo:${c.reset} ${c.cyan}${fileName}${c.reset}`);
  console.log(`${c.bold}• Conclusão:${c.reset} ${completed}/${total} tarefas (${pct}%)\n`);

  tasks.forEach((t) => {
    const mark = t.done ? `${c.green}[✓]${c.reset}` : `${c.yellow}[ ]${c.reset}`;
    console.log(`  ${mark} ${t.text}`);
  });
  console.log('');
}

/**
 * Loop Principal
 */
function run() {
  const targetArg = process.argv[2];
  let planPath = targetArg ? path.resolve(process.cwd(), targetArg) : findLatestPlanFile();

  if (!planPath || !fs.existsSync(planPath)) {
    console.log(`\n${c.yellow}⚠️ Nenhum plano de implementação encontrado em 'docs/ai/plans/' ou caminho fornecido.${c.reset}`);
    console.log(`${c.cyan}Exemplo de uso:${c.reset} /task-board docs/ai/plans/meu-plano.md\n`);
    process.exit(0);
  }

  let originalContent = fs.readFileSync(planPath, 'utf-8');
  const initialMtimeMs = fs.statSync(planPath).mtimeMs;
  let tasks = parseTasks(originalContent);
  let selectedIndex = 0;
  let isDirty = false;

  // Se não for TTY (ex: chamada de subagente ou CI), imprime relatório e encerra
  if (!process.stdin.isTTY) {
    renderStaticSummary(planPath, tasks);
    process.exit(0);
  }

  // Configura TTY para navegação crua
  readline.emitKeypressEvents(process.stdin);
  if (process.stdin.setRawMode) {
    process.stdin.setRawMode(true);
  }
  process.stdin.resume();

  render(planPath, tasks, selectedIndex);

  process.stdin.on('keypress', (str, key) => {
    if (!key) return;

    if (key.name === 'q' || key.name === 'escape' || (key.ctrl && key.name === 'c')) {
      if (isDirty) {
        try {
          if (writeTasksAtomically(planPath, originalContent, tasks, initialMtimeMs)) {
            console.log(`\n${c.green}✓ Tarefas atualizadas com sucesso em:${c.reset} ${planPath}\n`);
          }
        } catch (err) {
          console.log(`\n${c.red}❌ Falha ao salvar tarefas:${c.reset} ${err.message}\n`);
        }
      } else {
        console.log('\n');
      }
      if (process.stdin.setRawMode) {
        process.stdin.setRawMode(false);
      }
      process.exit(0);
    }

    if (key.name === 'up' || key.name === 'k') {
      if (selectedIndex > 0) {
        selectedIndex--;
        render(planPath, tasks, selectedIndex);
      }
    } else if (key.name === 'down' || key.name === 'j') {
      if (selectedIndex < tasks.length - 1) {
        selectedIndex++;
        render(planPath, tasks, selectedIndex);
      }
    } else if (key.name === 'space') {
      if (tasks[selectedIndex]) {
        tasks[selectedIndex].done = !tasks[selectedIndex].done;
        isDirty = true;
        render(planPath, tasks, selectedIndex);
      }
    }
  });
}

// Execução
if (process.argv[1] && process.argv[1].endsWith('board-launcher.js')) {
  run();
}
