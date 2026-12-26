# Neu im Intranet

Was sich im Intranet geändert hat, für alle verständlich. Der neueste Eintrag steht oben.

<!--
Pflege: Jeder Pull Request mit sichtbaren Änderungen erhöht die Version in
package.json und bekommt hier einen Eintrag. Überschrift genau so:
„## <Version> · <TT.MM.JJJJ> · <kurzer Titel>“. Darunter Stichpunkte in
einfacher Sprache, ohne Technik. Nach dem Merge legt GitHub Actions dazu ein
Release mit Tag v<Version> an (.github/workflows/release.yml).
-->

## 0.53.2 · 27.12.2026 · Kleine Korrekturen

- Anmeldung mit lokalem Konto: Gibt jemand auf einem gemeinsam genutzten Gerät mehrmals ein falsches Passwort ein, hält dich das an anderen Stellen nicht mehr auf.
- Neue Vereinbarungen und Termine in Hubs schlagen auch kurz nach Mitternacht das richtige Datum vor.
- Fehlt in einem Formular der Verwaltung eine Angabe, kommt jetzt eine verständliche Meldung statt einer Fehlerseite.

## 0.53.1 · 26.12.2026 · Anmeldung: weniger Wartezeit

- Lokale Konten: Dein Browser merkt sich nach der Anmeldung, dass du ihn benutzt. Falsche Passwörter, die jemand anderes an einem fremden Gerät eingibt, halten dich dort nicht mehr auf.
- Mit einem Passkey meldest du dich jetzt immer ohne Wartezeit an.

## 0.53.0 · 26.12.2026 · Hilfe, wenn der zweite Faktor weg ist

- Lokale Konten: Hast du App, Passkey und alle Wiederherstellungscodes verloren, kann die IT deinen zweiten Faktor zurücksetzen. Du bekommst dann eine E-Mail, legst ein neues Passwort fest und richtest den zweiten Faktor neu ein.
- Verwaltung: System-Admins finden „Zweiten Faktor zurücksetzen“ bei der Person unter „Benutzer und Rollen“ und bei Betreiber-Konten unter „Standorte“.

## 0.52.4 · 26.12.2026 · Wiederherstellungscodes besser geschützt

- Lokale Konten: Neue Wiederherstellungscodes unter „Konto → Sicherheit“ erzeugst du jetzt mit deinem Passwort und deinem zweiten Faktor (App, Passkey oder ein noch gültiger Code). Danach bekommst du einen Hinweis per E-Mail.

## 0.52.3 · 26.12.2026 · Anmeldung weiter verbessert

- Die Wartezeit nach mehreren falschen Eingaben gilt jetzt überall gleich: beim Passwort, beim Code aus der App, beim Wiederherstellungscode und bei der Bestätigung in der Verwaltung. Für dich ändert sich beim Anmelden nichts.
- Empfehlung für den Betrieb: Bitte zeitnah aktualisieren (Sicherheitsupdate).

## 0.52.2 · 26.12.2026 · Anmeldung verbessert

- Anmeldung mit E-Mail-Adresse und Passwort: Die Wartezeit nach mehreren falschen Eingaben ist jetzt einheitlich. Für dich ändert sich beim Anmelden nichts.
- Empfehlung für den Betrieb: Bitte zeitnah aktualisieren (Sicherheitsupdate).

## 0.52.1 · 26.12.2026 · Favoriten wieder gut zu sortieren

- Behoben: Unter „Startseite anpassen“ überdeckten sich bei den Favoriten die Knöpfe zum Verschieben und Entfernen. Jetzt stehen sie nebeneinander und lassen sich auch auf dem Handy einzeln antippen.

## 0.52.0 · 24.12.2026 · Infoterminals

- Neu: Infoterminals. Geräte zum Beispiel im Eingangsbereich zeigen ohne Anmeldung Speiseplan, Öffnungszeiten und ausgewählte Inhalte, auch für Gäste.
- Bei Neuigkeiten, Terminen und Plänen gibt es dafür den Haken „Am Infoterminal zeigen“. Er ist immer erst einmal aus. Inhalte nur für euer Team erscheinen dort nie.
- Pläne: Lädst du eine neue Fassung hoch, setzt du den Haken neu.
- Neben jedem Inhalt steht ein QR-Code. Damit öffnest du ihn auf deinem Handy und meldest dich nur dort an.
- Für die Verwaltung: Unter „Infoterminals“ legst du Geräte an, koppelst sie mit einem Code und entfernst sie wieder.

## 0.51.2 · 24.12.2026 · Bilder auf das Nötige reduziert

- Hochgeladene Fotos und Bilder enthalten nur noch, was zum Anzeigen nötig ist. Aussehen, Größe und Drehung bleiben gleich.
- Beschädigte Bilder lehnt das Intranet beim Hochladen mit einem Hinweis ab.
- Eine Programmbibliothek zur Bereinigung von Texten ist aktualisiert (Sicherheitsupdate).

## 0.51.1 · 20.12.2026 · Sicherheitsupdate der Laufzeit

- Das Intranet läuft jetzt auf Node.js 26.15.1. Diese Version schließt eine kritische Sicherheitslücke in Node.js 26 (CVE-2026-143945). Bitte zeitnah aktualisieren und die Anwendung dabei neu starten.

## 0.51.0 · 17.12.2026 · Einrichtung Schritt für Schritt

- Für System-Admins: Unter Verwaltung → System führt „Schritt für Schritt einrichten“ durch alle Punkte, die für den Betrieb nötig sind, und danach durch die ersten Inhalte.
- Bei einem frisch aufgesetzten Intranet weist die Startseite System-Admins auf die Einrichtung hin.
- Für den Betrieb: Ein Skript prüft die `.env` vor dem ersten Start auf typische Fehler (Anleitung in `docs/inbetriebnahme.md`).

