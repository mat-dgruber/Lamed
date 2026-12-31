---
name: video-licao
description: Conduz a edição de um vídeo de lição do Lamed ou do Lamed Exploradores, do roteiro à prévia, e guarda as regras de cada canal. Use quando o pedido for o vídeo inteiro ou a retomada dele, como "vamos editar a Lição 2 do Lamed", "chegou o roteiro dos Exploradores", "continua a Lição 2", "em que pé está o vídeo", "vai direto", e quando o Matheus corrigir algo que deva valer para os próximos vídeos.
---

# Vídeo de lição

Conduz as etapas, faz as duas paradas e mantém o andamento. Cada etapa tem a sua skill.

## Início

1. Identifique canal e lição. Se o pedido não disser e o projeto aberto não mostrar, pergunte.
2. Procure `andamento.md` na pasta da lição. Se existir, retome da etapa registrada.
3. Sem andamento, confira o roteiro. **Sem roteiro, peça e pare**: não escreva um nem deduza pelos takes.
4. Crie o andamento a partir de `video-licao/andamento-modelo.md`.
5. Leia o perfil do canal, `video-licao/perfis/lamed.md` ou `video-licao/perfis/exploradores.md`, e `video-licao/premiere.md`.

## Ordem

| # | Etapa | Skill | Termina com |
| --- | --- | --- | --- |
| 1 | Decupagem | `video-decupagem` | **Parada 1** |
| 2 | Amostras | `video-visual` | **Parada 2** |
| 3 | Animação, zoom e cor | `video-visual` | Artes na sequência |
| 4 | Som | `video-som` | Trilha e efeitos na sequência |
| 5 | Revisão | `video-revisao` | Prévia para o Matheus |
| 6 | Publicação | `video-publicacao` | Pacote de envio |
| 7 | Cortes | `video-cortes` | Reels e Shorts |

Se a skill da etapa ainda não existir, faça a etapa pelo perfil e, para as artes, pela skill `estudio-visual`. As paradas continuam valendo.

## Paradas

**Parada 1, depois da decupagem.** Leve o corte pronto, o que saiu, as cenas divertidas e a lista de ideias visuais com o tempo de cada uma. Só comece as amostras depois do ok.

**Parada 2, nas amostras.** Leve imagens paradas, sobre o quadro real do vídeo. Só anime depois do ok. Amostra aprovada é animada sem nova pergunta; se ele aprovar uma parte, siga com ela e refaça o resto.

Enquanto espera, adiante só o que não depende da resposta, como nomes a conferir e textos de publicação.

"Vai direto" pula as paradas daquele vídeo. Registre no andamento. No próximo vídeo, elas voltam.

Publicar no YouTube ou no Instagram é sempre do Matheus, inclusive com "vai direto".

## Etapa avulsa

"Faz o som da Lição 2" vai direto para a skill da etapa. Ela lê o perfil, o `video-licao/premiere.md` e o andamento por conta própria. Se o andamento faltar, crie com o que der para ver no projeto, marque o que não souber como "não sei" e siga.

## Correções

1. Registre toda correção na hora, na tabela do andamento, com data e tempo do vídeo.
2. Marque se ela já estava no perfil. Se estava, a falha foi de leitura: corrija e procure o mesmo erro no resto do vídeo.
3. No fim do vídeo, leve as que valem para os próximos à seção "Correções aprendidas" do perfil, por pull request. O que só valeu para uma cena fica no andamento.
4. Regra nova substitui a antiga. Não deixe duas que se contradizem.
5. Peça aprovada que pode servir de novo: primeiro a cópia em `Modelos`, depois a linha em `video-licao/catalogo.md`, no mesmo pull request das correções e a partir da versão atual da `main`. Confira se cada linha nova tem o arquivo na pasta.
6. Envie ao Matheus a lista do que entrou, para ele tirar o que quiser.

O repositório é público. No perfil entram só regras de edição: nada de roteiro, nome de abraço, dado de apresentador, link do Drive ou novidade não lançada.

## Mac desligado

Adiante roteiro, ideias, amostras e textos. Anote montagem, som e exportação em "Na fila, esperando o Mac" e diga ao Matheus o que está esperando.

## Ao fim de cada etapa

Salve o projeto, atualize o andamento e responda com o resultado, o que falta e o que você precisa dele, se precisar.
