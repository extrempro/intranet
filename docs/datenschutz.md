# Datenschutz

Stand: Version 0.53.2

Welche Daten über Personen das Intranet verarbeitet, wozu, wer sie sieht und wann sie gelöscht werden. Grundlage für das Verzeichnis der Verarbeitungstätigkeiten, die Unterlage für den Betriebsrat und die Datenschutzhinweise. Rechtliche Bewertungen trifft die Datenschutzbeauftragte bzw. der Betreiber; was noch zu klären ist, steht als **[OFFEN]**.

## Grundsätze

- **Datensparsam:** nur, was eine Funktion braucht. Keine Lesebestätigungen, keine Klickzahlen je Person, kein Nachweis, wer welches Video gesehen hat.
- **Getrennt:** Mandanten und interne Inhalte von Einheiten trennt die Datenbank selbst (Row-Level Security).
- **Privat bleibt privat:** Nachrichten, Benachrichtigungen, Entwürfe und Fortschritt in der Mediathek sieht nur die Person selbst, auch nicht die Verwaltung („Ansicht als …“ sperrt sie, Kap. 14.1 der Spezifikation).
- **Verschlüsselt:** jede Datei einzeln (AES-256-GCM); Zugangsdaten zu anderen Systemen verschlüsselt in der Datenbank.
- **Protokolle ohne Inhalte:** Das Protokoll der Verwaltung hält fest, wer was wann geändert hat, aber keine Inhalte von Beiträgen oder Nachrichten. IP-Adressen nur gekürzt.

## Datenarten

| Daten                                                                          | Zweck                                                  | Wer sieht sie                           | Herkunft                                                         |
| ------------------------------------------------------------------------------ | ------------------------------------------------------ | --------------------------------------- | ---------------------------------------------------------------- |
| Stammdaten (Name, Mailadresse, Mandant, Abteilungen, Funktion, Kontaktangaben) | Anmeldung, Personensuche, Organigramm, Zuständigkeiten | alle Angemeldeten                       | Microsoft Entra ID bzw. Verwaltung; Ergänzungen durch die Person |
| Profilfoto                                                                     | Personensuche, Absender                                | alle Angemeldeten                       | Person selbst bzw. Entra                                         |
| Rollen und Rechte                                                              | Zugriffskontrolle                                      | Person selbst, System-Admins            | Verwaltung, Gruppen in Entra                                     |
| Beiträge, Termine, FAQs, Anzeigen, Dokumente                                   | Inhalte des Intranets                                  | je nach Zielgruppe                      | Verfasserin bzw. Verfasser                                       |
| Reaktionen                                                                     | Rückmeldung zu Beiträgen                               | nur die Anzahl, auch für die Verwaltung | Person selbst                                                    |
| Umfrage-Antworten                                                              | Umfragen                                               | Team der Umfrage; anonym ohne Namen     | Person selbst                                                    |
| Nachrichten                                                                    | Austausch                                              | nur Beteiligte                          | Beteiligte                                                       |
| Benachrichtigungen, Einstellungen dazu, Push-Abos                              | Hinweise auf Neues                                     | nur die Person                          | System, Person selbst                                            |
| Fortschritt in der Mediathek (Sekunde, Datum)                                  | „Weiter, wo du warst“                                  | nur die Person (abschaltbar)            | Person selbst                                                    |
| Sitzungen, Anmeldeprotokoll (gekürzte IP), Passkeys, TOTP                      | sichere Anmeldung                                      | Person selbst; Protokoll: System-Admins | System                                                           |
| Protokoll der Verwaltung, Sicherheitsprotokoll                                 | Nachvollziehbarkeit, Sicherheit                        | System-Admins                           | System                                                           |
| Rückmeldungen mit Bildschirmfoto                                               | Fehler melden                                          | System-Admins                           | Person selbst                                                    |

## Löschfristen

Standardwerte, in der Verwaltung einstellbar, sofern Optionen angegeben.

