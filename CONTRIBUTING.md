# Mitarbeiten

Dieses Repository ist öffentlich. Beiträge sind willkommen, wenn sie diese Regeln einhalten. Für Arbeit mit Claude gilt zusätzlich [CLAUDE.md](CLAUDE.md).

## Grundsätze

- **Keine Rückschlüsse auf Betreiber, Menschen oder Orte:** keine echten Namen, Domains, Hostnamen, IP-Adressen, Standorte oder Hausbegriffe – auch nicht in Tests, Beispielen, Commits oder Screenshots. Platzhalter wie `example.com`, „Mandant A“, „Ina Beispiel“.
- **Keine Secrets** im Repository; Konfiguration über Umgebungsvariablen, Vorlage in `.env.example`.
- **Sicherheitslücken nicht öffentlich melden**, sondern über die private Meldung auf GitHub ([SECURITY.md](SECURITY.md)).
- Neue Abhängigkeiten nur nach Absprache: gepflegt, mindestens 7 Tage alt, Lizenz passt zu MIT.

## Ablauf

1. Eigener Branch: `feature/…`, `fix/…`, `docs/…`, `chore/…`, `security/…`.
2. Commits im Format `feat:`, `fix:`, `docs:`, `test:`, `refactor:`, `chore:`, `security:` mit deutscher Beschreibung.
3. Pull Request nach der Vorlage; die CI muss grün sein. Gemergt wird nach Prüfung durch die Betreuung.

## Bei jeder Änderung

- Neuer Code: Namen und Kommentare deutsch (Einzelheiten in [CLAUDE.md](CLAUDE.md), Abschnitt „Stack“); bestehende englische Namen nicht nebenbei umbenennen.
- Rechte serverseitig prüfen, verbotenen Zugriff testen.
- Tests ergänzen: Unit- und Datenbanktests, Browsertests für neue Seiten (PC, Tablet, Handy, mit axe).
- Spezifikation (`docs/spec.md`), Nachweise (`docs/sicherheit.md`, `docs/barrierefreiheit.md`) und Handbuch mitziehen.
- Änderungen an der App: Version und `CHANGELOG.md` (Format `## X.Y.Z · TT.MM.JJJJ · Titel`).
- Dateien aus `.github/sicherheitskritisch.txt` geändert: Nachprüfung in `docs/sicherheit.md` ergänzen.

## Befehle

```
npm run check && npm run lint && npm run format:check && npm test && npm run build
```
