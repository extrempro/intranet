# Inbetriebnahme

Schritt für Schritt vom leeren Server zum laufenden Intranet, danach Updates und Störungen. Was eingerichtet ist, zeigt **Verwaltung → System → Startklar**. Vor dem Start sollte dort nichts mehr rot sein.

Für den Betrieb wird nichts im Repo geändert: Alle Werte stehen in den Umgebungsvariablen (`.env` oder die Variablen deiner Docker-Verwaltung), die Images kommen fertig aus der GitHub Container Registry.

## 1. Voraussetzungen

- **Docker-Host** mit Docker Compose v2 (direkt oder über eine Docker-Verwaltung). Etwa 2 CPU, 4 GB RAM, Platz für Datenbank, Dateien und Sicherungen (Sicherungen am besten auf einem eigenen Datenträger, siehe [backup/README.md](../backup/README.md)).
- **Reverse Proxy** mit eigener Adresse, z. B. `intranet.example.org`, und gültigem Zertifikat.
- **Microsoft Entra ID**: Recht, eine App-Registrierung anzulegen und Administratorzustimmung zu erteilen; zwei Gruppen (Zugang, System-Admins).
- **SMTP-Server** oder interner Relay.
- **Ausgehende Verbindungen** vom Docker-Host:

| Ziel                                                                                            | Wofür                                   |
| ----------------------------------------------------------------------------------------------- | --------------------------------------- |
| `ghcr.io`                                                                                       | Images laden                            |
| `login.microsoftonline.com`, `graph.microsoft.com`                                              | Anmeldung, Abgleich, Teams-Meldungen    |
| `api.pwnedpasswords.com`                                                                        | Prüfung neuer Passwörter lokaler Konten |
| `fcm.googleapis.com`, `*.push.services.mozilla.com`, `*.push.apple.com`, `*.notify.windows.com` | Web Push                                |
| SMTP-Server                                                                                     | E-Mails                                 |

## 2. Schlüssel und Passwörter erzeugen

Auf einem Arbeitsplatz, nicht auf dem Server. Alles kommt in den Passwortmanager (Sammlung der IT-Abteilung), **bevor** das Intranet startet.

```bash
openssl rand -base64 32        # ENCRYPTION_KEY
openssl rand -base64 24        # POSTGRES_PASSWORD
openssl rand -base64 24        # APP_DATABASE_PASSWORD (anderer Wert!)
age-keygen -o intranet-sicherung.key   # Schlüssel für die Sicherungen
```

- **`ENCRYPTION_KEY`** schützt Dateien, TOTP-Schlüssel, SMTP-Passwort und Push-Schlüssel. Geht er verloren, sind Dateien und Sicherungen wertlos. Nie ändern.
- Von `intranet-sicherung.key` kommt nur der **öffentliche** Schlüssel (`age1…`) in `BACKUP_AGE_RECIPIENTS`. Den privaten Schlüssel nur im Passwortmanager ablegen, danach die Datei löschen.

## 3. Microsoft Entra

Unter **App-Registrierungen → Neue Registrierung**, „Nur Konten in diesem Organisationsverzeichnis“.

1. **Authentifizierung**: Plattform „Web“, Umleitungs-URI `https://<Adresse>/anmelden/entra/callback`.
2. **Zertifikate & Geheimnisse**: Clientgeheimnis anlegen → `ENTRA_CLIENT_SECRET`. Ablaufdatum im Kalender eintragen; vor Ablauf ein neues anlegen und in den Umgebungsvariablen tauschen.
3. **API-Berechtigungen** (Microsoft Graph), danach **Administratorzustimmung erteilen**:
   - Delegiert: `openid`, `profile`, `email`, `User.Read`, `GroupMember.Read.All`
   - Anwendung: `User.Read.All`, `GroupMember.Read.All` (nächtlicher Abgleich, Personensuche beim Hinzufügen ins Team), `TeamsActivity.Send` (Teams-Meldungen)
