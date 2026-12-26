#!/usr/bin/env bash
# Entscheidet im CI, ob das Image der Mediathek (video/) gebaut und geprüft wird.
# Der Bau dauert rund zehn Minuten und hängt nur von video/ ab. Im täglichen Lauf
# und beim Start von Hand wird immer gebaut. Im Zweifel wird gebaut, nie übersprungen.
# Aufruf: .github/ci-umfang.sh <Ereignis> <Basis-Commit>
# Ausgabe: video=ja oder video=nein (für $GITHUB_OUTPUT)
set -euo pipefail

ereignis="${1:?Ereignis fehlt}"
basis="${2:-}"

antwort() {
	echo "Umfang: $2" >&2
	echo "video=$1"
	exit 0
}

case "$ereignis" in
pull_request | push) ;;
*) antwort ja "Ereignis $ereignis prüft immer alles" ;;
esac

git rev-parse --verify -q "$basis^{commit}" >/dev/null ||
	antwort ja "Basis-Commit unbekannt"

# --no-renames: bei Umbenennungen zählen alter und neuer Pfad
if git diff --quiet --no-renames "$basis" HEAD -- \
	video .github/workflows/ci.yml .github/ci-umfang.sh; then
	antwort nein "video/ und die Prüfung selbst sind unverändert"
fi
antwort ja "video/ oder die Prüfung selbst ist geändert"
