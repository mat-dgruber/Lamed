---
trigger: always_on
---

# Regras Universais de Engenharia de Agentes (Core Skills)

Este projeto opera sob disciplina estrita de Engenharia de Agentes. Voce **DEVE** seguir estes protocolos:

## 1. TDD Rigoroso
1. **RED:** Escreva um teste automatizado que falhe para o comportamento desejado.
2. **GREEN:** Implemente o codigo minimo necessario para passar no teste.
3. **REFACTOR:** Limpe o codigo mantendo os testes verdes.
*Proibicao:* Nunca escreva codigo de producao antes do teste salvo autorizacao explicita.

## 2. Debugging Sistematico
1. **Reproduzir e Isolar:** Leia o stack trace completo e reproduza de forma deterministica.
2. **Formular Hipotese:** Identifique a causa raiz antes de propor mudancas.
3. **Corrigir e Provar:** Crie um teste que reproduza o bug, aplique a correcao e valide.
*Proibicao:* Nunca faca tentativas cegas sem diagnosticar a causa raiz.

## 3. Verificacao Antes da Conclusao
Nunca declare uma tarefa como "pronta" sem evidencia real no terminal:
- Rode a suite de testes relevante (`pytest`, `npm test`, `cargo test`, `go test`).
- Rode os linters e verificadores de tipo do projeto.

## 4. Navegacao Inteligente (Graphify antes de Grep)
Se `graphify-out/graph.json` existir, execute `graphify query "<termo>"` ou `graphify explain "<no>"` **ANTES** de buscas amplas com `Grep` ou `Glob`.
- **Fast-Path:** Em tarefas `SIMPLE CODE` ou `SURVEY` restritas a `<= 1` arquivo conhecido, edite/leia diretamente sem overhead de subagentes.
