# Desenvolvimento

Sem etapa de build e sem dependências para instalar: HTML, CSS e JavaScript direto.

## Regras do projeto

- **Funciona sem internet, sem conta e sem custo.** Nada pago, nenhum rastreio, nenhum serviço que o estudo exija.
- **Cada pasta tem um assunto.** Regra de estudo fica em `js/study`, tela em `js/screens`, na mesma área do menu.
- **Toda mudança leva a documentação junto,** no mesmo commit: `README.md`, `docs/funcionalidades.md` e, se a tela mudou, a imagem dela.
- **Nada vai para a `main` sem `tools/conferir.sh`.** Falha corrigida ganha uma linha em `test/regressoes.js`.
- **Release** só quando combinada, com notas em português, separadas por assunto.
- **Tela com tabuleiro mostra uma coisa por vez:** a frase do Magno, o tabuleiro e um botão principal. O que se escolhe de vez em quando fica dobrado. No computador, a página não rola.
- **O tom é de professor bem-humorado.** Sem culpa por faltar, sem vidas, sem ligas.
- **Outros jogos e sites inspiram, mas não se copiam** código, arte nem texto. Livro estudado vira ideia com texto próprio; o arquivo dele nunca entra aqui.
- **Efeito comum até um segundo, raro até dois,** sempre com pulo e desligado junto com as animações. As sete cenas do Magno são a exceção: de 3 a 8 segundos, em momentos raros.
- **Senhas, chaves e dados pessoais** não entram no repositório.

## Rodar

Abrir o `index.html` por `file://` não carrega o WebAssembly. Sirva por HTTP e abra `http://localhost:8000`:

```
python3 -m http.server 8000
```

## Estrutura

Cada pasta tem um assunto. Na raiz fica só o que o GitHub Pages e o modo offline exigem ali.