## 0.50.0 · 17.12.2026 · Einheitliche Filter und kürzere Wege

- „Schwarzes Brett“ und „Hinter den Kulissen“ haben denselben Knopf „Filter“ für weitere Mandanten wie der Kalender.
- Ruhezeiten: Montag bis Freitag stehen als ein Block. Wer mag, stellt die Werktage einzeln ein.
- Die Suche nennt ohne Treffer weitere Wege: Personen, FAQs, Wissen und Handbuch.
- Die Seite „Redaktion“ sagt, welche Rolle fehlt und wo sie vergeben wird.
- Handy: „Startseite anpassen“ steht am Ende der Startseite. Der zweite Zurück-Link unter der Kopfleiste entfällt, wenn der Pfeil dasselbe tut.
- Behoben: Auf dem Handy standen leere „Aktuelle Pläne“ und leere „Favoriten“ weiter ganz oben.
- Screenreader lesen bei Überschriften mit „?“ nur noch den Titel vor.

## 0.49.0 · 16.12.2026 · Aufgeräumter Kalender und weniger Schilder

- Im Kalender stecken „Quelle“ und die weiteren Mandanten jetzt hinter einem Knopf „Filter“. Ein „Übernehmen“ gilt für beides. Der Knopf zeigt, wenn ein Filter aktiv ist.
- „Kalender abonnieren“ heißt kurz „Abonnieren“.
- In den Neuigkeiten steht das Schild zur Zielgruppe nur noch an Beiträgen, die nicht für alle Mandanten sind. Auf der Beitragsseite siehst du die Zielgruppe weiterhin.

## 0.48.0 · 16.12.2026 · Mehr Platz auf dem Handy

- Auf dem Handy beginnt der Inhalt weiter oben: Tippe oben auf den Titel der Seite, um innerhalb eines Bereichs zu wechseln. Der eigene Knopf „Wechseln“ entfällt.
- „Rückmeldung geben“ findest du auf dem Handy jetzt unter Konto.
- Startseite: Leere Favoriten und leere Pläne stehen am Ende, die Neuigkeiten kommen zuerst.
- Konto ist kürzer: Die Benachrichtigungen haben eine eigene Seite, und „Speichern“ bleibt dort immer sichtbar.
- Abteilungsseiten zeigen Beiträge ohne Bild auf dem Handy kompakter.

## 0.47.2 · 15.12.2026 · Sicherheit

- Ergebnisse der regelmäßigen Sicherheitsprüfung eingearbeitet. Für dich ändert sich nichts.

## 0.47.1 · 14.12.2026 · Wartung der Mediathek

- Der Dienst für die Umwandlung der Videos läuft auf einer neueren Systemgrundlage. Für dich ändert sich nichts.

## 0.47.0 · 14.12.2026 · Meine Daten herunterladen

- Neu unter Konto: „Meine Daten herunterladen“. Du bekommst eine Kopie von allem, was das Intranet über dich speichert, als ZIP-Datei.
- System-Admins können denselben Export für eine Person erstellen, wenn jemand nach seinen Daten fragt. Die Person bekommt dann einen Hinweis.

## 0.46.1 · 14.12.2026 · Rückmeldungen ohne Text auf dem Sperrbildschirm

- Push-Nachrichten zu neuen Rückmeldungen (nur Verwaltung) zeigen auf dem Handy keinen Text mehr, sondern nur „Neue Rückmeldung im Intranet“.

## 0.46.0 · 14.12.2026 · Push ohne Geheimnisse auf dem Sperrbildschirm

- Push-Nachrichten zu Nachrichten, internen Beiträgen deines Teams und Hinweisen zu deinem Konto zeigen auf dem Handy keinen Titel mehr, sondern nur zum Beispiel „Neue Nachricht im Intranet“. Den Inhalt siehst du nach dem Entsperren.
- Neu unter Konto → Benachrichtigungen: „Titel in Push-Nachrichten zeigen“. Schaltest du das aus, zeigt jede Push-Nachricht nur das Thema.

## 0.45.0 · 14.12.2026 · Überwachung und Alarm

- Unter Verwaltung → System zeigt die neue Karte „Überwachung und Alarm“ auf einen Blick, ob Datenbank, Sicherung, Speicher und Hintergrundaufgaben in Ordnung sind.
- Ändert sich dort etwas, bekommen System-Admins eine Benachrichtigung und eine Entwarnung, sobald es behoben ist. Auf Wunsch geht zusätzlich eine Mail an eine Funktionsadresse.
- Für die IT: Ein Monitor wie Zabbix kann den Zustand abfragen. Eine Vorlage liegt bei.

## 0.44.0 · 14.12.2026 · Neue Datenbank-Version

- Die Datenbank läuft jetzt mit PostgreSQL 18. Für dich ändert sich im Intranet nichts.
- Für den Betrieb: Der Umstieg geht über eine Sicherung in ein neues Volume, die alte Datenbank bleibt für ein Zurück erhalten. Anleitung in der Inbetriebnahme, Kapitel „Updates“.
- Eine Wiederherstellung klappt jetzt auch auf einem neuen Server, auf dem die Datenbank noch leer ist.

## 0.43.2 · 13.12.2026 · Rückfragen einheitlich

- In Rückfragen steht der Knopf für die Aktion jetzt vorne und „Abbrechen“ dahinter, wie in Formularen. Bei endgültigen Aktionen liegt die Auswahl weiterhin zuerst auf „Abbrechen“.

## 0.43.1 · 13.12.2026 · Beispieltexte

- Beispiele in Eingabefeldern (z. B. Ort eines Termins, Bildbeschreibung, Titel einer Einheit) sind allgemeiner formuliert.

## 0.43.0 · 12.12.2026 · Ansicht als … für System-Admins

