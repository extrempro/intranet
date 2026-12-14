# Technische Entscheidungen

Neueste oben. Je Eintrag: Entscheidung, Grund, Version.

## Überwachung: Bewertung in der Anwendung, Abfrage durch den Monitor (0.45.0)

- **Entscheidung:** Das Intranet bewertet seinen Zustand selbst (Stufen je Prüfung, Schwellen im Code) und gibt ihn über `/status` mit eigenem Token aus. Ein Monitor (Zabbix-Vorlage im Repo) übernimmt die Stufen, statt eigene Schwellen zu rechnen. `/health` bleibt ohne Datenbankprüfung. Alarm in der Anwendung nur bei Wechseln (Glocke, optional Mail an eine Funktionsadresse); kein Prometheus-Endpunkt.
- **Grund:** Eine Stelle für die Bewertung, dieselben Schwellen in Oberfläche, Glocke und Monitor. `/health` dient Docker und dem Proxy; mit Datenbankprüfung würde Docker die Anwendung bei kurzen Aussetzern neu starten. Prometheus wird nicht betrieben.
- **Version:** 0.45.0

## PostgreSQL 18 mit neuem Volume (0.44.0)

- **Entscheidung:** Umstieg von PostgreSQL 17 auf 18 per Sicherung und Wiederherstellung in ein neues Volume `db-data-18`; kein `pg_upgrade`. Basis-Images per Digest festgelegt, Aktualisierung über Dependabot.
- **Grund:** Das Image erwartet ab 18 einen anderen Einhängepunkt (`/var/lib/postgresql`). `pg_upgrade` bräuchte beide Versionen in einem Container; Sicherung und Wiederherstellung sind ohnehin vorhanden und regelmäßig getestet. Das alte Volume bleibt für ein Zurück.
- **Version:** 0.44.0

## Bezeichner im Code deutsch und englisch (0.43.1)

- **Entscheidung:** Bezeichner und Kommentare folgen dem umgebenden Code; viele Module sind deutsch benannt. Neue Module dürfen englisch sein. Abweichung vom Baukasten (dort: Code englisch).
- **Grund:** Das Projekt ist so gewachsen; eine Umbenennung brächte großen Diff ohne Nutzen.
- **Version:** 0.43.1

## Bereichsnamen bleiben fachlich (0.43.1)

- **Entscheidung:** Die Namen einzelner Bereiche (z. B. „Pläne (KBB)“, „Hinter den Kulissen“, „Spielplan“) bleiben fachlich und werden nicht neutralisiert. Beispiele, Platzhalter, Testdaten und die Spezifikation verwenden dagegen neutrale Begriffe.
- **Grund:** Die Bereiche heißen so, wie die Nutzenden sie kennen. Eine einstellbare Umbenennung wäre Aufwand ohne Nutzen für den Betrieb. Rückschlüsse auf einen bestimmten Betreiber ergeben sich erst zusammen mit weiteren Begriffen, die deshalb neutral sind.
- **Version:** 0.43.1