| Daten                                 | Frist (Standard)                                          | Optionen                  |
| ------------------------------------- | --------------------------------------------------------- | ------------------------- |
| Anzeigen am Schwarzen Brett           | 30 Tage nach Ablauf/Erledigt/Ablehnung                    | sofort, 14, 30, 90 Tage   |
| Vergangene Termine (Abteilungen/Hubs) | 3 Monate                                                  | 1 Monat, 3 Monate, 1 Jahr |
| Archivierte Hubs                      | 2 Jahre                                                   | 1, 2, 3 Jahre             |
| Geschlossene Gespräche                | 90 Tage                                                   | 30, 90 Tage, 1 Jahr       |
| Abgelehnte Hub-Anträge                | 90 Tage                                                   | 30, 90 Tage, 1 Jahr       |
| Vergessene Pläne des KBB              | 3 Monate nach „Gültig bis“                                | 1, 3, 6 Monate, 1 Jahr    |
| Speisepläne                           | am Tag nach „Gültig bis“                                  | –                         |
| Vereinbarungen                        | beim Ersetzen                                             | –                         |
| Dateien gelöschter Inhalte            | sofort (Schlüssel wird vernichtet)                        | –                         |
| Deaktivierte Konten                   | 90 Tage                                                   | 30, 90, 180 Tage          |
| Profilfotos                           | sofort bei Deaktivierung oder auf Wunsch                  | –                         |
| Reaktionen                            | mit Beitrag bzw. Konto                                    | –                         |
| Benachrichtigungen (Glocke)           | 90 Tage                                                   | 30, 90, 180 Tage          |
| Protokoll der Verwaltung              | 1 Jahr                                                    | 6 Monate, 1, 2, 3 Jahre   |
| Anmeldeprotokoll (gekürzte IP)        | 30 Tage                                                   | 7, 30, 90 Tage            |
| Sitzungen                             | sofort nach Ende                                          | –                         |
| Kalender-Abo-Links                    | nach 12 Monaten ohne Abruf                                | –                         |
| Technische Fehlerprotokolle           | ohne Namen und Inhalte                                    | einstellbar               |
| Rückmeldungen                         | nach Abschluss                                            | einstellbar               |
| Bildschirmfotos zu Fehlermeldungen    | 30 Tage nach Abschluss                                    | –                         |
| Fortschritt in der Mediathek          | nach 90 Tagen, beim Ende des Videos oder beim Ausschalten | –                         |

Weitere Regeln:

- Infoterminals zeigen freigegebene Inhalte ohne Anmeldung, auch Gästen. Sie speichern nichts über Personen, die sie benutzen; zum Gerät werden Name, Standort und letzter Kontakt gespeichert, bis es entfernt wird. Der Kontakt eines Standorts erscheint dort nicht. Stehen Namen in einem Plan oder Beitrag, sind sie nach dem Freigeben für alle lesbar; darauf weisen Formular und Handbuch hin.
- Beiträge gehören der Einheit und bleiben beim Deaktivieren eines Kontos erhalten.
- Reaktionen: nur „hat reagiert“ wird gespeichert, angezeigt nur die Anzahl – auch der Verwaltung.
- Lokale Konten: Ein Cookie merkt sich 180 Tage, dass sich ein Konto an diesem Gerät angemeldet hat (nur Zeitpunkt und Signatur, kein Name). Zweck ist allein der Schutz vor dem Aussperren durch fremde Fehlversuche. Es bleibt nach dem Abmelden und verliert mit einer Passwortänderung seine Wirkung. Zur Person speichert die Datenbank Zahl und Zeitpunkt der letzten Fehlversuche, getrennt nach zweitem Faktor und Passwort an bekannten Geräten; beides steht in „Meine Daten“, ebenso der folgende Zähler. Passwörter an unbekannten Geräten zählen je eingegebener Adresse, auch wenn es dazu kein Konto gibt: Gespeichert werden nur eine Signatur der Adresse (nicht umkehrbar), Zahl und Zeitpunkt, gelöscht nach einem Tag ohne weiteren Versuch.
- Offline gespeicherte Pläne liegen auf dem Gerät und werden beim Abmelden gelöscht.
- Sicherungen enthalten gelöschte Daten bis zum Ablauf ihrer Aufbewahrung (`docs/inbetriebnahme.md`, Sicherung).