- Neu: Als System-Admin siehst du das Intranet mit den Rechten einer Person, um zu prüfen, wie Rechte greifen. Du findest es in der Verwaltung bei der Person unter „Rechte prüfen“.
- Oben steht ein Band „Du siehst das Intranet als …“. Ändern kannst du nichts, nach 30 Minuten endet die Ansicht von selbst.
- Nachrichten, Benachrichtigungen, Konto und Entwürfe der Person bleiben gesperrt. Interne Inhalte einer Abteilung zeigen nur den Titel.
- Die Person bekommt eine Benachrichtigung, Start und Ende stehen im Protokoll.

## 0.42.1 · 25.11.2026 · Startseite aufgeräumt

- Die Neuigkeiten unter dem ersten Beitrag auf der Startseite haben wieder Luft zwischen Vorschaubild und Text.
- Interne Beiträge tragen auch auf der Startseite das Schild „Intern“.

## 0.42.0 · 25.11.2026 · Nur für unser Team

- Neu: Abteilungen können Beiträge, Termine und Dokumente nur für das eigene Team veröffentlichen, für alle Mitglieder oder nur für die Stammabteilung. Leitung, Stellvertretung und Abteilungsverwaltung sehen sie immer.
- Neuer Reiter „Intern“ auf der Abteilungsseite, nur für das Team sichtbar.
- Interne Beiträge stehen in deinen Neuigkeiten mit dem Schild „Intern“, interne Termine in deinem Kalender.
- Die Redaktion und die Verwaltung sehen interne Inhalte nicht.
- Vor dem Veröffentlichen zeigt ein kurzer Prüfdialog, wer den Beitrag sieht und wer benachrichtigt wird. Klingt der Titel intern, geht der Beitrag aber an alle, gibt es einen Hinweis.
- Neue Benachrichtigung „Intern aus deiner Abteilung“, einstellbar unter Konto.

## 0.41.1 · 24.11.2026 · Einführungen auf Stand

- Neu: eine kurze Einführung für die Mediathek (Suchen und filtern, Weiterschauen, selbst hochladen).
- Die Einführungen für Abteilungsverwaltung, Hub-Team und Redaktion erklären jetzt auch die neuen Möglichkeiten, etwa Aufbau, Schnellzugriff und Dokumente oder das Eingreifen der Redaktion.
- Der Erklärkasten weicht neben das hervorgehobene Ziel aus und verdeckt es nicht mehr. Bei großen Bereichen steht er unten am Rand.
- Auch bei schnellem Weiterklicken bleibt das Ziel im Bild.
- In der Moderations-Einführung zeigt „Gemeinsames Postfach“ wieder auf die Nachrichten.
- Die Arbeitsliste der Redaktion zeigt am Handy die Zähler in zwei Spalten.

## 0.41.0 · 24.11.2026 · Mehr Möglichkeiten für die Redaktion

- Die Redaktion wählt bei jedem Beitrag, an welche Mandanten er geht, auch aus einer normalen Abteilung. Mit der Rolle für alle Mandanten geht auch „Alle Mandanten“.
- Für Abteilungen und Hubs ohne eigene Pflege schreibt die Redaktion jetzt auch Beiträge, FAQs und Termine.
- In der Arbeitsliste und im Beitrag selbst kann die Redaktion das Anheften lösen, „Dringend“ beenden oder einen Beitrag sofort ablaufen lassen.
- Veröffentlichte Videos kann die Redaktion zurückziehen. Sie werden dabei nicht gelöscht.
- Lange nicht geänderte FAQs bestätigt die Redaktion mit „Noch aktuell“.
- Die Redaktion für alle Mandanten pflegt die Themen für Videos und FAQs und entscheidet über Vorschläge.

## 0.40.0 · 24.11.2026 · Recht „Dokumente“ für Abteilungen

- Wie bei den Hubs kann die Abteilungsverwaltung einzelnen Personen das Recht „Dokumente“ geben.
- Wer es hat, findet auf der Abteilungsseite „Dokumente pflegen“ und kann Dateien ablegen, benennen, in Ordner sortieren und entfernen, ohne den Rest der Seite zu ändern.

## 0.39.0 · 24.11.2026 · Abteilungen wie Hubs

- Die Abteilungsseite sieht jetzt aus wie ein Hub: farbiger Kopf mit Kurzinfo und Leitung, darunter Reiter für Überblick, Neues, Termine, Dokumente, Videos, Fragen und „Über uns & Team“.
- Abteilungen, Geschäftsführung und Stabsstellen können einen Schnellzugriff und Dokumente pflegen und den Aufbau ihrer Seite selbst einstellen.
- Die Übersicht zeigt oben deine Abteilung, darunter alle als Karten. Du kannst nach Mandant filtern und nach Art oder A–Z sortieren.

## 0.38.1 · 24.11.2026 · Stammabteilung verständlicher

- Beim Team einer Abteilung heißt der Haken „Eigene Abteilung der Person“ jetzt „Stammabteilung“, mit kurzer Erklärung, wofür er da ist.
- Bei Hubs gibt es den Haken nicht mehr, weil ein Hub nie Stammabteilung ist.

## 0.38.0 · 24.11.2026 · Personensuche beim Hinzufügen ins Team

- Personen holst du jetzt über eine Live-Suche nach Name oder E-Mail-Adresse ins Team, in der Verwaltung genauso wie in Abteilungen, Geschäftsführung, Stabsstellen und Hubs.
- Die Suche findet auch Kolleginnen und Kollegen aus Entra, die sich noch nie im Intranet angemeldet haben. Wählst du sie, wird ihr Konto gleich angelegt.

## 0.37.1 · 23.11.2026 · Startseite: Absender wie in den Neuigkeiten

