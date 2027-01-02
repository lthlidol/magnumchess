# Aplicativo para Android

O aplicativo leva os arquivos do site dentro do APK e os abre em tela cheia. Funciona sem internet desde a primeira vez; a rede só é usada na Revisão e nos puzzles Online. O código é o mesmo do site, e o que muda entre os dois fica em `js/core/app.js`.

## Instalar

1. Baixe o arquivo `magnumchess-<versão>.apk` nas [Releases](https://github.com/lthlidol/magnumchess/releases).
2. Abra o arquivo. O Android pede para permitir a instalação por aquele aplicativo (navegador ou gerenciador de arquivos).
3. Uma versão nova instala por cima e mantém o progresso. Desinstalar apaga tudo: baixe um backup antes, em Configurações.

O progresso do site no navegador e o do aplicativo são separados. Para levar de um ao outro, use Configurações, Backup.

Pede Android 8 ou mais novo e o "Android System WebView" atualizado. A única permissão é a de internet.

**Assinatura oficial (SHA-256):** `C4:16:83:AE:62:77:EE:BC:61:77:70:87:92:37:3B:97:61:04:5B:66:46:72:09:59:32:AE:E6:F5:FD:43:8E:CF`

## Abrir partidas

- **Arquivo `.pgn`:** toque nele no gerenciador de arquivos, no e-mail ou nos downloads e escolha MagnumChess. A partida abre na Análise; se o arquivo tem várias, aparece uma lista.
- **Compartilhar:** em outro aplicativo de xadrez, compartilhe a partida como texto (PGN) ou como arquivo e escolha MagnumChess.

O limite é 2 MB. Se o gerenciador não oferecer o MagnumChess, abra a Análise, "Carregar partida ou posição", "Escolher arquivo".

## Montar

Sem Gradle e sem pacotes: só Java 17 ou mais novo, Node e o kit do Android (`platforms;android-36` e `build-tools;36.0.0`).

```bash
ANDROID_HOME=/caminho/do/sdk bash tools/android.sh
```

Sem a chave, o APK sai com "sem-chave" no nome: serve para experimentar, mas não instala por cima do oficial.

## Testar

`test/android.js` usa o aplicativo num Android de verdade: abre sem internet, confere todos os arquivos, joga com o motor, usa o Voltar, pede para salvar o backup, deita a tela, recebe uma partida de outro aplicativo, fecha, atualiza e confere o progresso. O GitHub roda isso em cada pull request (`.github/workflows/android.yml`) e guarda as telas em "telas". Com um celular ligado por USB e a depuração ativa (o teste mexe no progresso do aplicativo e desliga a rede por um momento):

```bash
bash tools/android.sh teste && node test/android.js build/*-teste-*.apk
```

## Publicar

1. Mude `MC.VERSION` em `js/core/app.js` (`1.8.0-beta.2`, `1.8.0`) e rode `node tools/juntar.js`.
2. Depois do merge, crie a tag com o mesmo número (`v1.8.0-beta.2`). O GitHub testa, assina e põe o APK na Release.

A chave fica fora do repositório, em dois segredos do GitHub: `MAGNUM_KEY_BASE64` (o arquivo da chave em base64) e `MAGNUM_KEY_PASS` (a senha). **Quem perde a chave não consegue mais atualizar o aplicativo de quem já instalou.** Guarde duas cópias fora do GitHub.

## O que não pode mudar

- O nome do pacote (`io.github.lthlidol.magnumchess`) e a chave: o celular trataria como outro aplicativo.
- O endereço interno em `MainActivity.java`: o progresso está preso a ele.
