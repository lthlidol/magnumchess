#!/bin/bash
# Asks the public OSV database for known flaws in the two libraries kept in vendor/. Needs internet; run it now and then.
bad=0
for lib in "chess.js 0.10.3" "stockfish 10.0.2"; do
  set -- $lib
  answer=$(curl -sf -m 20 https://api.osv.dev/v1/query -d "{\"version\":\"$2\",\"package\":{\"name\":\"$1\",\"ecosystem\":\"npm\"}}") || { echo "sem resposta para $1"; bad=1; continue; }
  if [ "$(echo "$answer" | tr -d '[:space:]')" = "{}" ]; then echo "ok     $1 $2: nenhuma falha conhecida"; else echo "FALHA  $1 $2: $answer"; bad=1; fi
done
exit $bad
