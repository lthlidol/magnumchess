# Competências

## Como a nota das competências é calculada

Cada resposta de primeira vira uma evidência, com data, dificuldade (1 a 5) e origem. Valem os exercícios da Biblioteca, puzzles, Cálculo, Visualização e Diagnóstico. A mesma posição conta uma vez por dia. As regras estão em `js/study/progress/skills.js`:

1. Vale a última resposta a cada exercício, nos 60 mais recentes. Repetir um exercício não soma.
2. Taxa de acerto ponderada: a dificuldade pesa de 1 (dificuldade 1) a 2 (dificuldade 5), e o peso cai pela metade a cada 60 dias.
3. Teto pela maior dificuldade vencida: 25 (nenhuma), 40, 55, 70, 85 e 100. Vencer uma dificuldade exige 3 acertos nela ou acima, com 60% de aproveitamento.
4. Nota = teto × taxa de acerto. Com menos de 5 exercícios não há nota.
5. A nota é **estimada** até haver 12 exercícios, em 3 dias, com um acerto repetido depois de 7 dias. Aí é **comprovada**. Comprovada e com 70 ou mais, a competência está dominada.

As constantes foram escolhidas para este site, não vêm de um teste padronizado. O navegador guarda as 2000 respostas mais recentes.

Os níveis só orientam a ordem: nada fica trancado. Para mudar ou acrescentar uma competência, edite `data/library/competencies.json`: `concepts` são conceitos da Biblioteca, `tasks` os números de desafio, `themes` os temas de puzzle e `habits` as perguntas de autoavaliação e `goals` as metas (`right` acertos, em `days` dias, no nível `level` ou acima).
