#!/bin/bash
# Runs the tests before a commit, in parallel. "tools/conferir.sh completo" adds everything that needs Stockfish.
cd "$(dirname "$0")/.." || exit 1
out=$(mktemp -d); trap 'rm -rf "$out"' EXIT
run() { # name, command...
  local name=$1; shift
  if "$@" >"$out/$name" 2>&1; then echo "ok     $name"; else echo "FALHOU $name"; tail -15 "$out/$name"; touch "$out/bad"; fi
}
[ -x node_modules/.bin/eslint ] || { echo "Falta o ESLint: rode npm ci --ignore-scripts"; touch "$out/bad"; }
run nomes node_modules/.bin/eslint . &
run design node test/design.js &
run progresso node test/progresso.js &
run paginas node tools/paginas.js --conferir &
run juntar node tools/juntar.js --conferir &
run professor node test/professor.js &
run caderno node test/caderno.js &
run maquina node test/maquina.js &
run torre node test/torre.js &
run colecao node test/colecao.js &
run efeitos node test/efeitos.js &
run revisao node test/revisao.js &
run regressoes node test/regressoes.js &
run biblioteca-rapido node test/biblioteca.js rapido &
run explica-amostra node test/explica.js 0 8 &
run licao node test/licao.js &
run tabuleiro node test/tabuleiro.js &
run habito node test/habito.js &
run cenas node test/cenas.js &
run guiada node test/guiada.js &
run offline node test/offline.js &
wait
if [ "$1" = completo ]; then # few engines at once, for modest computers
  for i in 0 1 2; do run "academia-$i" node test/academia.js $i 3 & done; wait
  for t in 'classica tatica colina sino' 'nevoa formigueiro poente' 'baile banquete coroa'; do run "chefes-${t%% *}" node test/torre.js motor $t & done; wait
  for i in 0 1 2; do run "explica-$i" node test/explica.js $i 3 & done; wait
  run biblioteca node test/biblioteca.js # alone: it has four engines and a time limit for each position
  run duelos-0 node test/professor.js motor 0 & run duelos-1 node test/professor.js motor 1 & wait
  run duelos-2 node test/professor.js motor 2 & run duelos-3 node test/professor.js motor 3 & wait
  run duelos-4 node test/professor.js motor 4 & run duelos-5 node test/professor.js motor 5 & wait
fi
[ ! -e "$out/bad" ]