4. **API verfügbar machen** (für die Teams-App):
   - Anwendungs-ID-URI: `api://<Adresse ohne https://>/<Client-ID>`
   - Bereich `access_as_user` (Administratoren und Benutzer)
   - Autorisierte Clientanwendungen: `1fec8e78-bce4-4aaf-ab1b-5451cc387264` (Teams Desktop und Mobil) und `5e3ce6c0-2b1f-4285-8d4b-75ee78787346` (Teams im Browser). Soll die App auch in Outlook und Microsoft 365 laufen, zusätzlich deren Client-IDs (Liste in `src/lib/server/teams-sso.ts`).
5. **Zugangsgruppe**: Object-ID der Gruppe, deren Mitglieder sich mit Microsoft anmelden dürfen → `ENTRA_ACCESS_GROUP_ID`. System-Admins vergibt das Intranet selbst (siehe 6.); weitere Rollen lassen sich unter „Rollen aus Entra-Gruppen“ an Gruppen hängen.
6. **Bedingter Zugriff**: Prüfen, dass die App-Registrierung in den Richtlinien enthalten ist (MFA, ggf. konforme Geräte). Das gilt auch für die Anmeldung in der Teams-App und für die erneute Anmeldung vor kritischen Verwaltungsaktionen.

Tenant-ID und Client-ID stehen auf der Übersichtsseite der Registrierung.

## 4. Compose-Projekt

1. Compose-Projekt mit der `docker-compose.yml` aus dem Repo anlegen (von Hand oder über deine Docker-Verwaltung).
2. **Umgebungsvariablen** hinterlegen (`.env` neben der Compose-Datei oder in der Docker-Verwaltung). Vorlage mit Erklärungen: [.env.example](../.env.example). Mindestens:

