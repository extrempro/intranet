# Gestaltung

Stand: Version 0.43.2

Ruhig, freundlich, gut lesbar: ein Intranet für alle im Haus, am PC, am Tablet und am Handy.

Gestaltungsregeln des Intranets. Quelle der Werte ist `src/app.css`; maschinenlesbar stehen sie in [`design/tokens.json`](../design/tokens.json) (W3C Design Tokens, hell und dunkel). Jeder Mandant kann in der Verwaltung eine eigene Akzentfarbe setzen; die Tokens zeigen den Standard. Ändert sich `src/app.css`, werden `design/tokens.json` und dieses Dokument im selben Pull Request nachgezogen.

## Sprache und Ton

- **Du, nicht Sie.** „Bitte prüf deine Angaben“, „Dein Name erscheint nicht.“
- **Einfache Sprache, keine Technik.** „Gespeichert.“ statt „Datensatz erfolgreich persistiert“.
- **Kurz und konkret.** Knöpfe sagen, was passiert: „Speichern und freigeben“, „Internen Beitrag schreiben“, „Zurück“. Kein „OK“ oder „Absenden“.
- **Fehlermeldungen** sagen, was fehlt, und wie es weitergeht: „Der Beitrag braucht einen Text.“
- **Datum** immer deutsch: `25.11.2026`, Zeiten mit „Uhr“.
- **Keine Emojis** in der Oberfläche.

## Farben

- **Neutral zuerst.** `hintergrund` für die Seite, `flaeche` für Karten, `text` und `text-gedaempft` für Schrift. Die Oberfläche ist überwiegend hell bzw. dunkel neutral.
- **Ein Akzent.** `akzent` für Links, aktive Reiter und Schilder; `fuellung` für Hauptknöpfe mit Schrift in `auf-fuellung`. Auf einer Seite gibt es höchstens einen Hauptknopf.
- **`toenung`** ist immer 15 % `akzent` auf `flaeche`: Grund von Schildern und Platzhaltern ohne Bild, Schrift darauf in `akzent`.
- **Zustände** haben eigene Farben und stehen nie allein: Fehler (`fehler-*`), Warnung (`warnung-*`), Bestätigung (`erfolg-hintergrund`), Information (`info-*`, z. B. das Schild „Intern“). Immer mit Text, nie nur Farbe.
- **`gefahr`** nur für endgültige Aktionen (Löschen, Sperren), und nur nach Rückfrage.
- **Hell und dunkel** sind gleichwertig. Die Person wählt die Darstellung, sonst folgt sie dem System. Im dunklen Modus bleibt `fuellung` beim hellen Akzent, damit weiße Schrift lesbar bleibt.
- **Kontrast:** Alle Textfarben erreichen mindestens 4,5:1 auf ihrem Grund, Rahmen von Eingaben mindestens 3:1 (WCAG 2.2 AA).

### Farbwerte

| Token            | CSS        | hell        | dunkel      | Zweck                                                 |
| ---------------- | ---------- | ----------- | ----------- | ----------------------------------------------------- |
| `hintergrund`    | `--bg`     | `#f4f6f5`   | `#111614`   | Seitenhintergrund                                     |
| `flaeche`        | `--sf`     | `#ffffff`   | `#1a201d`   | Karten, Eingabefelder                                 |
| `text`           | `--tx`     | `#18201c`   | `#eaefec`   | Fließtext                                             |
| `text-gedaempft` | `--mu`     | `#525c57`   | `#a6b0ab`   | Hinweise, Metadaten                                   |
| `rahmen`         | `--bd`     | `#d9dfdb`   | `#2f3733`   | Kartenrahmen, Trennlinien                             |
| `rahmen-eingabe` | `--inp-bd` | `#8a938e`   | `#6b746f`   | Rahmen von Eingabefeldern                             |
| `akzent`         | `--ac`     | `#0f6e56`   | `#5dcaa5`   | Links, Schilder, aktive Elemente; je Mandant änderbar |
| `fuellung`       | `--fill`   | `#0f6e56`   | `#0f6e56`   | Hauptknöpfe mit weißer Schrift                        |
| `toenung`        | `--tint`   | `#dbe9e6`   | `#243a31`   | 15 % Akzent auf Fläche, Schilder und Platzhalter      |
| `fokus`          | `--focus`  | `#2f7de1`   | `#2f7de1`   | Fokusrahmen                                           |
| `fehler`         | –          | `undefined` | `undefined` |                                                       |
| `gefahr`         | `--rot`    | `#b42318`   | `#b42318`   | Endgültige Aktionen, z. B. Löschen                    |
| `erfolg`         | –          | `undefined` | `undefined` |                                                       |
| `warnung`        | –          | `undefined` | `undefined` |                                                       |
| `info`           | –          | `undefined` | `undefined` |                                                       |

