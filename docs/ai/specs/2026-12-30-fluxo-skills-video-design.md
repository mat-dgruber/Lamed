# Fluxo de skills para os vídeos: desenho

Data: 2026-12-30 · Status: **aprovado pelo Matheus em 2026-12-30**

## 1. O que é e para quê

Um conjunto de skills que repete o que já funcionou na Lição 13, no Lamed1, no vídeo longo e no reels dos Exploradores. Você manda o roteiro, aprova em duas paradas e recebe a prévia, sem explicar de novo o que já ensinou.

**Deu certo se,** na Lição 2, nenhuma correção sua repetir algo que já está no perfil do canal.

**Não faz parte:** publicar no YouTube ou no Instagram por conta própria, gravar locução, substituir sua revisão com som, criar mods do Claude ou mexer no site.

**Seria um fracasso se** deixasse todos os vídeos iguais. O fluxo fixa o processo e a identidade; as ideias visuais nascem de cada roteiro.

## 2. O que as conversas mostraram

| Aconteceu | O que o fluxo faz |
| --- | --- |
| O zoom em camada de ajuste foi explicado na Lição 13 e pedido de novo no Lamed1 | Fica no perfil, lido antes de cada etapa |
| Textos, zooms e músicas da lição anterior sobraram na Lamed13 e na Lamed1 | A decupagem começa listando e tirando as sobras, na cópia |
| Nos Exploradores, a edição foi direto até o fim e voltou com mais de 15 correções | Duas paradas antes da prévia |
| Voz de um lado só e efeitos mudos no reels; faixas mono no vídeo longo | A revisão confere canal e faixa, não só o volume |
| O mesmo som de marca-texto cansou; reverb forte demais; música alta | Regras de som no perfil, com variações |
| Edit Link parou de responder nos três vídeos longos | Roteiro de recuperação único, com o ponto de retomada salvo |
| Logo antigo voltou em uma animação depois da troca | A revisão procura o logo em todas as artes usadas |

## 3. Caminhos avaliados

| Caminho | A favor | Contra |
| --- | --- | --- |
| Uma skill única | Um arquivo só | Pesada, e ruim para pedir só uma etapa |
| Skills soltas | Simples de escrever | A ordem e o contexto ficam por sua conta |
| **Uma que conduz e seis de etapa (escolhido)** | Serve para o vídeo inteiro ou para uma parte | Mais arquivos para manter |

Você aceitou o terceiro caminho e as duas paradas em 30/12.

## 4. Como você usa

- **Vídeo inteiro:** "Vamos editar a Lição 2 do Lamed", com o roteiro.
- **Uma parte:** "faz o som da Lição 2" ou "gera a legenda e a capa".
- **Retomar:** "continua a Lição 2", em qualquer conversa do projeto.

```
Roteiro + takes no Premiere
   │
1. Decupagem ──────────► PARADA 1: corte pronto + lista de ideias visuais
   │
2. Visual, amostras ───► PARADA 2: imagens paradas das animações
   │
3. Visual, animado, com zooms e cor
4. Som
5. Revisão
   │
Prévia ────────────────► você assiste com som e manda os tempos
   │
6. Publicação     7. Cortes verticais
```

Se você disser "vai direto", o fluxo pula as paradas só naquele vídeo.

## 5. As skills

Todas ficam em `.agents/skills/`, valem nas conversas do projeto e no Claude Code do Mac.

| Skill | Recebe | Entrega |
| --- | --- | --- |
| `video-licao` | Canal, lição e roteiro | Conduz as etapas, faz as paradas e mantém o arquivo de andamento |
| `video-decupagem` | Sequência com os takes e roteiro | Cópia na ordem, sem erros, sobras nem buracos; lista do que falta, do que saiu e das cenas divertidas |
| `video-visual` | Cópia decupada e ideias aprovadas | Textos, versículos, leituras, vinhetas, nomes, animações, zooms e cor na sequência |
| `video-som` | Sequência com as artes prontas | Trilha por seção, efeitos e equilíbrio com a voz, em faixas separadas |
| `video-revisao` | Sequência pronta | Lista de problemas com tempo, correções feitas e prévia exportada |
| `video-publicacao` | Vídeo final | Legenda `.srt`, capa, títulos, descrição, capítulos, tags e lista de envio |
| `video-cortes` | Vídeo longo pronto | Reels e Shorts em 9:16 |

`video-visual` e `video-cortes` usam a biblioteca `estudio-visual`, que já existe, em vez de repetir o conteúdo dela.

### Regras de cada etapa

**Decupagem**
- Duplica a sequência e trabalha só na cópia.
- Usa o último take completo, salvo quando outro for melhor. Diferença entre fala e roteiro é normal.
- Mantém cenas descontraídas e as lista na parada 1, em vez de cortá-las em silêncio.
- Confere nomes, lugares e referências bíblicas ditos errado.

**Visual**
- Textos, leituras e cartões de abraços vêm dos modelos (seção 7). Animação nova só para o que o roteiro pede.
- Zoom sempre em camada de ajuste com Transform, abaixo dos textos, com entrada suave e tipo que varia com a frase. Nunca direto no take.
- Cor em uma camada só, até o fim do vídeo.
- Nada cobre rosto. Artes não reaproveitam cenas da abertura no meio do vídeo.
- Três ou mais animações podem ser feitas em paralelo por subagentes, cada um em sua pasta. Só a conversa principal mexe no Premiere.

