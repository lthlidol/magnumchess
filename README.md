# MagnumChess

Plataforma de estudo de xadrez que roda no navegador, sem conta e sem servidor. O motor (Stockfish) roda local via WebAssembly. Feita para **aprender e evoluir** — entender *por que* um lance é bom, não só qual é. Não é ferramenta de trapaça: o tabuleiro é seu, não há sobreposição em partidas ao vivo de terceiros.

**Site:** https://lthlidol.github.io/magnumchess/

## Navegação (5 pilares)

- **Academia** — Aulas, Biblioteca, Aberturas e Glossário.
- **Treinamento** — Puzzles, Desafios e Laboratório de posições.
- **Inteligência** — Diagnóstico, Visualização e Cálculo.
- **Competição** — jogar contra o motor, Análise e Revisão de partidas.
- **Evolução** — Competências, Perfil e Diário.

## O que já funciona

- **Início:** uma posição de mate em 1 por dia e o que estudar em seguida.
- **Aulas:** 18 aulas interativas em trilha (Iniciante, Intermediário, Avançado e Finais). Os exercícios são resolvidos no tabuleiro, com dica em dois níveis; a maioria dos finais pode ser praticada contra o motor. O progresso fica no Perfil.
- **Biblioteca:** 196 conceitos em seis módulos (Fundamentos, Táticas, Estratégia, Aberturas, Meio-jogo e finais, Pensamento e prática). Cada um traz definição, nome internacional, nível, pré-requisitos, exemplo lance a lance no tabuleiro, erro comum, resumo e exercícios. Busca em português ou inglês e filtros por módulo, nível, tipo, peça e situação.
- **Desafios:** 20 tipos de exercício (mate, garfo, cravada, melhor troca, único lance defensivo, padrão de final e outros), tirados da Biblioteca, dos exercícios de prática e dos puzzles offline.
- **Posições integradas:** em Desafios, uma posição em 5 etapas (visão, padrão, decisão, cálculo e avaliação). No fim aparece em qual competência você travou.
- **Contra o relógio:** opção em Desafios com 30 segundos a 2 minutos por exercício, conforme o nível. Tempo esgotado conta como erro, e o resultado entra na nota de "Gestão de tempo".
- **Domínio de um conceito:** abrir a página não conta. É preciso acertar todos os exercícios dele de primeira em dois dias diferentes, e ele volta para revisão depois.
- **Lance bom fora da resposta:** nos exercícios da Biblioteca o Stockfish confere o lance antes de marcar erro. Se ficar a até meio peão do melhor, você tenta de novo sem perder o acerto. Em "Meus erros", um lance assim resolve a posição.
- **Aberturas:** árvore navegável com 3865 linhas nomeadas e a ideia das 10 principais.
- **Glossário:** termos de xadrez em português, com busca.
- **Análise:** avaliação (barra), melhor lance em SAN, nome da abertura ao vivo, seta do melhor lance, feedback de cada lance em palavras (Melhor/Bom/Imprecisão/Erro/Blunder), destaque de peças penduradas, dicas de princípios de abertura, carregar FEN/PGN e planilha da partida, em que cada lance é clicável.
- **Revisão:** busca suas partidas **públicas** por usuário (lichess ou chess.com, sem login) e gera um perfil de fraqueza (ACPL, fase mais fraca, piores lances). Os seus erros viram puzzles.
- **Puzzles:** 450 offline em 8 temas (mate em 1/2/3, peça pendurada, garfo, cravada, espeto, ataque descoberto), mais Online (lichess), Meus erros e Revisão espaçada (Leitner). Dicas graduais (casa → seta → solução).
- **Treino (jogar):** motor com força ajustável (Skill 0–20) e estilos (equilibrado/agressivo/defensivo/posicional/tático), relógio opcional, desfazer, finais básicos e **análise pós-jogo** com gráfico de avaliação e os erros marcados na planilha (`?!`, `?`, `??`). Mostra também erros por fase, tempo por lance e erros apressados, e guarda os erros graves em Puzzles, "Meus erros".
- **Diagnóstico:** cerca de 40 perguntas em 4 blocos medem as competências. A dificuldade se ajusta às respostas, dá para parar e continuar outro dia, e no fim saem pontos fortes, pontos a melhorar e por onde começar. Os hábitos de tempo e emoções entram como autoavaliação, sem mudar a nota.
- **Visualização:** imagine de 1 a 8 lances sem o tabuleiro se mexer e diga qual lance é possível no fim.
- **Cálculo:** resolva a linha inteira com o tabuleiro parado.
- **Perfil:** nível, sequência de dias, conquistas, fraquezas por tema e Elo de treino (estimativa pelos exercícios, não é rating oficial); tema claro/escuro.
- **Competências:** as 15 habilidades do xadrez em quatro níveis, com nota de 0 a 100, etapas (Aprender, Reconhecer, Aplicar, Dominar), gráfico de evolução, metas e a próxima atividade com o motivo dela. Em "Gestão de tempo" e "Psicologia" a nota mede decisões em exercícios, não o seu comportamento nas partidas nem o seu estado emocional. Ao lado da nota aparecem fatos das suas partidas no Treino (tempo médio, erros apressados, erros em sequência), que não entram nela.
- **Treino por competência:** em Desafios, exercícios da competência escolhida na dificuldade em que você está.
- **Diário:** anotações de estudo.
- **Busca:** a lupa do topo encontra telas, aulas, conceitos, competências, aberturas e termos.
- **Backup:** baixa e restaura todo o progresso em um arquivo JSON (Perfil).
- **Sem internet:** depois da primeira visita o site abre offline e pode ser instalado como aplicativo. Só Revisão e puzzles Online precisam de rede.
- **Teclado:** no tabuleiro, setas andam pelas casas e Enter escolhe a peça e o destino. Cada casa tem rótulo para leitor de tela.
- **Endereços:** cada tela tem o seu (`#puzzles`, `#analise`), então links e o botão Voltar funcionam.
- **Animações:** seguem a preferência do sistema ("reduzir movimento" começa desligado). Para mudar, use o botão ＋ do topo ou o Perfil.
- **Ações sem volta** (zerar progresso, restaurar backup) exigem segurar o botão. Por leitor de tela, são dois cliques.

