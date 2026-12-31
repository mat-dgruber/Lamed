---
name: video-revisao
description: Revisa imagem e som de um vídeo do Lamed ou dos Exploradores antes da prévia, corrige o que encontrar e exporta. Use em pedidos como "revisa a Lição 2", "confere o vídeo antes de eu assistir", "exporta a prévia", "a voz está de um lado só", "o áudio está estourando" ou "vê se sobrou o logo antigo".
---

# Revisão

Procura os problemas antes do Matheus, corrige os que têm resposta certa e entrega a prévia com a lista do que foi achado.

Antes, leia `video-licao/premiere.md`, o perfil do canal (`video-licao/perfis/lamed.md` ou `video-licao/perfis/exploradores.md`) e o andamento da lição. Se o andamento faltar, crie a partir de `video-licao/andamento-modelo.md`.

## Imagem

Veja quadros na entrada, no meio e na saída de cada arte, e em cada emenda entre seções.

- Buraco ou quadro preto.
- Texto, zoom ou música que sobrou da lição anterior.
- Arte sobre rosto ou fora da área segura.
- Texto diferente da fala, erro de português ou referência bíblica trocada.
- Zoom aplicado no take, em vez da camada de ajuste.
- Rosto esticado no meio de um zoom: escala uniforme desligada no Transform. Achou um, confira todos.
- Camada de cor que acaba antes do último take.
- Cada item de "Evitar" e de "Correções aprendidas" do perfil.

**Logo antigo:** abra um quadro de cada arte usada na sequência em que o logo aparece, inclusive vinhetas, nomes e cartela final. O nome do arquivo não prova qual logo está dentro.

## Som

1. Exporte o áudio da sequência e meça:

   ```bash
   python3 .agents/skills/video-revisao/scripts/conferir_audio.py 'ARQUIVO'
   ```

2. Meça também a faixa de voz sozinha, um trecho por seção. A medida do arquivo inteiro é uma média e esconde um trecho com voz de um lado só.
3. Meça a faixa de efeitos e a de trilha sozinhas. `lufs` nulo ou perto de -70 quer dizer faixa muda. Nas faixas sozinhas, ignore `volume_fora`: o alvo vale só para o som completo.
4. Leia a transcrição da sequência final e procure fala duplicada e conversa de bastidor.

| Problema | O que significa | Onde mexer |
| --- | --- | --- |
| `canal_desequilibrado` | Mais de 6 dB entre esquerda e direita | Mapeamento de canais do clipe e tipo da faixa |
| `pico_alto` | Pico acima de -1 dBFS | Ganho do trecho ou limitador na saída |
| `volume_fora` | Som completo fora de -14 LUFS, com folga de 2 | Ganho geral, depois de acertar voz e trilha |
| `sem_audio` | Arquivo sem áudio | Configuração da exportação |

## Corrigir

Corrija sozinho o que tem resposta certa: buraco, sobra evidente, logo, texto, canal, pico e volume. O que muda conteúdo, corte ou estilo vai para a lista, com o tempo. Depois de corrigir, confira de novo o trecho.

## Prévia

Exporte com o nome da lição e a versão, sem substituir a prévia anterior. Confira o arquivo exportado, não só a sequência: duração, imagem, som e o resultado do script.

## Entrega

1. A prévia.
2. O que foi corrigido, com tempo.
3. O que precisa de decisão, com tempo.
4. As medidas de volume, pico e canais.
5. Esta frase, sempre: "Eu meço o som e vejo quadros parados. Só você pode julgar como o som soa e o ritmo do movimento, então assista com fone antes de aprovar."

Peça os ajustes com o tempo do vídeo. Registre cada um na tabela de correções do andamento.