**Som**
- Trilha por seção, abaixo da voz, com pausa em momento dramático.
- Efeitos com reverb suave e variações quando o som se repete.
- Pode usar música e efeito do catálogo ou criar do zero, o que combinar melhor com a cena. A trilha da rebelião, no Lamed1, é o exemplo: foi composta em cima da fala.
- O que for criado e aprovado entra na biblioteca, marcado como próprio.
- Música de terceiros precisa de nome, autor e licença no catálogo. Sem licença conhecida, avisa antes de usar.

**Revisão**
- Imagem: buracos, sobras, arte sobre rosto, logo antigo, texto igual à fala e à referência, camada de cor até o fim.
- Som: voz nos dois lados, efeitos audíveis, picos, volume geral perto de -14 LUFS, fala duplicada, conversas de bastidor.
- Diz o que foi medido e o que só você pode julgar: som ouvido e ritmo do movimento.

**Publicação**
- A legenda passa por revisão de nomes e vai em `.srt` e `.sbv`, porque o YouTube recusou um `.srt` na Lição 1.
- A opção de público do YouTube é escolha sua em cada canal. Hoje, os Exploradores não são marcados como infantis, então a entrega inclui sugestões de comentário fixado, cards e tela final. Se isso mudar, esses itens saem.
- O envio e o botão de publicar são seus.

**Cortes**
- Escrita por último, com o que der certo nos cortes que estão sendo feitos agora.

## 6. Perfis e andamento

**Perfil de cada canal** (`video-licao/perfis/lamed.md` e `exploradores.md`): cores, fonte, quadros, vinhetas, zoom, som, tom e o que evitar. As cores e a fonte do Lamed continuam em `docs/brand-guideline.md`; o perfil só aponta para lá.

**O repositório é público.** Por isso, o perfil leva só regras de edição. Roteiros, nomes dos abraços, dados de apresentadores e novidades não lançadas ficam no Drive e nunca entram nas skills.

**Premiere** (`video-licao/premiere.md`): como conectar, recuperar o Edit Link, guardar cópia, usar faixas e nomear camadas. As sete skills leem o mesmo arquivo.

**Andamento** (`andamento.md`, na pasta da lição no Drive): etapa atual, sequência de trabalho, decisões e pendências. É o que permite retomar em outra conversa.

## 7. Aprendizado, modelos e piloto

Você aprovou as três em 30/12.

1. **Aprender com suas correções.** Cada ajuste que você pedir entra no perfil do canal, sem você precisar confirmar um por um. O que só vale para uma cena entra como exemplo daquele vídeo, não como regra geral. No fim de cada vídeo, você recebe a lista do que entrou e pode tirar o que quiser.
2. **Biblioteca de modelos, montada aos poucos.** Nomes, vinhetas, textos, leituras, cartões de abraços e efeitos aprovados ficam em `_assets/Modelos`, no Drive, com o logo novo, e só o conteúdo muda. O repositório guarda só o catálogo. Começa com as peças já aprovadas da temporada e cresce a cada vídeo.
3. **Lição 2 como piloto,** com ajustes nas skills antes de adotar o fluxo nos dois canais.

## 8. Segurança do seu projeto

- Antes de cada etapa, uma cópia do projeto do Premiere.
- Antes de cada mudança, relê a sequência, porque você costuma editar ao mesmo tempo. Se algo mudou, mantém a sua versão e avisa.
- Salva o projeto ao fim de cada etapa. Na Lição 13 isso ficava com você; no Lamed1 passou a ser automático.
- Nunca apaga artes ou takes. Versões antigas ficam guardadas.
- Se uma conversa já estiver usando o Premiere, a outra espera.

## 9. Ordem de construção

1. **Base:** perfis, `premiere.md`, `video-licao`, `video-decupagem` e `video-revisao`.
2. **Criação:** levantar os arquivos editáveis no Mac, abrir o catálogo com as peças já aprovadas, `video-visual` e `video-som`.
3. **Saída:** `video-publicacao` e, depois dos cortes em andamento, `video-cortes`.
4. **Piloto na Lição 2** e ajustes. A biblioteca continua crescendo a cada vídeo.

As partes 1 a 3 entram em PRs separados. Para voltar atrás, basta reverter o PR: as skills não alteram o app nem os projetos existentes.

## 10. Auditoria de riscos

O `plan_critic.py`, citado no `AGENTS.md`, não existe no repositório. Fiz a revisão à mão, com os mesmos critérios: pontos cegos, modos de falha e volta atrás.

| Risco | Resposta |
| --- | --- |
| Perfil expor dado pessoal em repositório público | Só regras de edição entram; o resto fica no Drive |
| Skill nova e `estudio-visual` disputarem o mesmo pedido | Lição e etapas de edição vão para `video-*`; peça avulsa continua no `estudio-visual`. Testar com frases reais |
| Perfil crescer e virar uma lista contraditória | Regra nova substitui a antiga; a lista do que entrou vai para você no fim de cada vídeo |
| Arquivos editáveis incompletos no Drive | O levantamento vem antes dos modelos; o que faltar é refeito no primeiro uso |
| Edit Link travar no meio | Andamento salvo por etapa, com roteiro de recuperação |
| Mac desligado | Roteiro, ideias, amostras e textos seguem na nuvem; montagem e som esperam |
| Pasta do trimestre mudar | O caminho dos modelos fica em um lugar só, no perfil |

**Ainda não verifiquei:** o que há na pasta "Arquivos para editar" do Drive e quais artes dos Exploradores têm arquivo editável. Isso muda o tempo da parte 2, não o desenho.

**Veredito:** pode seguir para o plano, com o levantamento dos arquivos antes dos modelos.