Todo o progresso fica no `localStorage` do navegador: não sincroniza entre aparelhos e some se os dados do site forem apagados. Para levar a outro aparelho, use o backup.

## Rodar localmente

Abrir o `index.html` por `file://` não carrega o WebAssembly no Firefox/Chrome. Sirva por HTTP:

```
cd magnumchess
python3 -m http.server 8000
```

Abra `http://localhost:8000`.

## Estrutura

```
index.html          entrada + layout
sw.js                cópia offline (rede primeiro, cache se falhar)
manifest.webmanifest instalação como aplicativo
LICENSE              GPL-3.0
404.html             página não encontrada
css/tokens.css       cores, letras, espaços e temas (única fonte de cores)
css/style.css        layout e componentes
css/motion.css       animações (parte visual)
js/
  motion.js          animações (parte lógica), sem dependência do resto do site
  sprites.js         desenho das peças (gerado)
  util.js            FEN/SAN, aberturas, peças penduradas, classificação
  engine.js          worker do Stockfish (fila de 1 análise)
  board.js           tabuleiro reutilizável (clique-clique)
  profile.js         perfil/estatísticas (localStorage)
  srs.js             repetição espaçada + puzzles de erros
  analysis.js review.js puzzles.js play.js lab.js   seções
  lessons.js         conteúdo da Academia (aulas, ideias de abertura, glossário)
  academy.js         telas da Academia
  library.js         Biblioteca: dados, progresso, revisão e busca (sem tela)
  library-ui.js      telas da Biblioteca e dos Desafios
  skills.js          Competências: evidências, nota, etapas, metas e recomendação (sem tela)
  skills-ui.js       telas das Competências
  think.js           Diagnóstico, Visualização e Cálculo
  growth.js          Perfil e Diário
  backup.js          exportar e restaurar o progresso
  home.js            tela inicial
  main.js            navegação e endereços das telas
engine/              stockfish.js + stockfish.wasm (GPL)
fonts/               Magnum Pixel, a letra dos títulos (gerada)
tools/pixel.py       desenha a letra, as peças e os ícones
lib/chess.js         regras/validação (BSD-2-Clause)
test/                testes (Node, sem dependências)
library/             conteúdo da Biblioteca em JSON, um arquivo por módulo, pratica.json, integrados.json e competencies.json
openings.json        ~3865 aberturas (base lichess), por EPD
openings-tree.json   árvore de lances das aberturas (base lichess)
puzzles-offline.json 400 puzzles do lichess (CC0) + 50 mates em 1 gerados
```

