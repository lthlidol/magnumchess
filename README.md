<p align="center"><a href="https://lthlidol.github.io/magnumchess/"><img src="docs/img/banner.svg" alt="MagnumChess" width="800"></a></p>

<p align="center"><b>Um curso completo de xadrez, do primeiro lance à maestria, dentro do navegador.</b><br>
Sem conta, sem custo e sem internet depois da primeira visita.</p>

<p align="center"><a href="https://lthlidol.github.io/magnumchess/"><b>Abrir o MagnumChess</b></a></p>

![Tela inicial: próximo passo do curso, posição do dia e o caminho das disciplinas](docs/img/inicio.png)

## O curso

São 16 disciplinas em 4 anos. Cada uma tem tópicos com exemplo no tabuleiro, exercícios e uma prova. O peão anda uma casa por aprovação, até virar dama.

| Ano | Disciplinas |
| --- | --- |
| 1º Fundamentos | Regras e peças · Xeque, mate e empate · Princípios da partida · Tática I |
| 2º Tática e base | Padrões de mate · Tática II · Finais I · Aberturas I |
| 3º Estratégia | Peões · Centro, casas e peças · Aberturas II · Tática III |
| 4º Maestria | Planos e vantagem · Ataque e defesa · Finais II · O jogador na partida |

No total: 218 conceitos, 451 exercícios, 450 puzzles, 18 aulas e 3865 linhas de abertura.

| Curso | Tópico | Celular |
| --- | --- | --- |
| ![Lista das disciplinas por ano](docs/img/curso.png) | ![Tópico com tabuleiro e exercícios](docs/img/topico.png) | ![Curso no celular](docs/img/celular.png) |

## As quatro áreas

- **Estudar:** Curso, Aulas, Biblioteca, Aberturas e Glossário.
- **Praticar:** Puzzles, Desafios, Visualização, Cálculo e Laboratório.
- **Jogar:** partida contra o Stockfish, Análise e Revisão das suas partidas públicas.
- **Progresso:** 15 competências com nota, Diagnóstico, Perfil e Diário.

O MagnumChess serve para aprender. Ele não ajuda em partidas ao vivo.

## Rodar no seu computador

```
git clone https://github.com/lthlidol/magnumchess
cd magnumchess
python3 -m http.server 8000
```

Abra `http://localhost:8000`.

## Documentação

- [Funcionalidades](docs/funcionalidades.md): o que cada tela faz.
- [Conteúdo](docs/conteudo.md): formato dos conceitos, do curso e livros estudados.
- [Competências](docs/competencias.md): como a nota é calculada.
- [Desenvolvimento](docs/desenvolvimento.md): estrutura, testes e regras de design.

## Privacidade

O progresso fica só no seu navegador, no `localStorage`: não sincroniza entre aparelhos e some se os dados do site forem apagados. Use o backup em Perfil para guardar ou levar para outro aparelho. A Revisão lê apenas partidas públicas, pelo nome de usuário que você digita, e nunca pede senha.

## Licenças

Inclui Stockfish.js (**GPL**) e chess.js (**BSD-2-Clause**). A letra Magnum Pixel, as peças e os ícones são do próprio projeto. Por conter Stockfish, o projeto é distribuído sob **GPL-3.0** (ver `LICENSE`).
