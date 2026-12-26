# Conteúdo

## Acrescentar conteúdo

O conteúdo fica fora do código. Para um conceito novo, acrescente um objeto ao arquivo do módulo em `data/library/` e ligue-o a uma competência em `competencies.json`. Para um módulo novo, crie o arquivo, registre-o em `modules` de `data/library/index.json` e na lista de `sw.js`. Depois rode `node test/biblioteca.js`.

- `start` é uma FEN completa ou os lances desde a posição inicial, em notação internacional.
- Exemplo: `line` são os lances mostrados e `marks`, as casas destacadas. Com `game` e `ply`, mostra uma das partidas de `index.json`.
- Exercício: `kind` é `move` (`accept` com os lances aceitos e `then` com a continuação, resposta e lance alternados), `square` (`squares`) ou `choice` (`options` e `right`). `task` é o número do desafio em `challenges`.
- `treino.json` guarda os exercícios de tabuleiro de cada tópico. Não edite à mão: `node tools/treino.js` escolhe os puzzles por tema, lê posições reais e calcula cada resposta pelas regras do jogo. Uma receita nova entra lá, com `say` (puzzles) ou `scan` (perguntas sobre a posição).
- `fixacao.json` guarda o passo a passo e três perguntas de ideia de cada tópico. O texto fica em `tools/fixacao/*.txt`; depois de editar, rode `python3 tools/fixacao.py`.
- Os exercícios "ponha em ordem" e "de memória" não são escritos: `library.js` os monta com os lances do exemplo. Um tópico só precisa do exercício do módulo para ser dominado; os outros treinam, e o que você errar volta na revisão.
- `pratica.json` guarda exercícios extras: o mesmo formato, mais `concept` (o conceito treinado) e `level` (1 a 5). Eles aparecem em Desafios, no Diagnóstico e nas notas, mas não são exigidos para dominar o conceito. As posições vêm dos puzzles do lichess (CC0) e de finais gerados, com respostas calculadas pelo Stockfish. Os de id `pr-liv-` são perguntas escritas para o projeto.
- `integrados.json` guarda as posições em etapas: `start`, `level` e `steps`, cada etapa com `comp` (a competência que ela mede).

Todo conceito precisa estar em uma disciplina. Em `curso.json`, `topics` aceita uma subcategoria inteira (`"taticas/linhas"`) ou um conceito (`"centro"`), que então sai da subcategoria dele. `pass` é a parte de acertos para aprovar e `questions`, o tamanho da prova. `node test/progresso.js` avisa se um conceito ficou fora do curso ou antes do que ele exige. As paradas da trilha saem sozinhas dessa ordem, de dois ou três tópicos cada (`split` em `course.js`).

## Livros estudados

39 conceitos e 88 exercícios nasceram do estudo destes livros. O site usa as ideias, com texto e posições próprios: nenhum trecho foi copiado e nenhuma tradução dos livros é publicada. O que cada um ensinou aparece no site, em Biblioteca, "Livros estudados" (`books` em `curso.json`).

- Thomas Engqvist, *300 Most Important Chess Positions*: duas fraquezas, espaço e trocas, peões e a cor do bispo, cavalo e tempo, peão passado com damas, quatro contra três.
- Andrew Soltis, *La estructura de peones en ajedrez*: mudança de estrutura, Caro-Kann e Eslava, Maróczy, Scheveningen, buraco em d5, Carlsbad, Índia do Rei e Stonewall.
- Matthew Sadler e Natasha Regan, *Game Changer*: avanço do peão da torre, restrição do rei, coluna e diagonal, troca do defensor das casas.
- Max Euwe, *Trattato di scacchi*: avaliar antes de planejar, lances de peão no roque.
- Yasser Seirawan e Jeremy Silman, *Xadrez Vitorioso: Táticas*: sinais de combinação, ruptura para promover.
- Ludek Pachman, *Estratégia Moderna no Xadrez*: peões pendentes, pequeno centro, escolha do plano, equilíbrio, trocas desiguais e outros.
- Orfeu D'Agostini, *Xadrez Básico*: contagem, avanço e4-e5, xeques pelo lado longo e notação descritiva.
- *Introdução ao Xadrez* (apostila): tempo.
- Garry Kasparov, *O Teste do Tempo* (lido em parte): revisar a própria análise e simplificar a posição ganha.

Os cinco primeiros foram lidos por seleção das frases que ensinam princípios, não de capa a capa.