```
index.html  404.html  sw.js  manifest.webmanifest
dist/                  o que a página baixa: os arquivos de js/ juntos em três; cenas.js só na primeira cena do Magno (gerado por tools/juntar.js)
css/
  tokens.css           cores, letras, espaços e temas (única fonte de cores)
  style.css            layout e componentes
  motion.css           animações
js/
  core/                base usada por todas as telas
    main.js            navegação e endereços
    first.js           roda antes de a página aparecer: tema e primeira tela
    board.js           tabuleiro
    app.js             versão, atualização, e salvar, compartilhar e receber partidas no navegador ou no aplicativo
    engine.js          worker do Stockfish (fila de 1 análise)
    util.js            FEN/SAN, aberturas, peças penduradas
    motion.js          animações (lógica)
  world/               aparência e som
    world.js           fundo e cenário de cada área, estilos escolhidos, Magno (flutuante, ou no lugar que a tela guarda em `.talk`) e rosto dos adversários
    sound.js           voz, efeitos e músicas (Web Audio)
    effects.js         efeitos do tabuleiro (deslizar, captura, ameaça, xeque, mate) e faixas de início e fim
    sprites.js         desenho das peças, do Magno e dos cenários (gerado)
  study/               regras de estudo, sem tela
    content/           o que se estuda
      course.js        curso: disciplinas, paradas da trilha, próximo passo e provas
      compose.js       problemas de mate em 1 ou 2: posição possível, solução única
      library.js       Biblioteca: dados, progresso, revisão e busca
      narrate.js       o que cada lance faz, em português
      explain.js       "Magno explica": blocos de texto montados a partir da posição (`MC.explain`)
      lessons.js       texto das aulas, ideias de abertura e glossário
      drills.js        perguntas de Reflexos
    coach/             o professor
      coach.js         adversários da Torre, máquina adaptável, selos e motivo dos erros, desafio de nível, finais com objetivo
      notebook.js      Caderno do Magno: defeitos, semana, tarefa, boletim, sessões e Raio-X
      review-plan.js   padrões, meta, partidas marcadas e linhas da Revisão
      own-book.js      árvore das aberturas das suas partidas públicas
      tower.js         as dez Torres: adversários, chefes, pontos, cartas, loja, graus e Subida da Semana
      tower-extra.js   Torre: baralhos, contrato, cartas especiais, bênçãos, objetivos extras, prêmios de pular a loja e histórias
      tower-book.js    Torre do Caderno: andares, deslizes, posições do fantasma e fraquezas de uma subida
      golpes.js        Coleção: golpes de uma partida e experiência da peça favorita
      arena.js         Arena: regras de xadrez para tabuleiro de qualquer tamanho, máquina, mini tabuleiros e horda
      tower-old.js     regras das duas Torres de antes, só para terminar subidas já começadas
      cup.js           Campeonato: ritmos, preparação, rodadas, classificação e uso do relógio
      habit.js         meta do dia, missões e o que se ganha
    progress/          o que o jogador já fez
      profile.js       perfil e estatísticas (localStorage)
      skills.js        competências: evidências, nota e recomendação
      srs.js           repetição espaçada, por meia-vida
      events.js        o que foi feito, uma linha por vez: meta do dia, visitas e retorno
      backup.js        exportar e restaurar
  screens/             telas, nas mesmas áreas do menu
    home/              Início, tela de título (title.js) e primeira visita
    learn/             Estudar: aulas, curso (trilha em course-ui.js), lição (unit-ui.js) e sua balança (scale.js), Biblioteca, aberturas, glossário e Faculdade (college.js)
    practice/          Praticar: puzzles, desafios, Pensar (mind.js), Arena (arena.js), reflexos, visualização, cálculo e laboratório
    play/              Jogar: partida, Torre, Campeonato, análise, relatório e revisão
    progress/          Progresso: Caderno (notebook-ui.js), competências, diagnóstico, perfil, Coleção (collection.js) e diário
data/
  library/             conceitos por módulo, exercícios, competências, curso.json e posicoes.json (geradas por tools/posicoes.js)
  college/             textos.json (textos e partidas da Faculdade) e problemas.json (gerado por tools/faculdade.js)
  openings/            cerca de 3865 aberturas (base lichess), por EPD, e a árvore de lances
  puzzles/             4831 puzzles do lichess (CC0) + 50 mates em 1 gerados; os novos são de uma amostra
                       da base pública com popularidade de 85 ou mais e 300 partidas ou mais, equilibrada por tema e rating
                       do-dia.json: só os mates em 1 da posição do dia (gerado por tools/juntar.js)
                       salvar.json: posições de "Salve a posição" (achadas por tools/salvar.js com o Stockfish)
  magno/               falas.json: dicas por tela; vozes.json: a gravação de cada uma (gerado)
assets/
  audio/magno/         gravações das dicas (geradas por tools/voz.py)
  fonts/  icons/       gerados por tools/pixel.py
  social.png           imagem de divulgação
vendor/                código de terceiros, sem alteração: Stockfish (GPL) e chess.js (BSD-2-Clause)
test/                  testes em Node
tools/                 geradores (desenhos, voz, exercícios e páginas), conferir.sh e bibliotecas.sh
aulas/ aberturas/ biblioteca/ glossario/ privacidade/  sitemap.xml   gerados por tools/paginas.js
android/               o aplicativo: MainActivity.java, manifesto e ícone (ver android.md)
docs/                  esta documentação
  img/                 telas (.png) e desenhos do README (.svg, gerados por tools/pixel.py)
```

**Depois de mudar qualquer arquivo de `js/` ou os puzzles, rode `node tools/juntar.js`.** O site usa `dist/`, e não `js/`; o `conferir.sh` acusa quando os dois não batem. Script novo entra na lista de `tools/juntar.js`, na ordem em que deve rodar. Outro arquivo novo do site precisa de uma linha em `sw.js` (lista offline).

**Cópia offline:** `juntar.js` também escreve em `sw.js` a impressão digital de cada arquivo. Por isso ele precisa rodar depois de mudar **qualquer** arquivo do site, CSS e dados inclusive. Cada versão entra inteira ou não entra, e o site abre sempre pela cópia do aparelho. Ao desenvolver, feche a aba e abra de novo para ver a mudança, ou marque "Bypass for network" nas ferramentas do navegador. Se uma versão ruim for publicada, publique a correção: o navegador sempre busca o `sw.js` na rede.

**Versão:** fica só em `js/core/app.js`. O site, o aplicativo e o nome do APK leem dali.

 As gravações entram sozinhas, por `vozes.json`.

## Testes

Antes de publicar:

```
tools/conferir.sh            # testes rápidos, em paralelo
tools/conferir.sh completo   # também os que usam o Stockfish; leva alguns minutos
```

Velocidade: o Início aparece direto do HTML (`first.js`); nomes de aberturas, motor e cópia offline só começam 3 segundos depois de a página abrir; `MC.puzzlesReady` baixa os puzzles quando uma tela pede; o Curso monta só a etapa escolhida.

Publicar é enviar para a `main`: o GitHub Pages serve a raiz do repositório.