| Variable                                                                | Wert                                                                                      |
| ----------------------------------------------------------------------- | ----------------------------------------------------------------------------------------- |
| `INTRANET_VERSION`                                                      | Version aus den [Releases](https://github.com/extrempro/intranet/releases), z. B. `0.7.0` |
| `ORIGIN`                                                                | `https://<Adresse>`, genau wie im Browser                                                 |
| `APP_PORT`, `APP_BIND`                                                  | Port und interne Adresse des Docker-Hosts (nur der Proxy erreicht die Anwendung)          |
| `ADDRESS_HEADER`, `XFF_DEPTH`                                           | `X-Forwarded-For` und `1` (siehe 5.)                                                      |
| `POSTGRES_USER`, `POSTGRES_DB`                                          | `intranet`                                                                                |
| `POSTGRES_PASSWORD`, `APP_DATABASE_PASSWORD`                            | aus 2.                                                                                    |
| `ENCRYPTION_KEY`                                                        | aus 2.                                                                                    |
| `BACKUP_AGE_RECIPIENTS`                                                 | öffentlicher age-Schlüssel aus 2.                                                         |
| `ENTRA_TENANT_ID`, `ENTRA_CLIENT_ID`, `ENTRA_CLIENT_SECRET`             | aus 3.                                                                                    |
| `TEAMS_APP_ID`                                                          | erst nach dem Verteilen der Teams-App (siehe 7.)                                          |
| `ENTRA_ACCESS_GROUP_ID`                                                 | aus 3.                                                                                    |
| `SMTP_HOST`, `SMTP_SECURITY`, `SMTP_USER`, `SMTP_PASSWORD`, `MAIL_FROM` | SMTP (auch später in der Verwaltung pflegbar)                                             |
| `PUSH_CONTACT`                                                          | z. B. `mailto:it@example.org` (ohne Angabe: `ORIGIN`)                                     |

3. **Umgebungsvariablen prüfen** (ab Version 0.51.0), im Ordner mit der `.env`; das Image muss dafür abrufbar sein (siehe 4.):

   ```
   docker run --rm -i --network none ghcr.io/extrempro/intranet:<Version> node scripts/env-pruefen.mjs - < .env
   ```

   Das Skript liest nur die Eingabe, verbindet sich nirgends hin und gibt keinen Wert aus. Es meldet fehlende Pflichtwerte, Platzhalter aus der Vorlage, ein `$` in Werten (Docker Compose liest das als Variable), zu kurze oder störende Passwörter, einen falschen `ENCRYPTION_KEY` und unvollständige Angaben zu Entra, SMTP und Sicherung. „Fehler“ vor dem Start beheben, „Hinweise“ lesen. Es prüft Form und offensichtliche Fehler, bewertet aber nicht, wie stark ein Passwort oder Schlüssel ist: Erzeuge sie wie in 2. beschrieben. Die Prüfung ersetzt „Startklar“ nicht: Ob die Werte stimmen, zeigt sich erst im Betrieb.

4. **Images**: Die Pakete `ghcr.io/extrempro/intranet`, `intranet-backup` und `intranet-video` müssen öffentlich sein (GitHub → Packages → Package settings → Change visibility). Sonst auf dem Host `docker login ghcr.io` mit einem Token mit `read:packages`.

## 5. Reverse Proxy

- Ziel: `http://<interne Adresse des Docker-Hosts>:<APP_PORT>`, öffentlich nur per HTTPS. Läuft der Proxy auf einem anderen Server, die Verbindung über ein internes Netz oder VPN führen.
- Header **`X-Forwarded-For`** an die Anwendung weitergeben. Mit `ADDRESS_HEADER=X-Forwarded-For` und `XFF_DEPTH=1` sieht das Intranet dann die echte Adresse (Begrenzungen je IP, Anmeldeprotokoll). Reihenfolge: zuerst im Proxy aktivieren, dann die Variable setzen; fehlt der Header, antwortet die Anwendung mit einem Fehler.
- Anfragen bis **21 MB** zulassen (Hochladen von Dateien), Zeitlimit mindestens 60 Sekunden.
- Nichts zwischenspeichern; die Anwendung setzt eigene `Cache-Control`-Header.
- Header **`X-Content-Type-Options: nosniff`** für alle Antworten setzen. Die Anwendung setzt ihn selbst, nur für die festen statischen Dateien des Builds (`/_app/…`, Symbole, Manifest) nicht.

## 6. Erster Start

1. Das Projekt starten (`docker compose up -d`). Die Anwendung spielt die Migrationen ein.
2. `https://<Adresse>/health` muss `ok` zeigen.
3. **Einrichtungslink** aus dem Log holen (`docker compose logs app`):
   `https://<Adresse>/einrichtung/…`. Er gilt 24 Stunden und nur einmal; ein Neustart der Anwendung erzeugt einen neuen, solange die Einrichtung nicht abgeschlossen ist. Den Link sieht nur, wer die Logs lesen darf.
4. Im Browser öffnen und einrichten:
   - **Hauptmandant**: Name, Kürzel, E-Mail-Domains, Akzentfarben
   - **Erster Admin** als lokales Konto: Name und E-Mail-Adresse mit einer der Domains, dann Passwort, zweiter Faktor (App oder Passkey) und Wiederherstellungscodes. Zugang und Codes in den Passwortmanager: Das ist auch der **Notfallzugang**, wenn die Anmeldung mit Microsoft nicht geht.
5. Nach der ersten Anmeldung steht auf der Startseite „Das Intranet ist noch nicht fertig eingerichtet“ mit dem Knopf **„Einrichtung fortsetzen“** (solange es keine Abteilung gibt; später unter Verwaltung → System → „Schritt für Schritt einrichten“). Die Einrichtung führt Schritt für Schritt durch dieselben Punkte wie **Startklar** und danach durch die ersten Inhalte:
   - **Adressen hinter dem Reverse Proxy**: „erkannt“ muss die öffentliche Adresse deines Geräts sein, nicht die des Proxys.
   - **Anmeldung**: Entra-Werte prüfen, „Verbindung prüfen“, dann „Jetzt abgleichen“. Danach mit deinem Microsoft-Konto anmelden und dir unter Benutzer und Rollen (oder über „Rollen aus Entra-Gruppen“) die Rolle System-Admin geben.
   - **E-Mail**: unter Benachrichtigungen „Test-E-Mail an mich“.
   - **Datenschutz und Impressum**: beim Hauptmandanten die Links eintragen, dazu Farben, Symbol und weitere Domains.
   - **Sicherung**: Beim ersten Start sichert der Dienst sofort und testet die Wiederherstellung. Nach ein paar Minuten muss der Punkt grün sein.
6. Weitere Mandanten, Abteilungen, Hubs und Standorte anlegen (Handbuch „Verwaltung im Überblick“).

## 7. Speicher (optional: S3)

Ohne weitere Einstellung liegen alle Dateien lokal im Volume `files-data`. Für große Mengen, etwa Videos, lässt sich ein S3-kompatibler Objektspeicher anbinden:

1. Beim Anbieter einen **privaten Bucket** anlegen und die **Versionierung** einschalten. Eine **Lifecycle-Regel** löscht alte Versionen nach einer Frist (z. B. 30 Tage).
2. Zugangsdaten anlegen, die **nur auf diesen Bucket** zugreifen können. Einen AV-Vertrag mit dem Anbieter abschließen.
3. **Verwaltung → Speicher → S3-Speicher hinzufügen**: Name, Endpoint (nur `https://`), Region, Bucket, Access Key, Secret Key. Das Intranet prüft die Verbindung (Schreiben, Lesen, Löschen, Versionierung) vor dem Speichern.
4. Unter **Was wo liegt** je Inhaltsart den Speicherort wählen. Mit „Vorhandene Dateien umziehen“ zieht ein Hintergrundauftrag die bisherigen Dateien um: kopieren, prüfen, erst dann am alten Ort löschen.

Die Dateien im Bucket sind vom Intranet verschlüsselt; der Anbieter sieht keine Inhalte. Die Sicherung des Intranets (Dienst `backup`) enthält für diese Dateien nur die Verweise in der Datenbank; gesichert werden sie über die Versionierung im Bucket.

**Videos der Mediathek:** Bei der Inhaltsart „Videos“ landen neue Videos am gewählten Ort; vorhandene bleiben, wo sie sind (kein Umzug). Liegen sie lokal, wachsen `files-data` und damit die Sicherung entsprechend. Die **Obergrenze** der Mediathek (Standard 500 GB) stellst du unter Verwaltung → Speicher ein.

### Umwandlung der Videos (Dienst `video`)

Der Dienst `video` wandelt hochgeladene Videos mit ffmpeg um und erzeugt deutsche Untertitel mit Whisper (whisper.cpp, Modell large-v3-turbo, im Image enthalten, etwa 600 MB). Auf Wunsch schlägt er aus den geprüften Untertiteln eine Zusammenfassung und Kapitel vor (llama.cpp mit dem Sprachmodell Gemma 4 E4B von Google, Apache 2.0, im Image enthalten, etwa 5 GB). Er hat kein Netz, ein schreibgeschütztes Dateisystem und keine Rechte; mit der Anwendung teilt er nur das Volume `video-arbeit`, in dem Originale kurz liegen. Es läuft immer nur eine Umwandlung gleichzeitig. Grenzen in der `.env`:

- `VIDEO_CPUS` (Standard 2, ganze Zahl): CPU-Kerne für Umwandlung und Spracherkennung. Mehr Kerne = schneller, aber weniger Luft für die Anwendung.
- `VIDEO_SPEICHER` (Standard `8g`): Arbeitsspeicher; die Spracherkennung braucht etwa 1 GB, das Sprachmodell für Vorschläge etwa 6 GB. Mit `3g` laufen Umwandlung und Untertitel, Vorschläge schlagen dann fehl.

Die Spracherkennung setzt einen x86-64-Prozessor mit AVX2 voraus (alle Server-CPUs seit etwa 2013).

Als Faustregel dauern Umwandlung und Untertitel mit 2 Kernen zusammen etwa doppelt so lange wie das Video. Ein Vorschlag dauert mit 2 Kernen einige Minuten, bei langen Videos länger; Umwandlungen haben Vorrang. Für die Arbeitsdateien braucht der Host freien Platz in der Größe der größten Uploads (bis 4 GB je Video, höchstens 3 gleichzeitig je Person).

## 8. Teams-App

1. Verwaltung → Benachrichtigungen → Teams: **Aussehen** festlegen, Teams-Meldungen einschalten, **App-Paket** herunterladen.
2. Im **Teams Admin Center** unter „Apps verwalten“ hochladen und per **Setup-Richtlinie** für die Intranet-Gruppe installieren.
3. Die **App-ID** (steht unter „Aussehen der Teams-App“) als `TEAMS_APP_ID` in die `.env` eintragen. So bleibt sie auch nach einer Neuinstallation mit neuer Datenbank gleich (eine Wiederherstellung aus der Sicherung behält sie ohnehin); sonst meldet Teams „App nicht gefunden“ und die App muss neu verteilt werden. Nach einer neuen Datenbank beginnt die Paketversion wieder bei 1.0.1: vor dem Aktualisieren im Teams Admin Center so oft „Neue Version erzeugen“, bis sie über der hochgeladenen liegt.
4. „Testmeldung an mich“ senden und in Teams auf Desktop, im Browser, auf iPhone und Android prüfen: Die Meldung erscheint unter „Aktivität“, ein Klick zeigt den Hinweis auf die neue Benachrichtigung, „In der Intranet-App öffnen“ wechselt in die App.

### Infoterminals (optional)

1. **Verwaltung → Infoterminals → Infoterminal anlegen**: Name, Mandant und, für Speiseplan und Zeiten, der Standort. Der Code gilt einmal und 60 Minuten.
2. Am Gerät `https://<Adresse>/terminal` öffnen und den Code eingeben. Das Gerät muss Cookies dauerhaft behalten (kein privates Fenster, kein Löschen beim Beenden), sonst ist nach jedem Neustart ein neuer Code nötig.
3. Den Browser im **Kiosk-Modus** des Betriebssystems fest auf `/terminal` starten: keine Adresszeile, keine weiteren Fenster, keine Downloads, kein Zugriff auf Einstellungen oder andere Programme, automatischer Start nach Stromausfall. Das Intranet kann das nicht erzwingen.
4. Eigenes Benutzerkonto ohne Rechte auf dem Gerät, keine gespeicherten Passwörter, USB-Anschlüsse nicht zugänglich, möglichst ein getrenntes Netz, aus dem nur das Intranet erreichbar ist.
5. Gerät verloren oder ersetzt: in der Verwaltung **Entfernen**; es zeigt sofort nichts mehr an.

## 9. Vor dem Start

- [ ] Startklar ohne Fehler und Hinweise
- [ ] Falls S3 genutzt wird: Verbindung geprüft, Versionierung an, AV-Vertrag abgeschlossen
- [ ] Wiederherstellen einmal geprobt ([backup/README.md](../backup/README.md)), privater age-Schlüssel und `ENCRYPTION_KEY` im Passwortmanager
- [ ] Lokalen Admin ausprobiert (lokal anmelden, Verwaltung öffnen), Zugang und Wiederherstellungscodes im Passwortmanager
- [ ] Clientgeheimnis-Ablauf im Kalender
- [ ] Unterlage für den Betriebsrat abgestimmt
- [ ] Externer Penetrationstest ([docs/sicherheit.md](sicherheit.md), offene Punkte)
- [ ] Inhalte: Startseite, erste Neuigkeiten, Rechtliches, FAQs

## 10. Updates

1. In den [Releases](https://github.com/extrempro/intranet/releases) nachsehen, was sich geändert hat.
2. Vor größeren Updates von Hand sichern: `docker compose exec backup sicherung.sh`.
3. `INTRANET_VERSION` auf die neue Version setzen und das Projekt neu bereitstellen (`docker compose pull && docker compose up -d`). Die Anwendung spielt neue Migrationen beim Start selbst ein.
4. Verwaltung → System: Version, Migrationen und Startklar prüfen.

Zurück auf die vorige Version geht nur, wenn das Update keine Migration enthielt. Sonst die Sicherung von vor dem Update wiederherstellen.

### Umstieg auf PostgreSQL 18 (ab Version 0.44.0)

Ab 0.44.0 läuft die Datenbank mit PostgreSQL 18 in einem neuen Volume `db-data-18`. Die Daten kommen über eine Sicherung hinüber; das alte Volume `db-data` bleibt unberührt, damit du zurück kannst. Plane etwa 15 Minuten ohne Intranet ein. Du brauchst den privaten age-Schlüssel aus dem Passwortmanager.

1. **Alte Version, Anwendung anhalten und sichern** (danach wird nichts mehr geschrieben):
   ```sh
   docker compose stop app video
   docker compose exec backup sicherung.sh
   docker compose exec backup cat /backups/status/letzte-sicherung.json   # muss die neue Sicherung als erfolgreich zeigen
   docker compose stop backup   # sonst läuft die alte Sicherung (PostgreSQL 17) gegen die neue Datenbank
   docker compose --profile wiederherstellen run --rm wiederherstellen   # zeigt den Namen der neuen Sicherung
   ```
2. **Neue Version holen:** die `docker-compose.yml` aus dem Release übernehmen, `INTRANET_VERSION=0.44.0` setzen, `docker compose pull`.
3. **Neue Datenbank starten:** `docker compose up -d db`. PostgreSQL 18 legt `db-data-18` leer an.
4. **Sicherung einspielen:**
   ```sh
   docker compose --profile wiederherstellen run --rm -T wiederherstellen <Name> < intranet-sicherung.key
   ```
5. **Alles starten:** `docker compose up -d`. Die Anwendung setzt das Passwort der App-Rolle und prüft die Migrationen.
6. **Prüfen:** Verwaltung → System (Version, Migrationen, Startklar), ein paar Seiten und eine Datei öffnen. Am nächsten Tag: Sicherung und Wiederherstellungstest grün.

**Zurück**, falls etwas nicht passt: die `docker-compose.yml` und `INTRANET_VERSION` der vorigen Version wieder einsetzen und `docker compose up -d`; sie nutzt weiter `db-data` mit dem Stand vor dem Umstieg. Was seit dem Umstieg geschrieben wurde, fehlt dann. Zwei Folgen:

- Die Dateien (`files-data`) teilen sich beide Versionen. Seit dem Umstieg gelöschte Dateien fehlen der alten Datenbank, neue bleiben ohne Zuordnung liegen; der Wiederherstellungstest meldet dann fehlende Dateien. Am saubersten: nach dem Zurück die Sicherung aus Schritt 1 wiederherstellen (Datenbank und Dateien).
- Sicherungen, die PostgreSQL 18 angelegt hat, lassen sich mit der alten Version womöglich nicht einspielen. Nach einem Zurück nur Sicherungen von vor dem Umstieg verwenden.

**Aufräumen** nach etwa vier Wochen ohne Probleme: `docker volume ls` zeigt das alte Volume (`<projekt>_db-data`), dann `docker volume rm <projekt>_db-data`. Vorsicht bei „ungenutzte Volumes entfernen“ in deiner Docker-Verwaltung: Das löscht `db-data` schon vorher, weil die Compose-Datei es nicht mehr nennt.

## 11. Störungen

### Überwachung

Das Intranet prüft sich alle 5 Minuten selbst und meldet Änderungen den System-Admins in der Glocke, auf Wunsch auch per Mail (Verwaltung → System). Fällt es ganz aus, kann es nicht melden. Dafür fragt ein Monitor den Zustand ab.

1. **Token erzeugen** und in die `.env` eintragen, dann `docker compose up -d`:
   ```sh
   echo "STATUS_TOKEN=$(openssl rand -hex 32)" >> .env
   ```
   Ohne `STATUS_TOKEN` gibt es `/status` nicht. Verwaltung → System zeigt „Abfrage für einen Monitor: eingerichtet“.
2. **Am Proxy** `/status` nach außen sperren. Der Monitor fragt intern ab, direkt `http://<APP_BIND>:<APP_PORT>/status`. Für `/status` zählt immer die Adresse der Verbindung, `ADDRESS_HEADER` gilt dort nicht. Der Token geht dabei unverschlüsselt durchs interne Netz: Monitor und Docker-Host im selben geschützten Netz (oder VPN) betreiben.
3. **Zabbix 7.0:** Die Vorlage [`docs/zabbix/intranet.yaml`](zabbix/intranet.yaml) importieren (Datenerfassung → Vorlagen → Importieren), dem Host zuweisen und dort die Makros setzen:

   | Makro                      | Wert                                                      |
   | -------------------------- | --------------------------------------------------------- |
   | `{$INTRANET.URL}`          | interne Adresse, z. B. `http://10.0.0.10:3000`            |
   | `{$INTRANET.PUBLIC.URL}`   | öffentliche Adresse, z. B. `https://intranet.example.com` |
   | `{$INTRANET.STATUS.TOKEN}` | Wert von `STATUS_TOKEN` (Typ „Geheimer Text“)             |

   Die Vorlage fragt jede Minute ab und löst aus: `/status` antwortet 5 Minuten nicht, `/health` von außen schlägt fehl, eine Prüfung steht auf Fehler (hoch) oder Warnung (Warnung). Die Schwellen (Sicherung älter als 26 Stunden, weniger als 10 % Speicher frei) bewertet das Intranet selbst.

4. **Doppelte Mails vermeiden:** Verschickt Zabbix die Alarme, das Feld „Alarm-Adresse“ unter Verwaltung → System leer lassen.

Andere Monitore: `GET /status` mit `Authorization: Bearer <Token>`; HTTP 200 heißt in Ordnung oder Warnung, 503 Fehler. Aufbau der Antwort in `docs/spec.md`, Kap. 14.2. Mehr als 30 Abfragen in der Minute oder mehr als 10 falsche Tokens in 10 Minuten je Adresse beantwortet das Intranet mit 429; ein richtiger Token wird wegen fremder Fehlversuche nicht gesperrt.

### Häufige Störungen

- **Logs**: `docker compose logs app`. Docker behält je Container 3 × 10 MB.
- **Anmeldung mit Microsoft geht nicht**: mit dem lokalen Admin anmelden, unter Anmeldung „Verbindung prüfen“. Häufig: Clientgeheimnis abgelaufen, Administratorzustimmung fehlt, `ORIGIN` passt nicht zur Umleitungs-URI.
- **Alle Anfragen mit Fehler 400/500 nach einer Änderung am Proxy**: `ADDRESS_HEADER` gesetzt, aber der Proxy schickt den Header nicht.
- **Sicherung rot**: Verwaltung → System zeigt den Grund; System-Admins bekommen zusätzlich eine Benachrichtigung.
- **Speicher voll**: Verwaltung → System meldet unter 10 % freiem Platz einen Fehler. Auf dem Docker-Host mit `df -h` und `docker system df` nachsehen; keine Volumes löschen, bevor klar ist, welche es sind.
- **Kein lokaler Admin erreichbar** (Zugang verloren, nach einer Wiederherstellung): `docker compose exec app node scripts/notfall-admin.mjs` erzeugt einen Link für einen weiteren lokalen System-Admin (24 Stunden, einmalig, im Protokoll). Nimm eine eigene E-Mail-Adresse, z. B. `it-notfall@…`.
- **Daten wiederherstellen**: [backup/README.md](../backup/README.md).

## 12. Einstellungen auf GitHub (Repository)

Einmalig im Repository einstellen; hier steht, was eingestellt sein soll (ohne Namen und Token). Ob es erledigt ist, wird nicht im Repo festgehalten.

- **Branch-Schutz für `main`:** nur per Pull Request, Pflichtprüfungen der CI (`check`, `docs`, `docker`, `e2e`, `sicherheitskritisch`), kein Force-Push, kein Löschen, **auch für Admins**.
- **Actions:** Standardrechte des `GITHUB_TOKEN` nur lesend; „Allow GitHub Actions to create and approve pull requests“ aus; Workflows aus Forks fremder Personen erst nach Freigabe.
- **Zugriff von Claude-Sitzungen** (GitHub App oder Token) nur auf dieses Repository, Tokens mit kurzer Laufzeit.
- **Private Vulnerability Reporting** an, **Secret Scanning** mit **Push Protection** an.