## Schrift

Inter (variabel), lokal ausgeliefert, keine externen Schriftdienste. Grundgröße 15px bei Zeilenhöhe 1,55. Überschriften fett, Knöpfe und Schilder in 600. Größen siehe Typografie: `titel` 28px, `aufmacher` 19px, `abschnitt` 17,25px, `text` 15px, `hinweis` 14px, `meta` 13px, `schild` 12px.

## Formen und Abstände

- **Karten** mit 1px `rahmen`, `radius-karte` (14px) und `abstand-5` (18px) Innenabstand. Karten haben keinen Schatten; `schatten-dialog` gibt es nur für Dialoge und Menüs.
- **Knöpfe, Eingaben, Meldungen** mit `radius-element` (10px).
- **Schilder** als Pille (`radius-pille`) in `schild`-Schrift.
- **Touch:** Knöpfe, Eingaben und Listenlinks sind mindestens `ziel-min` (44px) hoch.
- **Fokus:** immer sichtbar, 3px `fokus`, 2px Abstand. Nie entfernen.

## Symbole

Linien-Symbole im Stil von Tabler Icons: 24er Raster, runde Enden, Strichstärke 1,8–2,2, Farbe aus der umgebenden Schrift. Symbole begleiten Text, sie ersetzen ihn nicht; reine Symbolknöpfe haben einen zugänglichen Namen. Ein Schloss steht für „nur für das Team“.

## Bilder

Vorschaubilder mit `radius-klein` (8px), beschnitten statt verzerrt. Ohne Bild steht ein Platzhalter in `toenung` mit einem Symbol in `akzent`. Bilder brauchen eine Beschreibung, außer sie sind reine Dekoration.

## Bausteine

Die Bausteine liegen als Svelte-Komponenten unter `src/lib/components/` und nutzen dieselben Tokens. Bedienregeln (Rückfragen, Rückmeldungen, Pfad, Listen) stehen zusätzlich in `CLAUDE.md`.

### Knopf

Knöpfe lösen eine Aktion aus und sagen in Worten, was passiert.

- **Hauptknopf** (`fuellung`, Schrift `auf-fuellung`, 600): höchstens einer je Seite oder Dialog.
- **Zweitknopf** (`flaeche`, Rahmen `rahmen`, 500): Abbrechen, Zurück, weitere Aktionen.
- **Gefahrknopf** (`gefahr`): nur für endgültige Aktionen, immer mit Rückfrage.
- Mindesthöhe `ziel-min`, Rundung `radius-element`, Innenabstand 10px × `abstand-4`.
- Gesperrt mit 60 % Deckkraft; besser ist ein Hinweis, warum es nicht geht.
- Fokus: 3px `fokus`, 2px Abstand.

### Schild

Schilder kennzeichnen einen Zustand oder eine Zielgruppe in einem Wort oder kurzen Ausdruck.

- Standard: Grund `toenung`, Schrift `akzent`, Schriftstil `schild`, Form `radius-pille`.
- „Intern · Abteilung“: Grund `info-hintergrund`, Schrift `info-text`, mit Schloss-Symbol.
- „Dringend“: Grund `fehler-hintergrund`, Schrift `fehler-text`, immer mit Enddatum.
- Schilder sind keine Knöpfe und nicht anklickbar.

### Meldung

Meldungen geben Rückmeldung zu einer Aktion und bleiben auf PC, Tablet und Handy sichtbar.

- **Bestätigung** (`erfolg-hintergrund`, Rahmen `rahmen`, Schrift `text`): kurz, z. B. „Gespeichert.“; `role="status"`.
- **Warnung** (`warnung-*`): etwas ist erlaubt, aber vermutlich nicht gewollt.
- **Fehler** (`fehler-*`): oben im Formular als Liste, was fehlt; `role="alert"`. Das betroffene Feld bekommt zusätzlich `fehler-rahmen`.
- Rundung `radius-element`, Innenabstand 12px × 14px. Nie nur Farbe: immer ein Satz.

### Karte

Karten fassen zusammengehörige Inhalte auf einer Fläche zusammen, z. B. die Bereiche der Startseite.

- Grund `flaeche`, Rahmen 1px `rahmen`, Rundung `radius-karte`, Innenabstand `abstand-5`. Kein Schatten.
- Kopf: Überschrift im Stil `abschnitt`, rechts ein Link in `akzent` („Alle Neuigkeiten“).
- Listenzeilen trennt eine Linie in `rahmen`; Vorschaubild 64 × 46px mit `radius-klein`, `abstand-3` zum Text.
- Absender und Datum im Stil `meta` in `text-gedaempft`.

### Eingabe