## Empfänger und Auftragsverarbeiter

| Empfänger                             | Was                                                                                                                                                                                         | Wann                                                         |
| ------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------ |
| Microsoft (Entra ID, Graph, Teams)    | Anmeldung, Abgleich der Konten, Benachrichtigungen im Aktivitätsfeed                                                                                                                        | wenn Entra bzw. Teams eingerichtet ist                       |
| Mailserver (SMTP)                     | Mailadresse, Betreff und Text von Benachrichtigungen und Einladungen                                                                                                                        | wenn E-Mail eingerichtet ist                                 |
| S3-kompatibler Speicher               | verschlüsselte Videos der Mediathek                                                                                                                                                         | wenn externer Speicher eingerichtet ist                      |
| Push-Dienste der Browser-Hersteller   | verschlüsselte Push-Nachrichten (Inhalt für den Dienst nicht lesbar); Titel von Nachrichten, internen Beiträgen, „Ansicht als …“ und Rückmeldungen nie, sonst abschaltbar (Sperrbildschirm) | wenn die Person Push einschaltet                             |
| Monitor (z. B. Zabbix), Alarm-Adresse | Zustand des Betriebs ohne Personendaten                                                                                                                                                     | wenn `STATUS_TOKEN` bzw. eine Alarm-Adresse eingerichtet ist |
| Dienst „Have I Been Pwned“            | die ersten 5 Zeichen eines Passwort-Hashes (k-Anonymität)                                                                                                                                   | beim Setzen eines lokalen Passworts                          |

Berechtigungen bei diesen Systemen: [berechtigungen.md](berechtigungen.md).

## Rechte der Betroffenen

- **Auskunft und Kopie:** „Meine Daten herunterladen“ unter Konto → Meine Daten: ZIP mit JSON (Profil, Mitgliedschaften und Rollen, Einstellungen, Anmeldungen, Protokolleinträge zur Person, Benachrichtigungen, ganze eigene Gespräche mit den Nachrichten aller Beteiligten, Titel eigener Beiträge, Reaktionen, Umfragen, Fortschritt, Hubs, Anträge, Rückmeldungen, Entwürfe) und Profilfoto. Ohne Geheimnisse (Passwort-Hash, Schlüssel, Token) und ohne Bildschirmfotos. Antworten eines Postfachs zeigen wie in der Oberfläche nur den Namen des Postfachs; Protokolleinträge über andere Personen ohne Einzelheiten. Nicht enthalten sind technische Lesestände von Gesprächen und Bearbeitungsspuren („zuletzt geändert von“) an Inhalten der Einheiten. Nach erneuter Anmeldung, höchstens 5 je Stunde, im Protokoll. Für Auskunftsersuchen (z. B. ausgeschiedene Personen) erzeugen System-Admins denselben Export unter Verwaltung → Benutzer → Person → Auskunft; die Person bekommt einen Hinweis in der Glocke.
- **Berichtigung:** Kontaktangaben und Foto ändert die Person selbst, Stammdaten kommen aus Entra bzw. der Verwaltung.
- **Löschung:** über die Fristen oben; Fortschritt und Profilfoto löscht die Person selbst.

## Offen

- **[OFFEN]** Rechtsgrundlagen je Verarbeitung (z. B. Beschäftigtendatenschutz, Betriebsvereinbarung).
- **[OFFEN]** Eintrag im Verzeichnis der Verarbeitungstätigkeiten, Verträge zur Auftragsverarbeitung mit den Empfängern oben.
- **[OFFEN]** Unterlage für den Betriebsrat (Daten, Auswertbarkeit, Protokolle; Fortschritt in der Mediathek und „Ansicht als …“ nach § 87 Abs. 1 Nr. 6 BetrVG; was Push-Nachrichten auf dem Sperrbildschirm privater Geräte zeigen).
- **[OFFEN]** Datenschutzhinweise in der App (Seite „Rechtliches“) mit den Angaben dieses Dokuments abgleichen.