## Testes

`academia.js` confere as aulas (posições, lances aceitos, mates) contra as regras e o Stockfish, e a árvore de aberturas contra as regras:

```
node test/academia.js        # mais rápido em três terminais: 0 3, 1 3 e 2 3
node test/progresso.js
node test/design.js
node test/biblioteca.js
```

`progresso.js` executa a solução de cada puzzle e confere as regras de Elo, notas das competências, diagnóstico, metas, sequência de dias, visualização e backup, e se todos os arquivos do site estão na lista offline de `sw.js`. Arquivo novo precisa entrar nessa lista.

`design.js` confere o contraste das cores nos dois temas (WCAG AA), se há cor fora de `tokens.css`, campo sem rótulo ou ícone inexistente.

`biblioteca.js` joga todas as posições e linhas da Biblioteca pelas regras, confere campos e ligações entre conceitos e valida com o Stockfish as respostas de lance. Exercícios marcados com `"rule": true` pedem um lance de regra ou plano e só têm a legalidade conferida. `node test/biblioteca.js rapido` pula o motor.

## Como a nota das competências é calculada

Cada resposta de primeira vira uma evidência, com data, dificuldade (1 a 5) e origem. Valem os exercícios da Biblioteca, puzzles, Cálculo, Visualização e Diagnóstico. A mesma posição conta uma vez por dia. As regras estão em `js/skills.js`:

1. Vale a última resposta a cada exercício, nos 60 mais recentes. Repetir um exercício não soma.
2. Taxa de acerto ponderada: a dificuldade pesa de 1 (nível 1) a 2 (nível 5), e o peso cai pela metade a cada 60 dias.
3. Teto pela maior dificuldade vencida: 25 (nenhuma), 40, 55, 70, 85 e 100. Vencer um nível exige 3 acertos nele ou acima, com 60% de aproveitamento.
4. Nota = teto × taxa de acerto. Com menos de 5 exercícios não há nota.
5. A nota é **estimada** até haver 12 exercícios, em 3 dias, com um acerto repetido depois de 7 dias. Aí é **comprovada**. Comprovada e com 70 ou mais, a competência está dominada.

As constantes foram escolhidas para este site, não vêm de um teste padronizado. O navegador guarda as 2000 respostas mais recentes.

Os níveis só orientam a ordem: nada fica trancado. Para mudar ou acrescentar uma competência, edite `library/competencies.json`: `concepts` são conceitos da Biblioteca, `tasks` os números de desafio, `themes` os temas de puzzle e `habits` as perguntas de autoavaliação e `goals` as metas (`right` acertos, em `days` dias, no nível `level` ou acima).

## Acrescentar conteúdo à Biblioteca

