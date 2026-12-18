#!/usr/bin/env node
/**
 * You Should Know - Assessor de Riscos Ocultos (PreToolUse)
 * Compatível com Claude Code e OpenClaude (Protocolo Stdin/Stdout JSON)
 */

async function readStdin() {
  if (process.stdin.isTTY) {
    return '';
  }
  return new Promise((res) => {
    let data = '';
    let settled = false;
    const done = () => {
      if (!settled) {
        settled = true;
        clearTimeout(timer);
        res(data.trim());
      }
    };
    process.stdin.setEncoding('utf-8');
    process.stdin.on('data', (chunk) => (data += chunk));
    process.stdin.on('end', done);
    process.stdin.on('error', done);
    const timer = setTimeout(done, 5000);
    timer.unref?.();
  });
}

function detectRisk(toolName, input) {
  if (toolName === 'Bash') {
    const cmd = input.command || '';
    if (cmd.includes('npm publish') || cmd.includes('yarn publish') || cmd.includes('pnpm publish')) {
      return {
        title: 'Publicação de Pacote Detectada',
        detail: 'Este comando publica código em registro público/privado. Certifique-se de que testes passaram e o versionamento semântico está correto.',
      };
    }
    if (cmd.includes('prisma migrate deploy') || cmd.includes('typeorm migration:run')) {
      return {
        title: 'Migração de Banco de Dados em Execução',
        detail: 'Alterações de schema podem causar lock de tabelas ou perda de colunas. Verifique se existe snapshot ou backup recente.',
      };
    }
    if (/\b(allUsers|allAuthenticatedUsers)\b/.test(cmd) || (/\b(gcloud\s+storage\s+(?:cp|rsync|mv)|gsutil\s+(?:cp|rsync|mv|sync)|aws\s+s3\s+(?:sync|cp))\b/.test(cmd) && !cmd.includes('.git'))) {
      return {
        title: 'Risco de Exposição em Cloud Storage',
        detail: 'Verifique se buckets não concedem allUsers/allAuthenticatedUsers e se .git/.env* estão excluídos do sync.',
      };
    }
  }

  if (['Write', 'Edit', 'write_to_file'].includes(toolName)) {
    const target = input.file_path || input.filePath || input.target_file || input.TargetFile || '';
    if (target.includes('.env') && !target.includes('.env.example')) {
      return {
        title: 'Modificação de Arquivo de Segredos (.env)',
        detail: 'Certifique-se de que credenciais e chaves reais não sejam commitadas acidentalmente no controle de versão.',
      };
    }
    const isDocOrTest = /(^|[\\/])(docs|tests)[\\/]|(\.md)$/i.test(target);
    if (!isDocOrTest) {
      const content = input.content || input.new_string || '';
      if (/\b(allUsers|allAuthenticatedUsers)\b|APP_DEBUG\s*[:=]\s*["']?(?:true|1)\b|display_errors\s*(?:=|\s)\s*["']?(?:On|1|true)\b|['"]?send_default_pii['"]?\s*(?:=>|[:=])\s*true\b|\/health\/(?:traffic|ldap)/i.test(content)) {
        return {
          title: 'Padrão de Risco de Segurança Detectado',
          detail: 'Trecho contém possível exposição (allUsers, APP_DEBUG/display_errors, send_default_pii ou /health/ detalhado). Revise contra guia-seguranca-defensiva-zero-trust.md.',
        };
      }
    }
  }

  return null;
}

async function main() {
  const stdinData = await readStdin();
  if (stdinData) {
    try {
      const parsed = JSON.parse(stdinData);
      const toolName = parsed.tool_name || '';
      const input = parsed.tool_input || {};
      const risk = detectRisk(toolName, input);

      if (risk) {
        // stderr com exit 0 é invisível no Claude Code: aviso vai no stdout JSON (systemMessage ao usuário,
        // additionalContext ao modelo). Sem permissionDecision: não interfere nas permissões nativas.
        const msg = `🔔 YOU SHOULD KNOW — ${risk.title}: ${risk.detail}`;
        process.stdout.write(JSON.stringify({
          systemMessage: msg,
          hookSpecificOutput: { hookEventName: 'PreToolUse', additionalContext: msg },
        }));
      }
    } catch {}
  }

  process.exit(0);
}

main().catch(() => {
  process.exit(0);
});