Cada teste também roda sozinho. `academia.js` confere as aulas (posições, lances aceitos, mates) contra as regras e o Stockfish, e a árvore de aberturas contra as regras:

```
node test/academia.js        # mais rápido em três terminais: 0 3, 1 3 e 2 3
node test/progresso.js
node test/habito.js           # eventos, meta, retorno e abertura por domínio
node test/licao.js
node test/cenas.js            # quando cada cena do Magno aparece
node test/guiada.js           # onde a Revisão guiada para
node test/efeitos.js          # cada marca da Revisão tem som
node test/revisao.js          # padrões, meta, partidas marcadas e linhas contra rivais
node test/explica.js         # mais rápido em três terminais: 0 3, 1 3 e 2 3
npx eslint .                # nomes que não existem
node test/design.js
node test/tabuleiro.js        # roque, en passant, promoção, silhuetas e dias de puzzle
node test/caderno.js
node test/regressoes.js
node test/maquina.js
node test/torre.js           # com "motor sino nevoa", as lutas com esses chefes
node test/biblioteca.js
node test/professor.js       # com "motor 0" a "motor 3", os adversários jogam entre si
node tools/minipartidas.js   # o Stockfish joga dos dois lados e precisa cumprir a meta de cada minipartida
```

`progresso.js` executa a solução de cada puzzle e confere as regras de Elo, notas das competências, diagnóstico, metas, sequência de dias, visualização e backup, se todos os arquivos do site estão na lista offline de `sw.js` e se cada dica do Magno tem a sua gravação. `habito.js` confere os eventos, a meta do dia, as contas de retorno, a sequência em risco e a abertura das disciplinas por domínio.

O ESLint (`no-undef`) acusa qualquer nome usado sem existir. Ele serve só para conferir: o site continua sem pacotes. Antes da primeira conferência, rode `npm ci --ignore-scripts`. Uma função nova do navegador entra na lista de `eslint.config.js`.

`regressoes.js` guarda as falhas já corrigidas: identidade dos erros, duas abas, backup, trocas, motor que não responde, promoção, análise com lances rápidos, tela de 320 px. Falha nova corrigida ganha uma linha ali.

`maquina.js` confere os níveis da máquina adaptável, o campeonato e que nenhum adversário da Torre aparece fora dela.

`torre.js` confere os 60 adversários, as 26 cartas, a loja, os graus e as regras dos chefes. Também refaz as 36 lutas de `lutas.json`, gravadas entre máquinas, e mede quanto cada conjunto de cartas rende: o melhor não pode passar de três vezes a pontuação sem cartas.

`colecao.js` confere os golpes, a peça favorita, as regras e partidas inteiras dos mini tabuleiros, as ondas da horda e as posições de "Salve a posição".

`caderno.js` confere as regras do Caderno, o backup dos dados novos, as posições de Pensar, as partidas e perguntas da Faculdade e a solução única de cada problema.

`design.js` confere o contraste das cores nos dois temas (WCAG AA), se há cor fora de `tokens.css`, campo sem rótulo ou ícone inexistente.

`explica.js` monta a explicação de todos os exercícios, de todas as aulas e de parte dos puzzles. Confere que nenhuma falta nem é curta demais, que o texto de antes não entrega a resposta e que o mate só é explicado onde existe. O `conferir.sh` rápido roda uma amostra.

Para um exercício novo não é preciso escrever a explicação: `MC.explain` a calcula. O `why` escrito à mão entra no começo de "Por que funciona". Numa aula nova, escreva `use` (o que levar para a partida) e, em cada passo de leitura, `see` (o que ver no tabuleiro). Tema novo de puzzle pede uma linha em `TIPS`.

`licao.js` confere a lição de todos os tópicos (exemplo jogável, de 4 a 8 perguntas) e as contas da balança. Nas de `data/library/licoes.json`: de 6 a 8 exercícios, pergunta com até 12 palavras, estrelas alcançáveis, a volta ao ponto em que a pessoa parou e se toda resposta gravada pertence a uma competência.

`biblioteca.js` joga todas as posições e linhas da Biblioteca pelas regras, confere campos e ligações entre conceitos e valida com o Stockfish as respostas de lance. Exercícios marcados com `"rule": true` pedem um lance de regra ou plano e só têm a legalidade conferida. `node test/biblioteca.js rapido` pula o motor.

## Páginas com endereço próprio

O site é uma página só, com telas em `#`. Para buscadores e links há também páginas de texto (`/glossario/`, `/aberturas/` e outras), feitas do mesmo conteúdo. Mudou aula, abertura, conceito, glossário ou a tela de privacidade? Rode `node tools/paginas.js`; o teste `paginas` avisa quando falta. A imagem de divulgação é `assets/social.png`.