- Unter „Neuigkeiten“ auf der Startseite steht der Absender jetzt wie in der Übersicht: mit Kürzel, Name der Abteilung bzw. des Hubs und Art.

## 0.37.0 · 23.11.2026 · Umfragen je Abteilung und Hub freischalten

- Die Verwaltung schaltet Umfragen jetzt zusätzlich für jede Abteilung und jeden Hub einzeln frei.
- Erst dann gibt es dort das Recht „Umfragen“ und den Knopf „Umfrage hinzufügen“. Laufende Umfragen bleiben, auch wenn die Freischaltung später weggenommen wird.

## 0.36.0 · 23.11.2026 · Umfragen

- An Beiträgen in Neuigkeiten und Hubs kann eine Umfrage hängen: Auswahl (auch mehrere Antworten), Terminfindung, Bewertung mit Sternen oder Freitext, bis zu 15 Fragen mit Pflichtfragen.
- Anonym oder mit Namen, je Umfrage wählbar. Unter „Wer sieht was?“ steht klar, wer deine Antworten, das Ergebnis und die Freitexte sieht.
- Offene Umfragen stehen auf der Startseite.
- Anlegen darf, wer das neue Recht „Umfragen“ hat. Die Verwaltung schaltet Umfragen unter „Regeln für Inhalte“ ein.

## 0.35.3 · 23.11.2026 · Begrüßung passend zur Uhrzeit

- Die Startseite begrüßt dich morgens wieder mit „Guten Morgen“ statt „Guten Abend“.

## 0.35.2 · 23.11.2026 · Teams: Hinweis statt Intranet unter „Aktivität“

- Klickst du in Teams unter „Aktivität“ auf eine Meldung aus dem Intranet, siehst du dort nur noch den Hinweis auf die neue Benachrichtigung.
- Mit „In der Intranet-App öffnen“ wechselst du in die Intranet-App und landest direkt beim Beitrag.

## 0.35.1 · 23.11.2026 · Begrüßung mit Vornamen

- Die Startseite und die E-Mails sprechen dich mit deinem Vornamen an, auch wenn dein Name als „Nachname, Vorname“ hinterlegt ist. Bei Anmeldung über Microsoft wird der Vorname direkt übernommen.

## 0.35.0 · 22.11.2026 · Hubs-Übersicht neu

- Oben stehen jetzt **deine Hubs** mit dem letzten Beitrag und der Zahl neuer Beiträge seit deinem letzten Besuch.
- Darunter entdeckst du alle Hubs: sortiert nach **Aktiv**, **Beliebt** oder **A–Z**, gefiltert nach Mandant, mit Abos und Beiträgen im Monat auf jeder Karte.
- Abonnieren geht mit einem Knopf direkt auf der Karte; ruhende Hubs stehen eingeklappt am Ende.

## 0.34.0 · 22.11.2026 · Lange Listen überall

- Mediathek, Schwarzes Brett, Hinter den Kulissen, Benachrichtigungen und Nachrichten zeigen, wie viele Einträge es gibt, und laden mit „weitere anzeigen“ bzw. „ältere laden“ nach. Bisher fehlten ältere Einträge ohne Hinweis.
- Mediathek: Entwürfe anderer Einheiten zählen nicht mehr mit, und die Auswahl „Von“ enthält alle Abteilungen und Hubs mit Videos.
- Verwaltung: Benutzer und Rückmeldungen laden ebenfalls nach, statt nach 200 Einträgen aufzuhören.

## 0.33.0 · 22.11.2026 · Lange Listen

- Neuigkeiten und „Aus den Hubs“ zeigen über der Liste, wie viele Beiträge es gibt, und gliedern sie nach Monaten. Mit „ältere laden“ kommst du an alle Beiträge, nicht mehr nur an die neuesten 50.
- Neben der Suche schaltest du zwischen der ausführlichen und einer kompakten Ansicht um. Kompakt passen etwa doppelt so viele Beiträge auf den Bildschirm. Die Wahl gilt für dein Konto.
- Pläne (KBB): Aktuelle und kommende Pläne stehen oben, abgelaufene im Archiv nach Jahr und Monat. Die Suche durchsucht alle Pläne.
- Im Reiter „Neues“ eines Hubs lädst du ältere Beiträge nach.
- Ein großes Hub-Team lässt sich durchsuchen.

## 0.32.0 · 22.11.2026 · Startseite neu aufgebaut

- Favoriten sind jetzt Symbol-Kacheln, auf dem Handy vier je Reihe. Die Beschreibung siehst du, wenn du mit der Maus darauf zeigst.
- Die aktuellen Pläne haben eine eigene Leiste unter den Favoriten, auf dem Handy stehen sie ganz oben.
- Am PC stehen die Neuigkeiten links mit dem wichtigsten Beitrag groß und drei weiteren mit Vorschau. Termine, Hubs und Speiseplan stehen rechts, leere Karten werden ausgeblendet.
- Neue Beiträge seit deinem letzten Besuch der Neuigkeiten erkennst du am grünen Punkt.
- Auf dem Handy schaltest du in „Für dich“ zwischen Neues, Termine, Hubs und Kantine um.

## 0.31.0 · 22.11.2026 · Vorschau in den Neuigkeiten

- In den Neuigkeiten und unter „Aus den Hubs“ zeigt jeder Beitrag eine Vorschau: bis zu drei Bilder, sonst die ersten Zeilen einer Tabelle. Auf dem Handy steht die Vorschau über dem Text.
- Unter dem Auszug siehst du, was der Beitrag enthält („4 Bilder“, „Tabelle“, Anhänge), und wie lange das Lesen etwa dauert.
- Der Auszug lässt Tabellen weg, damit er lesbar bleibt.

## 0.30.0 · 22.11.2026 · Videos auf Handy und Tablet

