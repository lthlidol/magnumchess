# MagnumChess

Plataforma de estudo de xadrez que roda no navegador, sem conta e sem servidor. O motor (Stockfish) roda local via WebAssembly. Feita para **aprender e evoluir** — entender *por que* um lance é bom, não só qual é. Não é ferramenta de trapaça: o tabuleiro é seu, não há sobreposição em partidas ao vivo de terceiros.

**Site:** https://lthlidol.github.io/magnumchess/

## Navegação (5 pilares)

- **Academia** — teoria e fundamentos *(em construção)*.
- **Treinamento** — Puzzles e Laboratório de posições.
- **Inteligência** — raciocínio e cálculo *(em construção)*.
- **Competição** — jogar contra o motor, Análise e Revisão de partidas.
- **Evolução** — Perfil, estatísticas e configurações.

## O que já funciona

- **Análise:** avaliação (barra), melhor lance em SAN, nome da abertura ao vivo, seta do melhor lance, feedback de cada lance em palavras (Melhor/Bom/Imprecisão/Erro/Blunder), destaque de peças penduradas, dicas de princípios de abertura, carregar FEN/PGN e navegar lance a lance.
- **Revisão:** busca suas partidas **públicas** por usuário (lichess ou chess.com, sem login) e gera um perfil de fraqueza (ACPL, fase mais fraca, piores lances). Os seus erros viram puzzles.
- **Puzzles:** fontes Offline (mate em 1, gerado localmente), Online (lichess, todos os temas), Meus erros e Revisão espaçada (Leitner). Dicas graduais (casa → seta → solução).
- **Treino (jogar):** motor com força ajustável (Skill 0–20) e estilos (equilibrado/agressivo/defensivo/posicional/tático), relógio opcional, desfazer, finais básicos e **análise pós-jogo** com gráfico de avaliação.
- **Perfil:** nome e estatísticas em `localStorage`; tema claro/escuro.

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
css/style.css        estilos e temas
js/
  util.js            FEN/SAN, aberturas, peças penduradas, classificação
  engine.js          worker do Stockfish (fila de 1 análise)
  board.js           tabuleiro reutilizável (clique-clique)
  profile.js         perfil/estatísticas (localStorage)
  srs.js             repetição espaçada + puzzles de erros
  analysis.js review.js puzzles.js play.js lab.js   seções
  main.js            navegação dos pilares
engine/              stockfish.js + stockfish.wasm (GPL)
lib/chess.js         regras/validação (BSD-2-Clause)
openings.json        ~3865 aberturas (base lichess), por EPD
puzzles-offline.json 50 mate em 1 verificados
```

## Privacidade

Só dados públicos, por nome de usuário que você digita. Nunca pede login, senha ou token. Partidas privadas não são acessadas.

## Licenças

Inclui Stockfish.js (**GPL**) e chess.js (**BSD-2-Clause**). Por conter Stockfish, o projeto é distribuído sob **GPL**.