## Segurança

- Tudo o que é digitado ou carregado entra por `textContent`; `design.js` recusa `innerHTML` com valor. A política no começo do `index.html` (Content-Security-Policy) só deixa rodar scripts do próprio site e só permite rede para o Lichess e o Chess.com. Um serviço novo precisa entrar nela e na tela de privacidade.
- `tools/bibliotecas.sh` consulta a base pública OSV e diz se chess.js ou Stockfish têm falha conhecida. Sem falha, as versões ficam: chess.js 1.x muda os nomes das funções, e os Stockfish novos são bem mais pesados.

## Voz do Magno

As dicas de `data/magno/falas.json` são gravadas com o [Piper](https://github.com/OHF-Voice/piper1-gpl), que roda no próprio computador, sem conta nem chave. A voz é [Jeff](https://huggingface.co/rhasspy/piper-voices/tree/main/pt/pt_BR/jeff/medium), em português do Brasil, treinada com gravações CC0 e deixada mais grave. As falas que mudam (comentário de lance, saudação) continuam no murmúrio.

Mudou uma dica? Instale `piper-tts` num ambiente Python, baixe `pt_BR-jeff-medium.onnx` e o `.onnx.json` da página da voz e rode com o Python desse ambiente:

```
python tools/voz.py dicas pt_BR-jeff-medium.onnx .85
```

Só grava o que falta e apaga o que sobrou. Também precisa do `ffmpeg`. O número é o tom: 1 é a voz original, menos que isso é mais grave.

O botão "Ouvir" da Biblioteca e das Aulas (`js/screens/learn/listen.js`) toca gravações dos próprios textos, feitas com `python tools/voz.py aulas <voz.onnx> [tom] [etapas]`. `tools/leituras.js` junta os textos na ordem do Curso; `spoken()`, em `voz.py`, escreve lances por extenso (Nf3 vira "cavalo éfe três"). A lista do que foi gravado fica em `data/magno/aulas.json`: sem gravação, o botão não aparece. Mudou um texto já gravado? O teste avisa e a gravação precisa ser refeita. Os áudios só são baixados quando alguém toca em "Ouvir"; depois ficam guardados pelo `sw.js`.

## Efeitos

O tabuleiro avisa sozinho: quem chama `board.setLastMove(lance)` e depois desenha já ganha deslize, captura, xeque e mate, com som. Para vários lances de uma vez, chame `setLastMove` em cada um. Se a posição nova não vem desses lances, nada se move.

- `MC.effects.answer(tabuleiro, certo)`: resposta certa ou errada.
- `MC.effects.scene(tipo, título, texto)`: faixa de início ou fim. Tipos: `begin`, `done`, `stage`, `stageEnd`, `win`, `lose`, `draw`, `level` (nível novo) e `passed` (prova aprovada).
- `MC.effects.show(ms, fim)`: a base dos momentos especiais, um por vez. Acaba no tempo, num toque, numa tecla ou ao trocar de tela (`fim(true)`). Usam-na `boss` (entrada do chefe), `count` (pontos passo a passo, com os `steps` de `MC.tower.move`), a chegada na trilha (`arrive`, em `course-ui.js`) e o gráfico do relatório.
- `MC.sound.fx(nome)`: só o som; as melodias estão em `TUNES`, em `sound.js`; as vinhetas (`win`, `level`, `passed`) têm duas vozes e até dois segundos.
- `MC.sound.keys()`: liga os sons de menu (`cursor`, `ok`, `back`) em todos os botões, de uma vez. Um botão novo não precisa de nada; um que volta entra no seletor dela.
- `MC.title.then(fim)`: roda agora ou, com a tela de título aberta, quando ela fechar. O que se mexe ao abrir o Início passa por aqui.

Tudo se move em quadros: use `steps()`, `var(--spring)` ou as curvas que já existem em `motion.css`, nunca uma curva contínua. Efeito comum dura até um segundo, e raro, até dois, sempre com pulo. As telas de estudo ficam calmas: o espetáculo é da Torre e das conquistas. Com as animações desligadas (`MC.motion.on()`), a função de fim roda na hora. Nada se repete sozinho. A faixa e as peças que caem são enfeite (`aria-hidden`): a tela precisa dizer o mesmo em texto.

## Design

A referência é um jogo de 16 bits com as cores da planilha de torneio: tinta azul como identidade, amarelo para a ação principal e o lance atual, rosa para erros. Tudo é feito de pontos quadrados de 3 px (`--px`): bordas grossas, cantos com um ponto a menos (`--notch`), sombra dura e sem desfoque, barras em células. Regras ao mexer na interface:

- Cores, tamanhos e recortes só por `var()` de `css/tokens.css`.
- Contorno forte (`--control`) quer dizer que dá para clicar. Painel tem a moldura fraca de janela de jogo (`--frame`), que não chega perto da força de um contorno de botão, e os blocos dele se separam por espaço. A mão (`☞`) marca a aba atual e a opção do menu sob o cursor.
- Três palavras, três coisas: "Nível" é o de XP ou, sempre com a palavra "máquina" por perto, o da máquina adaptável (50 a 2000); "Elo" é força de jogador ou adversário ("Elo de treino" é o seu); "Dificuldade" é de puzzle ou exercício.
- Erro de preenchimento usa `MC.fieldError(campo, texto)`: mensagem com ícone logo abaixo, ligada ao campo. Ajuda que custa algo avisa no próprio botão.
- O que fica pela metade ou pode ser desfeito passa por `MC.keep` (`backup.js`), fora do backup, e some em "Apagar todos os meus dados".
- Botão é contornado por padrão. `.primary` só para a ação principal da tela, e só quando ela é o próximo passo: "Novo puzzle" fica amarelo depois da resposta; `.danger` para o que não tem volta.
- Tela com tabuleiro usa `.study`; tela de texto usa `.doc`. O lado do tabuleiro sai de uma conta só (`--board`, em `style.css`), igual para todas; acima de 960 px, o que não cabe rola dentro do painel, não a página; a exceção é o Início, que rola inteiro. O que fazer agora (`.status` ou `.ask`) fica acima do tabuleiro. Só a luta e a partida com relógio têm `--chrome` maior. Cada uma abre com `.intro` (título e propósito).
- São 32 cores ao todo, no começo de `tokens.css`; todo outro nome, tema, tabuleiro e peça aponta para uma delas. `test/design.js` recusa a 33ª.
- Duas letras. Press Start 2P (`--font-display`) fica em títulos curtos e números do placar, só em múltiplos de 8 px e nunca abaixo de 16. Nunito (`--font-ui`) fica em todo o resto: aulas e botões a 16 px, notas, notação e coordenadas a 14 px ou mais. O peso normal dela já é o Bold. Com "Letra de pontos" desligada, os títulos também viram Nunito: confira a tela dos dois jeitos.
- Espaços em múltiplos de 8 px (`--s1` a `--s6`). `--half` (4 px) só entre um ícone e a palavra dele.
- Estado do tabuleiro nunca é só cor: lance possível tem ponto ou moldura, último lance e xeque têm desenho no canto (`.tag`). Branca tem contorno escuro, preta tem contorno claro. `board.js` só redesenha a casa que mudou.
- Um só tamanho de ponto: o lado do tabuleiro é múltiplo de 8 px, a peça tem um número inteiro de pontos da tela e os ícones usam múltiplos de 12 ou 16 px. O que anda (balão, ímã, deslize) para em ponto inteiro.
- Paleta nova: um bloco `html[data-palette="…"]` em `tokens.css` e uma linha em `MC.LOOKS.palette` (`habit.js`), com o que a libera. Ponha também uma linha em `test/design.js`, que confere o contraste. Só as cores originais têm tema claro.
- Cenário de cada área: grade em `ROOMS`, no `tools/pixel.py`, uma letra por ponto. Fica escuro e atrás dos painéis; nada que se leia pode depender dele.
- As linhas de TV (`html[data-tv]`) ficam só sobre os tabuleiros, nunca sobre texto.
- Peças (16x16), Magno (24x24), adversários e ícones (16x16 e 12x12) e ícone do aplicativo são desenhados em `tools/pixel.py`. Para mudar um desenho, edite a grade e rode `python3 tools/pixel.py`; não edite os arquivos gerados. Os desenhos do README saem do mesmo lugar, com os nomes das torres e dos chefes lidos de `tower.js`. Só o ícone do aplicativo precisa do Pillow.
- Ícones se usam pelos `<symbol>` no começo do `index.html`, só onde ajudam a achar a ação: áreas do banner, controles do tabuleiro e ritmos. Abas e textos ficam sem; peças, por `MC.piece`.
- Até 860 px a navegação desce para o rodapé; a partir de 960 px o painel fica ao lado do tabuleiro.