- Auf Handy und Tablet bleibt das Video beim Scrollen oben stehen.
- Darunter siehst du das laufende Kapitel und springst mit den Pfeilen zum vorigen oder nächsten.
- Kapitel, Info, Textfassung und Anhänge stehen in Reitern direkt unter dem Titel, statt weit unten unter der Beschreibung.
- Die Knöpfe unter dem Video passen auf dem Handy in eine Zeile.

## 0.29.0 · 22.11.2026 · Vorschlag gleich beim Hochladen

- Beim Hochladen eines Videos ist „Zusammenfassung und Kapitel gleich vorschlagen“ voreingestellt. Der Vorschlag liegt dann bereit, sobald das Video umgewandelt ist.
- Ein solcher Vorschlag beruht auf den noch ungeprüften Untertiteln und ist so gekennzeichnet. Nach dem Korrigieren holst du dir mit „Neu vorschlagen“ einen frischen.

## 0.28.0 · 22.11.2026 · Vorschläge für Zusammenfassung und Kapitel

- Beim Bearbeiten eines Videos kannst du dir aus den geprüften Untertiteln eine kurze Zusammenfassung und Kapitel vorschlagen lassen.
- Das Sprachmodell läuft auf dem eigenen Server, der Text verlässt das Intranet nicht. Wenn der Vorschlag fertig ist, bekommst du eine Nachricht.
- Übernommen wird nur, was du bestätigst: „Als Beschreibung übernehmen“ und „Kapitel übernehmen“. Vorhandenes wird erst nach Nachfrage ersetzt.

## 0.27.0 · 22.11.2026 · Hub-Seite mit Reitern

- Jeder Hub hat jetzt Reiter: Überblick, Neues, Termine, Dokumente, Videos, Fragen sowie Über uns & Team. Jeder Reiter hat eine eigene Adresse, die du teilen kannst.
- Der Überblick zeigt Schnellzugriff, die nächsten Termine, häufige Fragen und die neuesten Beiträge. Daneben findest du, wen du ansprechen kannst.
- Leere Bereiche werden ausgeblendet. Kommst du über einen Link auf eine leere Seite, siehst du einen Hinweis.
- Fürs Hub-Team: Leere Reiter sind mit „leer“ markiert und lassen sich direkt füllen. Unter „Aufbau der Seite“ legst du die Reihenfolge der Reiter und die Blöcke im Überblick fest.

## 0.26.1 · 22.11.2026 · Schnellzugriff im Hub

- Lange Titel und Beschreibungen im Schnellzugriff bleiben jetzt in ihren Kästen. Längere Beschreibungen werden nach drei Zeilen gekürzt, der ganze Text erscheint beim Darüberfahren.

## 0.26.0 · 22.11.2026 · Konten ausblenden

- In der Verwaltung lassen sich Konten für andere ausblenden, etwa Test- oder Funktionskonten. Sie erscheinen dann nicht mehr in der Personenliste, in der Suche, in Teams und bei Zuständigkeiten.
- Anmelden und Rechte bleiben unverändert. In der Benutzerliste sind solche Konten als „ausgeblendet“ markiert.

## 0.25.0 · 22.11.2026 · Ruhezeiten je Tag und Abwesenheit

- Ruhezeiten stellst du jetzt für jeden Wochentag einzeln ein: Zeitraum, ganztägig oder keine Ruhe. Ein Satz darunter sagt, was gerade gilt.
- Neu: Abwesenheit, etwa für den Urlaub. In dieser Zeit kommen keine Push- und Teams-Nachrichten und keine E-Mails, danach alles gesammelt. Ob dringende Meldungen trotzdem kommen, entscheidest du selbst.
- Die Abwesenheit sieht niemand außer dir.

## 0.24.0 · 22.11.2026 · Mediathek übersichtlicher

- Im Player gibt es einen Knopf, um die Untertitel ein- und auszuschalten. Der Browser merkt sich die Wahl.
- Videos ohne Sprache, etwa mit nur Musik, lassen sich ohne Untertitel veröffentlichen, wenn du den Grund angibst.
- Die Seite zum Bearbeiten ist neu geordnet: links das Video und ein Überblick, wer es sieht und was noch fehlt, rechts die Schritte von den Angaben bis zum Veröffentlichen.
- In der Mediathek stehen noch nicht veröffentlichte Videos getrennt unter „In Arbeit und Entwürfe“, mit dem Hinweis, wer sie sehen kann.

## 0.23.1 · 22.11.2026 · Rückmeldungen immer im Blick

- Meldungen wie „Gespeichert.“ oder Fehler erscheinen zusätzlich unten im Fenster, wenn sie auf einer langen Seite gerade nicht zu sehen sind, auf PC, Tablet und Handy.
- Ein Klick auf die Meldung springt an die Stelle, zu der sie gehört.

## 0.23.0 · 22.11.2026 · Untertitel automatisch

- Videos bekommen beim Hochladen automatisch deutsche Untertitel. Die Spracherkennung läuft auf dem eigenen Server, nichts geht an einen Cloud-Dienst.
- Automatische Untertitel lassen sich Zeile für Zeile korrigieren. Veröffentlicht wird erst, wenn jemand sie als geprüft markiert hat.
- Zu jedem Video kann es eine Textfassung zum Nachlesen und Anhänge geben, etwa Unterlagen zur Schulung.
- Bricht das Hochladen ab, geht es mit derselben Datei an der gleichen Stelle weiter.
- Ein Video lässt sich durch eine neue Fassung ersetzen. Bis sie fertig ist, bleibt das bisherige online.

## 0.22.0 · 22.11.2026 · Weiter, wo du warst

