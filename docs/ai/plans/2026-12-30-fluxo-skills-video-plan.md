# Fluxo de skills para os vídeos: plano de construção

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Criar sete skills que levam um vídeo do Lamed ou dos Exploradores do roteiro à publicação, com duas paradas para aprovação.

**Architecture:** `video-licao` conduz e guarda o que é comum (perfis, regras do Premiere, modelo de andamento, catálogo). As outras seis cuidam de uma etapa cada e leem esses arquivos comuns. Só o que é mecânico vira script: medir áudio e conferir legenda.

**Tech Stack:** Markdown (`SKILL.md`), Python 3 só com biblioteca padrão, `ffmpeg`/`ffprobe`, extensão Edit Link no Mac.

**Spec:** `docs/ai/specs/2026-12-30-fluxo-skills-video-design.md`

**Status:** aprovado pelo Matheus em 2026-12-30

## Global Constraints

- Tudo em `.agents/skills/` (`.claude/skills` já aponta para lá), em pt-BR.
- Repositório público: só regras de edição. Nada de roteiro, nome de abraço, dado de apresentador, link do Drive ou novidade não lançada.
- Cada `SKILL.md` com até 150 linhas e `description` com até 1024 caracteres, com frases que o Matheus usaria.
- Cores e fonte do Lamed vêm de `docs/brand-guideline.md`; não copiar.
- Sem dependência nova e sem versionar vídeo ou áudio.
- Duas paradas: depois da decupagem, com as ideias visuais; e nas amostras paradas. "Vai direto" vale só para aquele vídeo.
- Publicar no YouTube ou no Instagram é sempre do Matheus.
- Commits em Conventional Commits, assunto em pt-BR.

## Review Focus

1. Pedido sem roteiro: a skill pede o roteiro e não inventa um. (Tarefa 2)
2. "Faz o som da Lição 2" sem arquivo de andamento: funciona sozinha e cria o arquivo. (Tarefa 2)
3. Matheus editou a sequência no meio: a versão dele fica, e a skill avisa. (Tarefa 1)
4. Voz em um canal só, com volume geral normal: a conferência reprova. (Tarefa 4)
5. Legenda com BOM, CRLF ou falas sobrepostas: o BOM e o CRLF são aceitos, a sobreposição é apontada. (Tarefa 7)

## Arquivos

| Arquivo em `.agents/skills/` | Papel |
| --- | --- |
| `video-licao/SKILL.md` | Conduz as etapas e as paradas |
| `video-licao/perfis/lamed.md`, `perfis/exploradores.md` | Regras de cada canal |
| `video-licao/premiere.md` | Conexão, cópias, faixas, recuperação |
| `video-licao/andamento-modelo.md` | Modelo do arquivo que vai para a pasta da lição |
| `video-licao/catalogo.md` | Lista de modelos, músicas e efeitos |
| `video-licao/tests/test_skills_video.py` | Confere estrutura e privacidade |
| `video-decupagem/`, `video-visual/`, `video-som/`, `video-cortes/` | Um `SKILL.md` cada |
| `video-revisao/` | `SKILL.md` e `scripts/conferir_audio.py` |
| `video-publicacao/` | `SKILL.md` e `scripts/legenda.py` |

Também mudam `estudio-visual/SKILL.md` e `CHANGELOG.md`.

---

## PR 1: base

### Tarefa 1: perfis, Premiere e teste de estrutura

**Produces:** os caminhos `video-licao/perfis/<canal>.md` (`lamed` ou `exploradores`), `video-licao/premiere.md` e `video-licao/andamento-modelo.md`, que todas as skills citam.

- [ ] Escrever `test_skills_video.py` (`unittest`), que percorre as pastas `video-*` existentes:
  - `test_frontmatter`: `name` igual à pasta; `description` não vazia, com até 1024 caracteres e sem `<` ou `>`.
  - `test_tamanho`: `SKILL.md` com até 150 linhas.
  - `test_links`: todo caminho entre crases que termina em `.md` ou `.py` e começa com `video-`, `estudio-visual/`, `docs/`, `scripts/` ou `perfis/` existe.
  - `test_privacidade`: nenhum arquivo contém `drive.google.com`, `docs.google.com`, endereço de e-mail ou `cmsg_`.
  - `test_base`: os quatro arquivos comuns existem.
- [ ] Rodar `python3 -m unittest discover -s .agents/skills/video-licao/tests -v`. Esperado: `test_base` falha.
- [ ] Escrever `perfis/lamed.md`:
  - **Quadros:** O Gancho, Roteiro Original, Por Trás da História, Você Sabia?, O Livro Falou Comigo, Plot Twist, Abraços.
  - **Visual:** lente na abertura e nas seções; livro pop-up em O Livro Falou Comigo e no máximo em um momento especial; papel recortado com sombra e profundidade; frases em tiras de papel com marca-texto; Bíblia em pergaminho; leituras acendendo com a voz.
  - **Evitar:** cenas da abertura repetidas no meio; ripas; fundo branco chapado.
