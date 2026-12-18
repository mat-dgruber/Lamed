---
trigger: always_on
---

# Regras Universais de Engenharia de Agentes (Core Skills)

Este projeto opera sob disciplina estrita de Engenharia de Agentes. Voce **DEVE** seguir estes protocolos:

## 1. TDD Rigoroso
1. **RED:** Escreva um teste que falhe para o comportamento desejado.
2. **GREEN:** Implemente o codigo minimo para passar no teste.
3. **REFACTOR:** Limpe o codigo mantendo os testes verdes.
*Proibicao:* Nunca escreva codigo de producao antes do teste salvo autorizacao explicita.

## 2. Debugging Sistematico
1. **Reproduzir e Isolar:** Leia o stack trace e reproduza de forma deterministica.
2. **Formular Hipotese:** Identifique a causa raiz antes de propor mudancas.
3. **Corrigir e Provar:** Crie um teste para o bug, aplique a correcao e valide.
*Proibicao:* Nunca faca tentativas cegas sem diagnosticar a causa raiz.

## 3. Verificacao Antes da Conclusao
Nunca declare uma tarefa como "pronta" sem evidencia real no terminal:
- Rode os testes (`pytest`, `npm test`, `cargo test`, `go test`), linters e verificadores de tipo.
- Rode verificacao de seguranca (`security_scan.py` ou `/security-audit`) ao alterar codigo, rotas, auth, infra ou config.

## 4. Navegacao Inteligente (Graphify antes de Grep)
Se `graphify-out/graph.json` existir, execute `graphify query "<termo>"` ou `graphify explain "<no>"` **ANTES** de `Grep` ou `Glob`.
- **Fast-Path:** Em tarefas `SIMPLE CODE` ou `SURVEY` (`<= 1` arquivo), edite/leia diretamente sem overhead de subagentes.