- Videos starten dort, wo du aufgehört hast, auch auf einem anderen Gerät. Mit „Von vorn beginnen“ geht es wieder am Anfang los.
- Angefangene Videos stehen oben in der Mediathek unter „Weiter ansehen“.
- Gespeichert wird nur die Stelle im Video. Niemand sonst sieht sie, und am Ende des Videos oder nach 90 Tagen wird sie gelöscht.
- Unter Konto → Mediathek kannst du das ausschalten oder deinen Fortschritt löschen.

## 0.21.0 · 22.11.2026 · Mediathek

- Neu unter Wissen: die Mediathek mit Videos aus den Abteilungen und Hubs, etwa Schulungen und Anleitungen. Durchsuchbar nach Titel, Beschreibung und dem, was in den Untertiteln gesagt wird.
- Wer in einer Einheit das neue Recht „Mediathek“ hat, lädt Videos hoch, ergänzt Untertitel und Kapitel und veröffentlicht sie.
- Videos haben Kapitel zum Springen, Untertitel, ±10 Sekunden und eine einstellbare Geschwindigkeit. Die Qualität passt sich der Verbindung an.
- Auf den Seiten der Abteilungen und Hubs gibt es einen Abschnitt „Videos“.
- FAQs bekommen Themen aus derselben Liste wie die Videos und lassen sich danach filtern. Fehlt ein Thema, kannst du es vorschlagen.
- Niemand sieht, wer welches Video angeschaut hat.

## 0.20.0 · 22.11.2026 · Speicherorte für Dateien

- System-Admins legen unter Verwaltung → Speicher fest, wo die Dateien des Intranets liegen: auf dem Server oder in einem S3-Speicher.
- Für jede Art von Dateien, etwa Anhänge, Pläne oder Profilfotos, lässt sich der Speicherort einzeln wählen.
- Vorhandene Dateien ziehen auf Wunsch im Hintergrund um. Jede Datei wird geprüft, bevor sie am alten Ort gelöscht wird.
- Alle Dateien bleiben verschlüsselt, egal wo sie liegen.

## 0.19.2 · 22.11.2026 · Allgemeine Beispiele

- Die Beispiele in Eingabefeldern, etwa bei Domains und Gruppennamen, sind jetzt allgemein gehalten.

## 0.19.1 · 21.11.2026 · Besser zugänglich

- Bildschirmleser lesen beim Logo und beim Kontomenü jetzt denselben Namen vor, den du siehst.
- Die Hinweise im Kopf eines Hubs haben mehr Kontrast und sind besser lesbar.
- Die Liste „Wer darf schreiben?“ beim Bearbeiten eines Hubs ist für Bildschirmleser richtig aufgebaut.

## 0.19.0 · 21.11.2026 · Hub bearbeiten auf einer Seite

- „Bearbeiten“ eines Hubs ist jetzt eine Seite mit einem „Speichern“ am Ende, so wie im Entwurf.
- Personen wählst du über „Person suchen“ aus: Namen tippen, Vorschlag anklicken. Das gilt für Schreibrechte, Ansprechpersonen und das Hub-Team.
- Schreibrechte schaltest du je Person als Knöpfe ein und aus: Neuigkeiten, FAQs, Termine, Dokumente.
- Beim Schnellzugriff wählst du mit „Ziel wählen“ eine Seite im Intranet, ein Dokument des Hubs oder eine Adresse.
- Termine des Hubs trägst du direkt auf der Seite ein; sie stehen auch im Kalender.
- Im Hub-Team legst du je Person eine Aufgabe fest und schaltest die Koordination um.

## 0.18.0 · 21.11.2026 · Hubs ausgebaut

- Neuer Kopf der Hub-Seite mit Kurzinfo, Glocke, Stern für die Favoriten, Link kopieren und dem Hub-Team auf einen Blick; auf Wunsch mit Titelbild und Symbol.
- Neue Abschnitte: Schnellzugriff als Kacheln, Neues zum Thema mit Vorschaubild, Termine mit „In Kalender“, Dokumente und Anleitungen in Ordnern, Hub-Team mit Aufgaben und Koordination, Ansprechpersonen und häufige Fragen.
- Der Hinweis oben kann ein Enddatum bekommen und verschwindet danach von selbst.
- Das Hub-Team pflegt seinen Hub selbst: weitere Personen ins Team holen, Schreibrechte vergeben (auch für Dokumente), Seitenaufbau einstellen. Auch die Verwaltung kann einen Hub pflegen.
- Bei Hubs für alle Mandanten können Personen aller Mandanten mitmachen.
- Die Hub-Liste hat eine Suche und einen Filter nach Mandant.

## 0.17.1 · 21.11.2026 · Entwurf-Knopf neben Speichern

- „Als Entwurf speichern“ steht jetzt direkt neben „Speichern“ bzw. „Veröffentlichen“; darunter steht, wann der Entwurf zuletzt gespeichert wurde.

## 0.17.0 · 21.11.2026 · Entwürfe und Schutz vor Datenverlust

- Neue Neuigkeiten, Hub-Beiträge, Beiträge „Hinter den Kulissen“ und FAQs werden beim Schreiben automatisch als Entwurf gespeichert. Mit „Als Entwurf speichern“ geht es auch sofort.
- Entwürfe siehst nur du. Du findest sie unter „Meine Entwürfe“ im Kontomenü und oben auf der Seite zum Erstellen, auf jedem Gerät und in Teams.
- Verlässt du eine Seite mit ungespeicherten Eingaben, fragt das Intranet vorher nach, ob du wirklich gehen willst.

## 0.16.0 · 21.11.2026 · Bilder ziehen und klarere Symbole

- Bilder im Text ziehst du jetzt am Anfasser an der Ecke größer oder kleiner. Alternativ geht es in der Leiste mit „−“ und „+“ in 5-%-Schritten.
- Bilder lassen sich mit der Maus an eine andere Stelle im Text ziehen.
- Die Werkzeugleiste des Editors hat einheitliche, gut erkennbare Symbole.
- Nach dem Einfügen eines Bildes schreibst du direkt dahinter weiter.
- Hinweise wie „Neu in Version …“ oder „Neu laden“ haben jetzt Abstand zum Inhalt darunter.

