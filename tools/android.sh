#!/bin/bash
# Builds the Android app without Gradle and without packages: bash tools/android.sh [teste]
# Needs Java 17+ and the Android SDK (ANDROID_HOME) with a platform and the build tools. Writes build/magnumchess-<version>.apk
# Key: MAGNUM_KEY (the file) and MAGNUM_KEY_PASS. Without them the app is signed with a throwaway key, and its name says so.
# "teste" makes a copy the tests can look into. It must never be published.
set -euo pipefail
cd "$(dirname "$0")/.."
node tools/juntar.js --conferir
version=$(sed -n 's/.*MC.VERSION = "\([^"]*\)".*/\1/p' js/core/app.js)
code=$(node -e 'const m = /^(\d+)\.(\d+)\.(\d+)(?:-beta\.(\d+))?$/.exec(process.argv[1]); console.log(m[1] * 1e6 + m[2] * 1e4 + m[3] * 100 + +(m[4] || 99))' "$version") # the phone only accepts a bigger number; the final one comes after its betas
tools=$(ls -d "$ANDROID_HOME"/build-tools/* | sort -V | tail -1)
jar=${ANDROID_JAR:-$(ls -d "$ANDROID_HOME"/platforms/android-*/android.jar | sort -V | tail -1)}
out=build/android; rm -rf "$out"; mkdir -p "$out"/{assets/site/js/core,gen,classes,dex}

# the same files the site publishes, and the licences
cp -r index.html manifest.webmanifest LICENSE css dist vendor data assets "$out/assets/site/"
cp js/core/first.js "$out/assets/site/js/core/"

"$tools/aapt2" compile --dir android/res -o "$out/res.zip"
"$tools/aapt2" link -I "$jar" --manifest android/AndroidManifest.xml --java "$out/gen" -A "$out/assets" --version-code "$code" --version-name "$version" \
  ${1:+--debug-mode} -o "$out/app.apk" "$out/res.zip"
javac -Xlint:all,-options -Werror --release 11 -cp "$jar" -d "$out/classes" $(find android/java "$out/gen" -name '*.java')
"$tools/d8" --release --min-api 26 --lib "$jar" --output "$out/dex" $(find "$out/classes" -name '*.class')
(cd "$out/dex" && zip -q ../app.apk classes.dex)
"$tools/zipalign" -f 4 "$out/app.apk" "$out/aligned.apk"

name=magnumchess-$version${1:+-$1}
if [ -n "${MAGNUM_KEY:-}" ]; then key=$MAGNUM_KEY; export MAGNUM_KEY_PASS
else
  name=$name-sem-chave key=$out/descartavel.p12; export MAGNUM_KEY_PASS=descartavel
  keytool -genkeypair -keystore "$key" -storetype PKCS12 -storepass "$MAGNUM_KEY_PASS" -alias magnumchess -keyalg RSA -keysize 2048 -validity 365 -dname CN=descartavel 2>/dev/null
fi
"$tools/apksigner" sign --ks "$key" --ks-type PKCS12 --ks-pass env:MAGNUM_KEY_PASS --ks-key-alias magnumchess --out "build/$name.apk" "$out/aligned.apk"
"$tools/apksigner" verify --print-certs "build/$name.apk" | grep SHA-256
ls -l "build/$name.apk"
