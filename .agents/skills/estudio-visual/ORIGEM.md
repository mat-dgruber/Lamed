# Origem da biblioteca

Cópias sem alteração de conteúdo, tiradas em 2026-12-30, salvo o `package-lock.json` do Claude Shorts, atualizado com `npm audit fix`. A licença de cada pacote está na pasta dele.

| Pacote | Commit | Licença | Entraram | Ficaram de fora |
| --- | --- | --- | --- | --- |
| [iart-ai/motion-skills](https://github.com/iart-ai/motion-skills) | `eaa7341` | MIT | 8 | `remotion-video` (repete o HyperFrames), `repo-launch-video` |
| [charlie947/motion-graphics-skills](https://github.com/charlie947/motion-graphics-skills) | `d99fc1b` | MIT | 11 | `brand-intake` (altera o `CLAUDE.md`; o guia de marca já existe), `newsletter-promo`, `model-showdown`, `motion-prompt-writer` |
| [artemnovitckii/claude-animation-skills](https://github.com/artemnovitckii/claude-animation-skills) | `e225238` | MIT; fontes OFL | 14 e o `kit` | `anthropic`, `dan-koe` |
| [CloudAI-X/threejs-skills](https://github.com/CloudAI-X/threejs-skills) | `9dd1234` | MIT | 17 | `threejs-react-three-fiber` (o app é Angular) |
| [heygen-com/hyperframes](https://github.com/heygen-com/hyperframes) | `ad797fc` | Apache 2.0 | 5 | `media-use` (serviço pago da HeyGen e orientação de não informar preços), `figma`, `slideshow`, `remotion-to-hyperframes`, `agent-wrapped`, testes |
| [AgriciDaniel/claude-shorts](https://github.com/AgriciDaniel/claude-shorts) | `a369fad` | MIT; fontes OFL; depende do Remotion, com licença própria | 1 | instaladores (`setup.sh`, `install.sh`), trocados por `scripts/preparar-shorts.sh` |
| [kajisho5/ffmpeg-skill](https://github.com/kajisho5/ffmpeg-skill) | `7e14f32` | MIT | 1 | |

## Avaliados e não incluídos

| Item | Motivo |
| --- | --- |
| openai/whisper, yt-dlp/yt-dlp | São programas, não skills. Instale no computador se precisar |
| kurbaitaev/ghost-editor | Só para Mac com Apple Silicon, cerca de 4 GB; a checagem opcional envia quadros ao Google |
| LPengYang/MotionClone | Código de pesquisa, sem licença, exige GPU |
| zhuyansen/awesome-claude-video-skills | Lista de links |
| Jeffallan `game-developer` (artigo da Snyk) | Voltada a Unity e Unreal |
| Demais do artigo da Snyk | Blender, CAD e React Three Fiber, fora do que o projeto usa; `three-agent-skills` e `dominations` não têm licença |

## Atualizar

Copie de novo a pasta da skill a partir do repositório de origem, leia o diff (texto e scripts) antes de versionar e troque o commit acima. Não use `npx skills add` nem `hyperframes skills update` aqui: eles instalam tudo, fora desta estrutura.