## 0.15.0 · 21.11.2026 · Tabellen, Infokästen und Unterstreichen

- Im Editor kannst du jetzt Text unterstreichen.
- Neu sind einfache Tabellen mit Kopfzeile. Zeilen und Spalten fügst du über eine eigene Leiste hinzu oder löschst sie. Am Handy lassen sich breite Tabellen seitlich verschieben.
- Mit dem Infokasten hebst du Wichtiges hervor, wahlweise als Info, Hinweis oder Warnung.
- Das gibt es bei Neuigkeiten, Hub-Beiträgen, „Hinter den Kulissen“ und FAQs.

## 0.14.0 · 21.11.2026 · Bilder im Text

- Bilder lassen sich jetzt direkt in den Text setzen: über 🖼 im Editor, per Hineinziehen oder Einfügen. Das geht bei Neuigkeiten, Hub-Beiträgen, „Hinter den Kulissen“ und FAQs.
- Du wählst die Größe (klein, mittel, volle Breite) und ob das Bild links oder rechts steht; der Text fließt daneben weiter. Am Handy sind Bilder immer so breit wie der Text.
- Jedes Bild braucht eine kurze Bildbeschreibung, damit auch Bildschirmleser wissen, was zu sehen ist.
- JPEG, PNG und WebP sind erlaubt, große Bilder werden automatisch verkleinert. Animierte WebP stehen zuerst still und starten mit „Abspielen“.

## 0.13.2 · 21.11.2026 · Feinschliff bei Abständen

- Aufklapplisten wie „Mehr“ oder „Aus: dein Mandant“ bleiben jetzt im Bild und laufen nicht mehr über den rechten Rand.
- Am Handy steht oben nur noch das Logo statt eines abgeschnittenen Titels.
- Das Protokoll ist am Handy gut lesbar: jeder Eintrag als Block statt einer zu schmalen Tabelle.
- Fehlende Leerzeichen vor „·“ ergänzt, zum Beispiel „lokal · 3 Rollen“.

## 0.13.1 · 21.11.2026 · Rückfragen als eigenes Fenster

- Bevor etwas gelöscht, gesperrt oder entzogen wird, fragt das Intranet jetzt in einem eigenen Fenster nach. Am Handy kommt es von unten, mit großen Knöpfen.
- Auch beim Abmelden anderer Geräte, beim Entfernen aus einem Team, beim Sperren des Kalender-Links und beim Zurücksetzen der Startseite fragt das Intranet jetzt vorher nach.

## 0.13.0 · 21.11.2026 · Fehler melden mit Bildschirmfoto

- „Rückmeldung geben“ (Daumen oben rechts) öffnet jetzt ein Fenster direkt über der Seite, auf der du bist.
- Bei einem Fehler kannst du ein Bildschirmfoto mitschicken: am PC direkt aufnehmen, ein Bild auswählen oder mit Strg + V einfügen. Du siehst es vor dem Senden und kannst es wieder entfernen.
- Damit die IT den Fehler nachstellen kann, gehen ein paar technische Angaben mit, zum Beispiel Version und Browser. Was genau, siehst du vor dem Senden.
- Fehlermeldungen liest jetzt die IT, Ideen weiter die Verwaltung deines Mandanten. Das Bildschirmfoto wird 30 Tage nach Abschluss gelöscht.

## 0.12.1 · 21.11.2026 · Menü und Rückmeldung

- Im Menü kannst du jetzt jeden Bereich auf- und zuklappen, auch den, in dem du gerade bist. Mehrere Bereiche können gleichzeitig offen sein.
- „Rückmeldung geben“ oben rechts hat ein neues Symbol: Daumen hoch und Daumen runter.

## 0.12.0 · 21.11.2026 · Aufklappbares Menü

- Am PC und Tablet lassen sich die Bereiche im Menü links auf- und zuklappen, sodass du alle Unterseiten auf einen Blick siehst.
- Das ganze Menü lässt sich auf schmale Symbole zusammenklappen. Ein Klick auf ein Symbol zeigt die Unterseiten daneben. Auf dem Tablet ist es anfangs zusammengeklappt.
- Das Intranet merkt sich deine Einstellung auf jedem Gerät.
- Datenschutz und Impressum öffnen sich in einem neuen Fenster.

## 0.11.2 · 21.11.2026 · Symbol in der Teams-Leiste

- Das kleine Symbol der Intranet-App links in der Teams-Leiste wird jetzt vollständig angezeigt, auch mit feinen Linien.

## 0.11.1 · 21.11.2026 · Aufgeräumtes Menü

- Im Menü oben rechts gibt es nur noch **Mein Konto**. Dort stehen auch Profilfoto und Kontaktdaten.
- „Neu im Intranet“, Datenschutz und Impressum sind jetzt kleine Symbole unten im Hauptmenü. Auf dem Handy findest du sie ganz unten unter „Konto“.

## 0.11.0 · 21.11.2026 · Hinweis auf neue Versionen

- Gibt es eine neue Version des Intranets, während du es offen hast, erscheint oben der Hinweis „Neu laden“. Das gilt im Browser und in der Teams-App. Beim nächsten Klick auf einen Link bekommst du die neue Version ohnehin.
- Nach einem Update zeigt das Intranet einmal kurz, was neu ist. Unter Konto → Weitere Einstellungen kannst du das abschalten.

## 0.10.1 · 21.11.2026 · Teams-App ohne Test-Reiter

- Die Teams-App hat keinen Reiter „Test“ mehr.

