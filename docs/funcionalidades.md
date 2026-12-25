# Funcionalidades

- **Início:** o próximo passo do curso em um botão, uma posição de mate em 1 por dia, o caminho das disciplinas e o que rever.
- **Curso:** 4 anos, 16 disciplinas e todos os conceitos da Biblioteca em ordem: o que um tópico exige vem sempre antes dele. Cada disciplina termina em uma prova de até 10 questões, com uma tentativa em cada e aprovação com 70%. Nada fica trancado: quem já sabe a matéria pode ir direto à prova. O que for errado volta na revisão. Com as 16 aprovações, o diploma.
- **Estudo de caso:** uma posição em 5 etapas, da visão ao plano (posições integradas de Desafios).
- **Aulas:** 18 aulas interativas em trilha (Iniciante, Intermediário, Avançado e Finais). Os exercícios são resolvidos no tabuleiro, com dica em dois níveis; a maioria dos finais pode ser praticada contra o motor. O progresso fica no Perfil.
- **Biblioteca:** 218 conceitos em seis módulos (Fundamentos, Táticas, Estratégia, Aberturas, Meio-jogo e finais, Pensamento e prática). Cada um traz definição, nome internacional, nível, pré-requisitos, exemplo lance a lance no tabuleiro, erro comum, resumo e exercícios. Traz também o que cada livro estudado ensinou. Busca em português ou inglês e filtros por módulo, nível, tipo, peça e situação.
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
