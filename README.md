# MagnumChess

Canto de estudo de xadrez — 100% client-side, roda offline (exceto Puzzles e Revisão, que usam APIs públicas). Motor Stockfish local em WebAssembly. Feito para **estudo e evolução**, não para trapaça: o tabuleiro é seu, não há sobreposição em partidas ao vivo de outros sites.

Site: **https://lthlidol.github.io/magnumchess/**

## Funcionalidades

- **Análise** — tabuleiro jogável, Stockfish local, barra de avaliação, melhor lance em SAN, MultiPV, nome da abertura ao vivo (base lichess, ~3865 posições), seta do melhor lance. Para aprender:
  - **Feedback em palavras** após cada lance (Melhor / Bom / Imprecisão / Erro / Blunder) com o lance que era melhor.
  - **Peças penduradas** destacadas em vermelho (heurística de ataque/defesa).
  - **Dicas de princípios de abertura** (centro, desenvolvimento, roque, dama cedo).
  - Carregar FEN e PGN, navegar lance a lance.
- **Revisão** — busca suas partidas **públicas** por usuário (lichess ou chess.com, sem login) via API pública, roda o motor posição a posição e gera um **perfil de fraqueza**: contagem por severidade, ACPL, fase mais fraca, peças penduradas e piores lances (com "abrir" na Análise).
- **Puzzles** — táticas do lichess por tema (mate em 1/2, garfo, cravada, peça pendurada), com dica e solução. Sem internet, cai em mate-em-1 offline.
- **Treino** — jogar contra o motor com força ajustável (Stockfish Skill 0–20), dica sob demanda, e finais básicos (R+D, R+T, R+P vs R).

## Rodar localmente

`file://` não carrega o Worker/WASM no Firefox. Sirva por HTTP:

```
cd magnumchess && python3 -m http.server 8000
```

Abra `http://localhost:8000`.

## Como um iniciante usa

1. **Revisão**: coloque seu usuário e veja onde perde pontos (fase, blunders, peças penduradas).
2. **Puzzles**: treine o padrão que mais aparece como fraqueza.
3. **Análise**: refaça seus piores lances e veja o feedback + peças penduradas.
4. **Treino**: jogue contra força baixa e suba o Skill conforme evolui.

## Privacidade e limites

Só dados **públicos**, por nome de usuário digitado por você. Nunca pede login, senha ou token. Partidas privadas não são acessadas.

## Dependências (vendorizadas)

- `engine/stockfish.js` + `stockfish.wasm` — Stockfish.js (nmrugg), **GPL**. Ver `engine/stockfish-LICENSE.txt`.
- `lib/chess.js` — chess.js (Jeff Hlywa), **BSD-2-Clause**.
- `openings.json` — gerado da base de aberturas do lichess-org/chess-openings.

Por conter Stockfish (GPL), este projeto é distribuído sob **GPL**.