## 0.10.0 · 21.11.2026 · Bildbeschreibungen

- Wer Bilder hochlädt, kann jetzt kurz beschreiben, was darauf zu sehen ist. Bildschirmleser lesen die Beschreibung vor. Das geht in Beiträgen, „Hinter den Kulissen“ und am Schwarzen Brett.

## 0.9.0 · 21.11.2026 · Barrierefreiheit

- Fehlerseiten erklären auf Deutsch, was los ist, und führen zurück zur Startseite.
- In der dunklen Darstellung sind rote Hinweise und Knöpfe jetzt gut lesbar.
- Auf kleinen Bildschirmen und bei starker Vergrößerung steht nichts mehr seitlich über.
- Links und Knöpfe sind leichter zu treffen, PDF-Vorschau und lange Tabellen lassen sich per Tastatur scrollen.
- Neue Tipps im Handbuch, wie Beiträge für alle lesbar werden.

## 0.8.1 · 21.11.2026 · Aufgeräumt

- Der Hinweis zum E-Mail-Versand bei den Betreiber-Konten zeigt jetzt, wo er sich einrichten lässt.
- Kleinere Aufräumarbeiten im Hintergrund.

## 0.8.0 · 21.11.2026 · Einrichtung ohne Microsoft

- Ein neu aufgesetztes Intranet wird über einen einmaligen Link eingerichtet: Hauptmandant anlegen und den ersten Admin mit eigenem Passwort und zweitem Faktor.
- Für Notfälle kann die IT auf dem Server einen weiteren Admin-Zugang erzeugen.
- Wer System-Admin ist, legt jetzt nur noch das Intranet selbst fest, nicht mehr eine Gruppe in Microsoft.

## 0.7.0 · 21.11.2026 · Startklar-Prüfung

- Unter Verwaltung → System zeigt „Startklar“ auf einen Blick, ob alles für den Betrieb eingerichtet ist: Adresse, Microsoft-Anmeldung, Notfallzugang, E-Mail, Sicherung, Datenschutz und Impressum, Teams und Datenbank.

## 0.6.0 · 21.11.2026 · Erneute Anmeldung in der Verwaltung

- Wer Rollen vergibt, Konten sperrt oder Einstellungen zur Anmeldung und zum E-Mail-Versand ändert, bestätigt vorher noch einmal die eigene Anmeldung. Danach geht es 10 Minuten ohne erneute Nachfrage.
- Die Teams-App ist gegen Missbrauch von Links besser geschützt.

## 0.5.0 · 21.11.2026 · Eigenes Aussehen für die Teams-App

- Die Teams-App zeigt jetzt Symbol und Farbe des Hauses.
- Die IT kann Name, Beschreibung, Herausgeber, Farbe und Symbol der Teams-App selbst festlegen.

## 0.4.0 · 21.11.2026 · Neu im Intranet

- Unten auf jeder Seite steht jetzt die Version. Ein Klick auf „Neu im Intranet“ zeigt, was sich geändert hat.

## 0.3.0 · 21.11.2026 · Das Intranet in Teams

- Das Intranet gibt es jetzt als App in Teams. Du bist dort automatisch mit deinem Microsoft-Konto angemeldet.
- Benachrichtigungen können in Teams unter „Aktivität“ ankommen, für jedes Thema einstellbar unter Konto → Benachrichtigungen. Voreingestellt ist Teams wie Push.
- Ein Klick auf eine Teams-Meldung öffnet den Beitrag direkt in der App.
- Am PC hat das Intranet in Teams keine eigene Kopfzeile. Glocke, Nachrichten und Kontomenü stehen oben links.

## 0.2.0 · 21.11.2026 · Neue Gestaltung

- Neue Gestaltung für alle Seiten: Seitenleiste mit Suche, Pfad oben, Karten und Filter als Pillen.
- Jedes Haus hat eigene Farben, Logos für hell und dunkel und ein eigenes App-Symbol.
- Anmelden geht jetzt auch nur mit Passkey, also mit Fingerabdruck, Gesichtserkennung oder PIN des Geräts.
- Beiträge aus „Hinter den Kulissen“ zeigen mehrere Fotos als Diashow.
- Kalender: Termine zeigen, ob sie von einer Abteilung oder einem Hub kommen. Mit „Quelle“ filterst du danach.
- Pläne lassen sich drucken und offline speichern. Ist deine Offline-Fassung veraltet, siehst du das.
- Rechtliches mit Reitern und dem Filter „Neu oder geändert“.
- Das Handbuch hat links eine Themenliste.
- Meine Hubs: Lege fest, wie neue Abos benachrichtigen, und übertrage das auf alle Abos.
- Ruhezeiten stellst du mit Schaltern ein.
- Personen: Zuerst suchen oder eine Abteilung wählen, die ganze Liste auf Wunsch.
- Links zu Datenschutz und Impressum je Haus.

## 0.1.0 · 20.11.2026 · Erste Fassung

- **Aktuelles:** Neuigkeiten mit dringenden und angehefteten Beiträgen, Kalender mit Abo für dein Kalenderprogramm, Pläne des KBB, Hinter den Kulissen, Schwarzes Brett und Speiseplan.
- **Organisation:** Abteilungen mit „Wer hilft bei was?“, Hubs zum Abonnieren, Personen und Organigramm.
- **Wissen:** FAQs, Rechtliches mit Vereinbarungen, Gesetzen und Tarifverträgen, und ein Handbuch.
- **Benachrichtigungen** per Glocke, Push und E-Mail, je Thema einstellbar, mit Ruhezeiten.
- **Nachrichten** zu Anzeigen, Hub-Anträgen und Rückmeldungen.
- Als App auf Handy und PC installierbar, Pläne auch offline.
- Anmeldung mit Microsoft-Konto oder lokalem Konto mit zweitem Faktor.