- [ ] Escrever `perfis/exploradores.md`:
  - **Quadros:** Partiu aventura!, De olho no mapa, Descobertas do Explorador, Na Sua Jornada, Missão do Explorador, Tesouro Encontrado.
  - **Visual:** componentes, cores e fontes do reels de anúncio; logo oficial novo; balões nas ironias; muitos zooms.
  - **Conteúdo:** fala livre em relação ao roteiro; manter humor e bastidores engraçados; música some em momento dramático.
  - **Evitar:** monstrinhos para dificuldades; banner sobre rosto; rosa em afeto entre irmãos; legenda de fala só na abertura; cena rápida demais para entender.
  - **YouTube:** a opção de público é decisão do Matheus; hoje ele não marca como infantil.
- [ ] Nos dois perfis, repetir o que vale para ambos: zoom em camada de ajuste com Transform, entrada suave, tipo conforme a frase e saída com zoom out; cor em uma camada sobre tudo; reverb suave; variações de som repetido; música abaixo da voz. Terminar com a seção "Correções aprendidas", com data e vídeo.
- [ ] Escrever `premiere.md`, com estas regras:
  - Conferir projeto e sequência ativos. Outra conversa pode estar usando o Premiere; nesse caso, esperar.
  - Guardar cópia do projeto antes de cada etapa e salvar no fim dela.
  - Reler a sequência logo antes de escrever. Se mudou, manter a versão do Matheus, ajustar os tempos e avisar.
  - Ordem das faixas de vídeo: takes, cor, zoom, animações, textos. Voz, efeitos e trilha em faixas de áudio separadas e estéreo; faixa mono achata o som.
  - Cor de etiqueta só muda no arquivo do projeto: definir antes de colocar na linha do tempo.
  - Se o Edit Link parar: procurar aviso aberto, reabrir em Janela > Extensões > Edit Link, reiniciar o Premiere. Se a exportação de áudio travar, procurar fades soltos.
  - Nunca apagar arte ou take.
- [ ] Escrever `andamento-modelo.md`: canal, lição, projeto, sequência de trabalho, etapa atual, paradas aprovadas, decisões, pendências, correções do vídeo.
- [ ] Rodar o teste. Esperado: OK. Commit: `feat(skills): adicionar perfis dos canais e regras do Premiere`.

### Tarefa 2: `video-licao`

**Consumes:** arquivos da Tarefa 1. **Produces:** a ordem `video-decupagem` → parada 1 → `video-visual` → parada 2 → `video-visual` → `video-som` → `video-revisao` → prévia → `video-publicacao` / `video-cortes`.

- [ ] Escrever `SKILL.md` com:
  - **Início:** identificar canal e lição. Sem roteiro, pedir e parar. Sem andamento, criar a partir do modelo.
  - **Paradas:** a 1 traz o corte, o que saiu, as cenas divertidas e as ideias visuais com tempo; a 2 traz imagens paradas. Amostra aprovada pode ser animada sem nova pergunta.
  - **Etapa avulsa:** cada skill lê perfil, Premiere e andamento por conta própria e cria o andamento se faltar.
  - **Aprendizado:** toda correção vai na hora para o andamento. No fim do vídeo, as gerais entram em "Correções aprendidas" por PR, e a lista vai para o Matheus. Regra nova substitui a antiga.
  - **Mac desligado:** adiantar roteiro, ideias, amostras e textos; deixar montagem e som na fila.
- [ ] Conferir quatro frases contra as descrições: "Vamos editar a Lição 2 do Lamed" → `video-licao`; "faz o som da Lição 2" → `video-som`; "tira os erros e põe na ordem" → `video-decupagem`; "faz um GC para este verso" → `estudio-visual`.
- [ ] Em `estudio-visual/SKILL.md`, acrescentar no início: vídeo de lição inteiro ou etapa dele começa em `video-licao`; peça avulsa continua ali.
- [ ] Rodar o teste e fazer commit: `feat(skills): adicionar video-licao`.

### Tarefa 3: `video-decupagem`

- [ ] Escrever `SKILL.md`: duplicar a sequência; listar e tirar sobras da lição anterior na cópia; transcrever; comparar com o roteiro; usar o último take completo, salvo outro melhor; tirar erros, repetições, conversas e buracos; manter o humor; transcrever de novo a cópia para conferir emendas; marcar as seções.
- [ ] Definir a entrega: duração antes e depois, tabela de seções com tempo, o que falta gravar, o que está fora do roteiro, cenas divertidas, nomes e lugares a confirmar, ideias visuais em ordem de prioridade.
- [ ] Rodar o teste e fazer commit: `feat(skills): adicionar video-decupagem`.

### Tarefa 4: `video-revisao`

**Produces:** `conferir_audio.py ARQUIVO`, que imprime JSON com `lufs`, `pico_db`, `esquerda_db`, `direita_db` e `problemas`; sai com 0 se `problemas` estiver vazio e 1 se não.

- [ ] Escrever `tests/test_conferir_audio.py`, gerando áudio com `ffmpeg` em pasta temporária:
  - tom igual nos dois canais: sem `canal_desequilibrado`;
  - tom só no canal esquerdo: `canal_desequilibrado` e saída 1;
  - tom em 0 dBFS: `pico_alto`;
  - arquivo sem áudio: `sem_audio` e saída 1.
