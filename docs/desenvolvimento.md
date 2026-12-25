# Desenvolvimento

Sem etapa de build e sem dependências para instalar: HTML, CSS e JavaScript direto.

## Rodar

Abrir o `index.html` por `file://` não carrega o WebAssembly. Sirva por HTTP e abra `http://localhost:8000`:

```
python3 -m http.server 8000
```

## Estrutura

```
index.html  404.html  sw.js  manifest.webmanifest   ficam na raiz por exigência do GitHub Pages
css/
  tokens.css         cores, letras, espaços e temas (única fonte de cores)
  style.css          layout e componentes
  motion.css         animações
js/core/             base usada por todas as telas
  main.js            navegação e endereços
  board.js           tabuleiro
  engine.js          worker do Stockfish (fila de 1 análise)
  util.js            FEN/SAN, aberturas, peças penduradas
  motion.js          animações (lógica)
  sprites.js         desenho das peças e do Magno (gerado)
  sound.js           voz, efeitos e músicas (Web Audio, sem arquivos)
  world.js           fundo, estilos escolhidos, Magno flutuante e rosto dos adversários
js/study/            regras de estudo, sem tela
  course.js          curso: disciplinas, próximo passo e provas
  library.js         Biblioteca: dados, progresso, revisão e busca
  skills.js          competências: evidências, nota e recomendação
  srs.js             repetição espaçada
  coach.js           adversários, selos e motivo dos erros, desafio de nível, finais com objetivo
  tower.js           Torre: pontos, cartas, fichas e regras dos andares
  habit.js           meta do dia, missões e o que se ganha
  drills.js          perguntas de Reflexos
  profile.js         perfil e estatísticas (localStorage)
  backup.js          exportar e restaurar
  lessons.js         texto das aulas, ideias de abertura e glossário
js/screens/          uma ou mais telas por arquivo
data/
  library/           conceitos por módulo, exercícios, competências e curso.json
  openings.json      cerca de 3865 aberturas (base lichess), por EPD
  openings-tree.json árvore de lances das aberturas
  puzzles-offline.json  3931 puzzles do lichess (CC0) + 50 mates em 1 gerados; os novos são de uma amostra
                     da base pública com popularidade de 85 ou mais e 300 partidas ou mais, equilibrada por tema e rating
  falas.json         dicas do Magno por tela
  vozes.json         gravação de cada fala, quando existe (feito por tools/voz.py)
engine/  lib/        Stockfish (GPL) e chess.js (BSD-2-Clause)
fonts/  icons/       gerados por tools/pixel.py
test/                testes em Node
docs/                esta documentação
```

## Testes

`academia.js` confere as aulas (posições, lances aceitos, mates) contra as regras e o Stockfish, e a árvore de aberturas contra as regras:

```
node test/academia.js        # mais rápido em três terminais: 0 3, 1 3 e 2 3
node test/progresso.js
node test/design.js
node test/biblioteca.js
node test/professor.js       # com "motor 0" a "motor 3", os adversários jogam entre si
```

`progresso.js` executa a solução de cada puzzle e confere as regras de Elo, notas das competências, diagnóstico, metas, sequência de dias, visualização e backup, e se todos os arquivos do site estão na lista offline de `sw.js`. Arquivo novo precisa entrar nessa lista.

`design.js` confere o contraste das cores nos dois temas (WCAG AA), se há cor fora de `tokens.css`, campo sem rótulo ou ícone inexistente.

`biblioteca.js` joga todas as posições e linhas da Biblioteca pelas regras, confere campos e ligações entre conceitos e valida com o Stockfish as respostas de lance. Exercícios marcados com `"rule": true` pedem um lance de regra ou plano e só têm a legalidade conferida. `node test/biblioteca.js rapido` pula o motor.

## Voz gravada (opcional)

Sem gravação, o Magno murmura. Para gravar as falas fixas de `data/falas.json`, instale a skill [claude-voice](https://github.com/AnimaEcho/claude-voice), salve nela a sua chave do ElevenLabs e escolha uma voz. Depois:

```
python3 tools/voz.py           # quantos caracteres faltam
python3 tools/voz.py gravar    # grava em audio/ e atualiza data/vozes.json
```

A chave fica em `~/.claude/voice`, fora do projeto. Antes de publicar os arquivos, confira se o seu plano do ElevenLabs permite. As falas que mudam (comentário de lance, saudação) continuam no murmúrio.

## Design

A referência é um jogo de 16 bits com as cores da planilha de torneio: tinta azul como identidade, amarelo para a ação principal e o lance atual, rosa para erros. Tudo é feito de pontos quadrados de 3 px (`--px`): bordas grossas, cantos com um ponto a menos (`--notch`), sombra dura e sem desfoque, barras em células. Regras ao mexer na interface:

- Cores, tamanhos e recortes só por `var()` de `css/tokens.css`.
- Botão é contornado por padrão. `.primary` só para a ação principal da tela; `.danger` para o que não tem volta.
- Tela com tabuleiro usa `.study`; tela de texto usa `.doc`. Cada uma abre com `.intro` (título e propósito).
- A letra de pontos (Magnum Pixel) fica em títulos e números, sempre em múltiplos de 10 px, senão borra. Botões e rótulos usam a letra monoespaçada do sistema; texto de leitura, a letra comum do sistema.
- Letra, peças (16x16), Magno (24x24), adversários e ícones (16x16 e 12x12) e ícone do aplicativo são desenhados em `tools/pixel.py`. Para mudar um desenho, edite a grade e rode `python3 tools/pixel.py`; não edite os arquivos gerados. Só o ícone do aplicativo precisa do Pillow.
- Ícones se usam pelos `<symbol>` no começo do `index.html`; peças, por `MC.piece`.
- Até 860 px a navegação desce para o rodapé; a partir de 960 px o painel fica ao lado do tabuleiro.
