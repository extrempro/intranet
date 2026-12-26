# Technische Entscheidungen

Neueste oben. Je Eintrag: Entscheidung, Grund, Version.

## Fehlversuche: bekannte Geräte statt einer Wartezeit für alle (0.53.1)

- **Entscheidung:** Fehlversuche zählen getrennt: Passwörter an unbekannten Geräten, Passwörter an bekannten Geräten (seit 0.53.2) und alles Übrige. Bekannt ist ein Gerät durch ein signiertes Cookie ohne Eintrag in der Datenbank.
- **Grund:** Mit nur einem Zähler hält jeder, der die Adresse kennt, die Person in der Wartezeit. Eine kürzere Wartezeit oder eine Grenze nur je IP hätte das Raten erleichtert.
- **Folge:** An einem neuen Gerät kann die Wartezeit weiter greifen; dann helfen Passkey oder „Passwort vergessen?“. Mit neuem `ENCRYPTION_KEY` oder neuem Passwort gelten alle Geräte wieder als unbekannt.
- **Seit 0.53.2:** Der Zähler für unbekannte Geräte liegt je eingegebener Adresse in der Tabelle `anmeldeversuche` statt im Konto bzw. im Speicher. So ist der Ablauf für jede Adresse gleich und übersteht einen Neustart. Gespeichert wird nur eine Signatur der Adresse.
- **Version:** 0.53.1, ergänzt in 0.53.2

## Prüfungen aufgeteilt, Image der Mediathek nur bei Bedarf (nach 0.52.1)

- **Entscheidung:** Die CI baut das Image der Mediathek in Pull Requests nur, wenn sich `video/` oder die Prüfung selbst ändert, dazu täglich. Der Release übernimmt ein vorhandenes Image mit gleichem Inhalt von `video/` (Tag `inhalt-<Git-Prüfsumme>`), wenn sein Herkunftsnachweis gültig ist. Browser-Tests laufen je Gerät in einem eigenen Job mit eigener Datenbank, Lighthouse und ZAP nach denen am PC. `docker` und `e2e` bleiben als Pflichtprüfungen und fassen die Teile zusammen.
- **Grund:** Ein Pull Request wartete rund 18 Minuten, davon über 10 auf ein unverändertes Image. Ohne Zwischenspeicher dauerte auch der Release bis zu einer halben Stunde.
- **Folge:** Dasselbe Image der Mediathek kann mehrere Versionen tragen. Neue Korrekturen im Basis-Image kommen erst mit einem Neubau hinein; deshalb prüft Trivy täglich die veröffentlichten Images, und der Release hat den Schalter `neu_bauen`. Neue Geräte in `e2e/playwright.config.ts` müssen auch in die Matrix in `ci.yml`.
- **Version:** nach 0.52.1

## Neuer Code mit deutschen Namen (nach 0.52.0)

- **Entscheidung:** Neuer Code bekommt deutsche Bezeichner und Kommentare. Englisch bleiben Namen, die Sprache, Framework oder Bibliotheken vorgeben, und übliche Fachbegriffe. Bestehende englische Namen werden nicht nebenbei umbenannt. Ersetzt „Bezeichner im Code deutsch und englisch“ (0.43.1).
- **Grund:** Gemischte Namen erschweren das Lesen und Suchen. Viele Module, die Oberfläche und die Doku sind schon deutsch. Eine Umbenennung des Bestands brächte weiterhin einen großen Diff ohne Nutzen.
- **Version:** nach 0.52.0

## Infoterminals: registrierte Geräte, QR-Code nur als Link (0.52.0)

- **Entscheidung:** Die Ansicht ohne Anmeldung gibt es nur auf registrierten Geräten, nicht als offene Seite im Internet. Der QR-Code enthält nur die Adresse des Inhalts; angemeldet wird am Handy, nie das Terminal. Freigegeben wird je Beitrag, Termin und Plan mit einem Haken. Gelesen wird über eigene Datenbank-Sichten mit der eingeschränkten Rolle.
- **Grund:** Freigegebene Pläne sollen im Haus lesbar sein, nicht weltweit. Eine Anmeldung des Terminals über das Handy wäre anfällig für untergeschobene QR-Codes und ließe an einem geteilten Gerät eine persönliche Sitzung offen. Mit den Sichten zeigt auch ein Fehler im Code nichts ohne Haken.
- **Folge:** Der Haken heißt „für jeden sichtbar, der am Gerät steht“. Ob etwas für Gäste geeignet ist, entscheidet, wer ihn setzt.
- **Version:** 0.52.0

## Überwachung: Bewertung in der Anwendung, Abfrage durch den Monitor (0.45.0)

- **Entscheidung:** Das Intranet bewertet seinen Zustand selbst (Stufen je Prüfung, Schwellen im Code) und gibt ihn über `/status` mit eigenem Token aus. Ein Monitor (Zabbix-Vorlage im Repo) übernimmt die Stufen, statt eigene Schwellen zu rechnen. `/health` bleibt ohne Datenbankprüfung. Alarm in der Anwendung nur bei Wechseln (Glocke, optional Mail an eine Funktionsadresse); kein Prometheus-Endpunkt.
- **Grund:** Eine Stelle für die Bewertung, dieselben Schwellen in Oberfläche, Glocke und Monitor. `/health` dient Docker und dem Proxy; mit Datenbankprüfung würde Docker die Anwendung bei kurzen Aussetzern neu starten. Prometheus wird nicht betrieben.
- **Version:** 0.45.0

## PostgreSQL 18 mit neuem Volume (0.44.0)

- **Entscheidung:** Umstieg von PostgreSQL 17 auf 18 per Sicherung und Wiederherstellung in ein neues Volume `db-data-18`; kein `pg_upgrade`. Basis-Images per Digest festgelegt, Aktualisierung über Dependabot.
- **Grund:** Das Image erwartet ab 18 einen anderen Einhängepunkt (`/var/lib/postgresql`). `pg_upgrade` bräuchte beide Versionen in einem Container; Sicherung und Wiederherstellung sind ohnehin vorhanden und regelmäßig getestet. Das alte Volume bleibt für ein Zurück.
- **Version:** 0.44.0

## Bezeichner im Code deutsch und englisch (0.43.1)

Abgelöst durch „Neuer Code mit deutschen Namen“.

- **Entscheidung:** Bezeichner und Kommentare folgen dem umgebenden Code; viele Module sind deutsch benannt. Neue Module dürfen englisch sein. Abweichung vom Baukasten (dort: Code englisch).
- **Grund:** Das Projekt ist so gewachsen; eine Umbenennung brächte großen Diff ohne Nutzen.
- **Version:** 0.43.1

## Bereichsnamen bleiben fachlich (0.43.1)

- **Entscheidung:** Die Namen einzelner Bereiche (z. B. „Pläne (KBB)“, „Hinter den Kulissen“, „Spielplan“) bleiben fachlich und werden nicht neutralisiert. Beispiele, Platzhalter, Testdaten und die Spezifikation verwenden dagegen neutrale Begriffe.
- **Grund:** Die Bereiche heißen so, wie die Nutzenden sie kennen. Eine einstellbare Umbenennung wäre Aufwand ohne Nutzen für den Betrieb. Rückschlüsse auf einen bestimmten Betreiber ergeben sich erst zusammen mit weiteren Begriffen, die deshalb neutral sind.
- **Version:** 0.43.1
