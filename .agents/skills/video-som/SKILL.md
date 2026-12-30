---
name: video-som
description: Monta a trilha e os efeitos sonoros de um vídeo de lição do Lamed ou dos Exploradores e equilibra tudo com a voz. Use em pedidos como "faz o som da Lição 2", "põe música", "a música está alta", "cria uma trilha para essa cena", "coloca os efeitos nas animações" ou "esse som está repetitivo".
---

# Som

Põe música e efeitos a serviço da fala, em faixas separadas da voz.

Antes, leia `video-licao/premiere.md`, a seção "Som" do perfil do canal (`video-licao/perfis/lamed.md` ou `video-licao/perfis/exploradores.md`), `video-licao/catalogo.md` e o andamento da lição. Se o andamento faltar, crie a partir de `video-licao/andamento-modelo.md`.

Se ainda houver arte por entrar, faça só a trilha, registre no andamento "efeitos pendentes" e não siga para a revisão. Os efeitos dependem do tempo final das animações.

## Trilha

1. **Mapa.** Monte uma tabela com seção, início, fim, clima e música. Marque os trechos sem música: momento dramático, oração ou silêncio que pesa.
2. **Escolher ou criar.** Use o catálogo quando o clima combinar. Crie do zero quando a cena tiver viradas que a música precisa acompanhar.
3. **Licença.** Música de terceiros só entra com nome, autor e licença que cubra o uso do canal, inclusive publicação em nome de organização. Dar o crédito não basta quando a licença pede plano pago. Se faltar algum desses dados ou o uso não estiver coberto, avise e use uma alternativa própria. Registre o crédito exigido no andamento, para a descrição do vídeo.
4. **Encaixar.** Comece em ponto forte da música, não sempre no segundo zero. Troque de música na troca de seção, com entrada e saída suaves.
5. **Amostra.** Trilha nova, criada ou nunca usada no canal, vai antes em um trecho de 20 a 30 segundos com a voz. Siga nas outras seções enquanto espera. "Vai direto" dispensa a amostra.

## Efeitos

- Um efeito por movimento que importa: entrada, batida, revelação, saída. Movimento pequeno fica mudo.
- O som começa com o movimento, e o pico cai no quadro do impacto.
- Som que se repete alterna gravações e varia um pouco o tom e o volume. Não use o mesmo arquivo duas vezes seguidas.
- Reverb suave e igual para os efeitos da mesma cena.
- A regra de licença vale também para efeito. Origem "a confirmar" no catálogo: confirme com o Matheus ou crie outro.
- Efeito não cobre palavra. Se cair em cima da fala, abaixe ou adiante.

## Equilíbrio

Pontos de partida, tirados da Lição 1. Ajuste pelo que medir:

| Ajuste | Valor |
| --- | --- |
| Volume da música no Lamed | Perto de -37 LUFS |
| Volume da música nos Exploradores | Perto de -31 LUFS |
| Subida nas pausas da fala | 4 dB no Lamed, até 9 dB nos Exploradores |
| Espaço para a voz na música | Corte de 4 a 5 dB entre 1 e 4 kHz |
| Reverb nos efeitos | 12 a 15% do sinal |

Esses volumes valem com a voz no nível da Lição 1. Meça a voz da seção primeiro e mantenha a música pelo menos 15 dB abaixo dela durante a fala. Se o Matheus disser que a música está alta, abaixe no vídeo todo, não só no trecho citado.

## Montar e medir

1. Voz, efeitos e trilha em faixas separadas, todas estéreo.
2. Exporte o som completo e cada faixa sozinha e meça:

   ```bash
   python3 .agents/skills/video-revisao/scripts/conferir_audio.py 'ARQUIVO'
   ```

3. Exporte e meça também voz e música sozinhas em cada seção. O script dá uma média por arquivo, então a faixa inteira não mostra a distância de cada trecho.
4. Corrija canal, pico e volume pela tabela da `video-revisao`. Faixa sozinha pode ficar fora do volume final; faixa muda, não.
5. Confira se cada peça da lista do andamento tem o seu efeito ou está marcada como muda.

## Entrega

1. A tabela de seções com música, autor e licença.
2. O que foi criado do zero.
3. As medidas do som completo e a distância entre voz e música em cada seção.
4. Os créditos que precisam ir na descrição.
5. O aviso de que o som foi medido, não ouvido.

Salve o projeto, atualize o andamento e siga para a `video-revisao` quando não houver efeito pendente.