- [ ] Rodar e ver falhar. Implementar com os filtros `ebur128` e `astats`. Limites: diferença entre canais acima de 6 dB, pico acima de -1 dBFS, volume geral fora de -14 ± 2 LUFS (`volume_fora`).
- [ ] Escrever `SKILL.md` com a lista de imagem e de som do desenho, a busca do logo antigo em todas as artes usadas, a exportação da prévia e a frase obrigatória sobre o que não dá para julgar: som ouvido e ritmo.
- [ ] Rodar todos os testes. Atualizar `CHANGELOG.md` em `[Unreleased]`. Commit: `feat(skills): adicionar video-revisao`. Abrir o PR 1.

## PR 2: criação

### Tarefa 5: levantamento e catálogo

- [ ] No Mac, sem alterar nada, listar as peças da temporada, a pasta "Arquivos para editar" e as artes dos Exploradores. Anotar quais têm arquivo editável e qual logo usam.
- [ ] Escrever `catalogo.md` com três tabelas: modelos (nome, canal, uso, editável, o que muda), músicas (nome, autor, licença, uso) e efeitos (nome, uso, variações). Licença sem confirmação fica como "a confirmar". O que foi criado aqui fica como "próprio".
- [ ] Copiar as peças aprovadas para `_assets/Modelos`, sem mover nem apagar as originais, porque o Premiere depende do caminho.
- [ ] Rodar o teste e fazer commit: `docs(skills): adicionar catálogo de modelos e sons`.

### Tarefa 6: `video-visual` e `video-som`

- [ ] Escrever `video-visual/SKILL.md` em duas fases:
  - **Amostras:** imagens paradas sobre o quadro real, para a parada 2.
  - **Animação:** modelos primeiro, animação nova pela skill indicada no `estudio-visual`, tempos pela palavra falada, zoom, cor e conferência de quadros na entrada, no meio e na saída.
  - Com três ou mais animações, usar subagentes em pastas separadas; só a conversa principal mexe no Premiere.
- [ ] Escrever `video-som/SKILL.md`: clima por seção; escolher do catálogo ou criar do zero; efeitos por movimento, com variações; música abaixo da voz, subindo nas pausas; amostra em áudio quando a trilha for nova; rodar `video-revisao/scripts/conferir_audio.py`.
- [ ] Rodar o teste, atualizar o `CHANGELOG.md` e fazer commit: `feat(skills): adicionar video-visual e video-som`. Abrir o PR 2.

## PR 3: saída

### Tarefa 7: `video-publicacao`

**Produces:** `legenda.py ENTRADA.srt --sbv SAIDA.sbv`, que confere a legenda e grava o `.sbv`; sai com 1 se houver problema.

- [ ] Escrever `tests/test_legenda.py`: arquivo com BOM e CRLF é aceito; `00:00:01,000 --> 00:00:02,500` vira `0:00:01.000,0:00:02.500`; falas sobrepostas, fim antes do início e fala vazia são apontados com o número da fala.
- [ ] Rodar e ver falhar. Implementar `ler_srt(texto: str) -> list[Fala]`, `problemas(falas) -> list[str]` e `para_sbv(falas) -> str`.
- [ ] Escrever `SKILL.md`: legenda com nomes revisados, em `.srt` e `.sbv`; capa com momento real da gravação, sem retocar rosto; seis títulos, três descrições, capítulos e tags; crédito das músicas; comentário fixado, cards e tela final, salvo se o vídeo for marcado como infantil; lista de envio, começando por "Não listado".
- [ ] Rodar os testes e fazer commit: `feat(skills): adicionar video-publicacao`.

### Tarefa 8: `video-cortes`

**Depende de:** os cortes verticais em andamento terem sido entregues e comentados pelo Matheus.

- [ ] Ler aquela conversa e registrar o que ele aprovou e corrigiu.
- [ ] Escrever `SKILL.md`: critério para escolher trechos, enquadramento de um e de dois apresentadores, artes refeitas em 9:16, legenda, capa e corte 3:4 da grade. Para o Claude Shorts, apontar para a seção dele no `estudio-visual`.
- [ ] Rodar o teste, atualizar o `CHANGELOG.md` e fazer commit: `feat(skills): adicionar video-cortes`. Abrir o PR 3.

## Piloto: Lição 2

### Tarefa 9

- [ ] Rodar `video-licao` com o roteiro e os takes da Lição 2.
- [ ] Separar as correções em duas listas: já estava no perfil e novidade. Meta: nenhuma na primeira.
- [ ] Ajustar skills e perfis em um PR e enviar a lista ao Matheus antes de adotar o fluxo nos dois canais.

## Riscos e volta atrás

- Cada PR funciona sozinho: depois do PR 1, já dá para decupar e revisar.
- Reverter um PR desfaz tudo dele. Nenhuma tarefa altera o app.
- Se o piloto for antes do PR 3, publicação e cortes seguem como hoje.
- Auditoria feita à mão: a skill `/plan-criticize` não existe no repositório.