O conteúdo fica fora do código. Para um conceito novo, acrescente um objeto ao arquivo do módulo em `library/` e ligue-o a uma competência em `competencies.json`. Para um módulo novo, crie o arquivo, registre-o em `modules` de `library/index.json` e na lista de `sw.js`. Depois rode `node test/biblioteca.js`.

- `start` é uma FEN completa ou os lances desde a posição inicial, em notação internacional.
- Exemplo: `line` são os lances mostrados e `marks`, as casas destacadas. Com `game` e `ply`, mostra uma das partidas de `index.json`.
- Exercício: `kind` é `move` (`accept` com os lances aceitos e `then` com a continuação, resposta e lance alternados), `square` (`squares`) ou `choice` (`options` e `right`). `task` é o número do desafio em `challenges`.
- `pratica.json` guarda exercícios extras: o mesmo formato, mais `concept` (o conceito treinado) e `level` (1 a 5). Eles aparecem em Desafios, no Diagnóstico e nas notas, mas não são exigidos para dominar o conceito. As posições vêm dos puzzles do lichess (CC0) e de finais gerados, com respostas calculadas pelo Stockfish. Os de id `pr-liv-` são perguntas escritas para o projeto.
- `integrados.json` guarda as posições em etapas: `start`, `level` e `steps`, cada etapa com `comp` (a competência que ela mede).

### Livros consultados

17 conceitos e 44 exercícios nasceram do estudo destes livros. O site usa as ideias, com texto e posições próprios; nenhum trecho foi copiado.

- Ludek Pachman, *Estratégia Moderna no Xadrez*: peões pendentes, pequeno centro, escolha do plano, equilíbrio, trocas desiguais, torre à frente dos peões, superproteção, ala e centro, peças maiores, devolução de material, mudança do rei e apuro do adversário.
- Orfeu D'Agostini, *Xadrez Básico*: contagem de atacantes e defensores, avanço e4-e5, xeques pelo lado longo e notação descritiva.
- *Introdução ao Xadrez* (apostila): tempo.
- Garry Kasparov, *O Teste do Tempo* (lido em parte): revisar a própria análise e simplificar a posição ganha, em `pratica.json`.

## Design

A referência é um jogo de 16 bits com as cores da planilha de torneio: tinta azul como identidade, amarelo para a ação principal e o lance atual, rosa para erros. Tudo é feito de pontos quadrados de 3 px (`--px`): bordas grossas, cantos com um ponto a menos (`--notch`), sombra dura e sem desfoque, barras em células. Regras ao mexer na interface:

- Cores, tamanhos e recortes só por `var()` de `css/tokens.css`.
- Botão é contornado por padrão. `.primary` só para a ação principal da tela; `.danger` para o que não tem volta.
- Tela com tabuleiro usa `.study`; tela de texto usa `.doc`. Cada uma abre com `.intro` (título e propósito).
- A letra de pontos (Magnum Pixel) fica em títulos e números, sempre em múltiplos de 10 px, senão borra. Botões e rótulos usam a letra monoespaçada do sistema; texto de leitura, a letra comum do sistema.
- Letra, peças (16x16), ícones (12x12) e ícone do aplicativo são desenhados em `tools/pixel.py`. Para mudar um desenho, edite a grade e rode `python3 tools/pixel.py`; não edite os arquivos gerados. Só o ícone do aplicativo precisa do Pillow.
- Ícones se usam pelos `<symbol>` no começo do `index.html`; peças, por `MC.piece`.
- Até 860 px a navegação desce para o rodapé; a partir de 960 px o painel fica ao lado do tabuleiro.

## Privacidade

Só dados públicos, por nome de usuário que você digita. Nunca pede login, senha ou token. Partidas privadas não são acessadas.

## Licenças

Inclui Stockfish.js (**GPL**) e chess.js (**BSD-2-Clause**). A letra Magnum Pixel, as peças e os ícones são do próprio projeto. Por conter Stockfish, o projeto é distribuído sob **GPL-3.0** (ver `LICENSE`).
