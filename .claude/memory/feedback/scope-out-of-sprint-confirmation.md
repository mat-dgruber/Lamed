---
name: Sweep leve vs. sweep completo — validar escolha antes de executar
description: Quando o usuário marca um item como "fora do escopo", não trazê-lo pra sprint seguinte sem confirmação explícita ("sweep leve" se aplica só quando usuário aprovar)
type: feedback
---

Quando em um relatório Antigravity um item é marcado como "fora do escopo desta sprint, sujeito à próxima sprint" — **NÃO** trazê-lo automaticamente para o que o usuário chamar de "próximo passo natural". Em 2026-06-18, o sweep dos 10 specs pré-existentes estava marcado como "fora do escopo". Usuário disse:

> "faça Próximo passo natural: adicionar bootstrap de MetaTagsService.init() em app.config.ts + sweep nos 16 specs pré-existentes (assunto para próxima sprint, fora do escopo desta)..."

A leitura do texto era ambígua — "faça X + Y" podia ser interpretado como "faça X e Y". O usuário veio interpretar como "faça X" (e Y continua para a próxima sprint), confirmado por:

> "b" (resposta curta confirmando que queria o sweep também)

**Why:** Foi necessário que o usuário respondesse "b" após eu pausar e perguntar explicitamente. Se eu tivesse trazido para a sprint sem perguntar, eu teria violado o critério que o próprio usuário havia definido ("fora do escopo desta sprint").

**How to apply:**
1. Quando um item foi explicitamente marcado "fora do escopo" no relatório → **pergunte ao usuário** antes de trazê-lo de volta, mesmo que pareça um "próximo passo natural".
2. Ofereça duas ou três opções explícitas no chat (em texto, sem AskUserQuestion deferred tool se ela pode falhar no schema):
   - **A)** só o item estritamente pedido
   - **B)** sweep leve (bootstrap de TestBed sem reescrever specs)
   - **C)** sweep completo (incluindo refactor algum dia)
3. **Sweep leve aprovado** = ajustar TestBed (`provideRouter([])`, `LucideAngularModule.pick({...})`, mock `useValue`) sem reescrever o conteúdo das specs (`should create` continua `should create`). É a opção default quando há dúvida.
4. Não pare só depois de fazer — pare **antes** também para confirmar.