Eingabefelder mit sichtbarem Label über dem Feld; Platzhaltertext ersetzt nie das Label.

- Rahmen `rahmen-eingabe` (mindestens 3:1), Grund `flaeche`, Rundung `radius-element`, Höhe mindestens `ziel-min`.
- Hinweis darunter im Stil `hinweis` in `text-gedaempft`.
- Fehler: Rahmen `fehler-rahmen`, Text darunter in `fehler-text`, Feld mit `aria-invalid`.
- Fokus: 3px `fokus`, 2px Abstand.

### Eingabemaske

Eingabemasken sammeln Felder in einer Karte, von oben nach unten in der Reihenfolge, in der man ausfüllt.

- **Aufbau:** Karte (`flaeche`, `radius-karte`, `abstand-5`), Überschrift im Stil `abschnitt`, Felder einspaltig mit 14px Abstand. Zusammengehörige kurze Felder (Beginn/Ende) nebeneinander, am Handy untereinander (Spalten ab 200px).
- **Felder:** Label fett über dem Feld (siehe Eingabe). Pflichtfelder mit `*` in `fehler-text` und `required`; Hinweise darunter im Stil `hinweis`.
- **Gruppen:** `fieldset` mit Rahmen `rahmen`, `radius-karte` und `legend` („Für wen?“). Optionen als Radio oder Kontrollkästchen, 20px groß in `fuellung`, ganze Zeile klickbar und mindestens `ziel-min` hoch. Abhängige Optionen rücken 30px ein.
- **Schalter** für Ein/Aus, das sofort verständlich ist: 48 × 28px, aus in `rahmen-eingabe`, an in `fuellung`, Knopf `auf-fuellung`; `role="switch"`, Label links.
- **Aktionen** unten links: Hauptknopf zuerst, daneben Zweitknöpfe. Vor dem Veröffentlichen fasst ein Prüfdialog zusammen, wer etwas sieht.
- **Fehler** oben als Meldung mit Liste und am Feld (siehe Meldung, Eingabe). Eingaben bleiben erhalten; Entwürfe speichern sich von selbst.

### Filter

Filter schränken eine Liste ein und stehen als Pillen direkt über ihr.

- **Filter-Pille:** Grund `flaeche`, Rahmen `rahmen`, Form `radius-pille`, Höhe `ziel-min`, Schrift 500. Aktiv: Grund `fuellung`, Schrift `auf-fuellung` in 600, dazu `aria-current="true"` (bei Umschaltern `aria-pressed`).
- **Auswahl als Pille** (z. B. „Von: alle“): ein `select` in derselben Form mit Pfeil rechts; mit gewähltem Wert ebenfalls gefüllt. Das Label steht im Wert („Von: …“), sichtbar oder als `sr-only`.
- **Zähler** rechts daneben im Stil `hinweis` in `text-gedaempft`: „20 von 134 Beiträgen“.
- Filter wirken sofort und stehen in der Adresse (teilbar, Zurück funktioniert). Ohne JavaScript gibt es einen Zweitknopf „Anwenden“.
- Abstand `abstand-2` zwischen Pillen; am Handy brechen sie um, nichts scrollt waagerecht.
- Leere Ergebnisse sagen, was gesucht wurde, und bieten einen Weg weiter („In allen Bereichen suchen“).

### Suche

Es gibt zwei Suchen: die Suche im Inhalt einer Liste und die Kopfsuche über alles.

- **Suchfeld im Inhalt** (z. B. „In Neuigkeiten suchen …“): Pille (`radius-pille`) mit Lupe links in `text-gedaempft`, Rahmen `rahmen`, Grund `flaeche`, Höhe `ziel-min`. Sucht beim Tippen und schreibt den Begriff in die Adresse. Das Label ist `sr-only`, der Platzhalter nennt den Bereich.
- **Kopfsuche:** Feld mit Lupe, `radius-element`, Grund `hintergrund`; Fokus liegt am ganzen Feld (3px `fokus`). Am PC in der Seitenleiste, am Tablet in der Kopfzeile, am Handy hinter einer Lupe, die das Feld oben einblendet.
- **Vorschläge** ab zwei Zeichen als Liste (`role="listbox"`) auf `flaeche` mit `radius-karte` und `schatten-dialog`. Jede Zeile: Titel fett, darunter Art und Bereich im Stil `meta`. Die markierte Zeile hat Grund `toenung`; Pfeiltasten wählen, Enter öffnet.
- Letzte Zeile immer „Alle Treffer für „…““ in `akzent`; ohne Treffer zusätzlich „Keine Vorschläge“.
- Gesucht wird in Personen, Themen, Beiträgen und FAQs; Ergebnisse zeigen nur, was die Person sehen darf.
