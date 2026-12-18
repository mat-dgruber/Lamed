---
name: Commit Pipeline (turbo-all) — análise, commits atômicos, doc em docs/commits
description: Quando usuário disparar `// turbo-all` ou pedir "realize commit", seguir 4 fases — análise cíclica, commits convencionais, doc 10-seções PT-BR, relatório final
type: feedback
---

Quando o usuário pedir um commit (`// turbo-all ...` ou "realize o commit das alterações"), seguir o pipeline de 4 fases consolidado em 2026-06-18:

## FASE 1 — Análise e estratégia
- `git status` + `git diff` para mapear tudo.
- **NÃO** fazer um único commit com tudo misturado, mesmo se "tudo está relacionado". Separar em unidades lógicas atômicas.
- Mentalmente pre-agrupar por: bug-fix vs. refactor vs. test-fix vs. docs vs. chore.
- Cada unidade atômica é um commit: `feat` / `fix` / `refactor` / `test` / `chore` / `docs` / `style`.

## FASE 2 — Commit cíclico (repetir por unidade)
1. **Stage seletivo:** `git add <caminhos específicos>` (NUNCA `git add -A` ou `.`).
2. **Validação:** rodar testes/type-check antes do commit — `tsc -p tsconfig.spec.json` para type-check; `ng test --include=...spec.ts` para escopo. Se falhar, **PARE**, reverter e notificar.
3. **Mensagem Conventional Commits:** tipo (`feat`/`fix`/`refactor`/`test`/`chore`/`docs`) + escopo opcional + título imperativo em **PT-BR** + corpo explicando o **QUÊ** mudou, **POR QUÊ** e **decisões técnicas com trade-off**.
4. Formato do body multiline: usar HEREDOC `git commit -m "$(cat <<'EOF' ... EOF)"` para preservar quebras de linha.

## FASE 3 — Documentação técnica (`docs/commits/YYYY-MM-DD_<escopo>.md`)
Após todos os commits, criar doc com 10 seções obrigatórias:
1. Visão geral (2-4 frases)
2. Arquitetura afetada (diagrama mermaid `graph LR`)
3. Mapa de arquivos modificados (tabela)
4. Detalhamento por commit (razão, o que faz agora, decisões técnicas, arquivos)
5. ✅ O que está funcionando
6. ❌ O que está pendente
7. ⚠️ Dívida técnica identificada (imports dead, subscriptions vazadas, `any`, lógica duplicada)
8. Padrões importantes a lembrar
9. Próximos passos (ordenados)
10. Validações mapeadas (tabela)

Path padrão: repo root `docs/commits/YYYY-MM-DD_<escopo-principal>.md`. Criar diretório com `mkdir -p` se necessário.

## FASE 4 — Relatório final no terminal
Imprimir: 📦 commits gerados (lista), 📄 documentação gerada (path), 🔍 dívidas técnicas (count), 📋 próximos passos (count).

**Why:** Em 2026-06-18, usuário disparou esse pipeline explicitamente com `// turbo-all Realize o commit das alterações atuais seguindo este fluxo profissional completo`. Resultado: 6 commits atômicos + 1 doc de 267 linhas. Antes da formalização desse fluxo, eu já vinha seguindo Conventional Commits intuitivamente mas misturando "fix" + "feat" + "test" em um único commit — o usuário quer separar por unidade lógica.

**How to apply:** Quando você vir "commit", "realize o commit", "faça commit", ou `// turbo-all ...`, use este pipeline. Se o usuário pedir APENAS commit sem pipeline documentado, pergunte se ele quer usar este fluxo completo ou só commits básicos. Quando estiver no mezzo de um pipeline (já passou da Fase 1), prosseguir de onde parou — não perguntar de novo "qual modo". O pipeline é a versão formal do que normalmente é esperado para commits profissionais em bases de código sérias.
