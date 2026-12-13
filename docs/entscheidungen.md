# Technische Entscheidungen

Neueste oben. Je Eintrag: Entscheidung, Grund, Version.

## Bezeichner im Code deutsch und englisch (0.43.1)

- **Entscheidung:** Bezeichner und Kommentare folgen dem umgebenden Code; viele Module sind deutsch benannt. Neue Module dürfen englisch sein. Abweichung vom Baukasten (dort: Code englisch).
- **Grund:** Das Projekt ist so gewachsen; eine Umbenennung brächte großen Diff ohne Nutzen.
- **Version:** 0.43.1

## Bereichsnamen bleiben fachlich (0.43.1)

- **Entscheidung:** Die Namen einzelner Bereiche (z. B. „Pläne (KBB)“, „Hinter den Kulissen“, „Spielplan“) bleiben fachlich und werden nicht neutralisiert. Beispiele, Platzhalter, Testdaten und die Spezifikation verwenden dagegen neutrale Begriffe.
- **Grund:** Die Bereiche heißen so, wie die Nutzenden sie kennen. Eine einstellbare Umbenennung wäre Aufwand ohne Nutzen für den Betrieb. Rückschlüsse auf einen bestimmten Betreiber ergeben sich erst zusammen mit weiteren Begriffen, die deshalb neutral sind.
- **Version:** 0.43.1
