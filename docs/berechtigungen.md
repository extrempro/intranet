# Berechtigungen bei anderen Systemen

Stand: Version 0.43.0 · Schutzbedarf **hoch** (aus dem Internet erreichbar, siehe [spec.md](spec.md) Kap. 16)

Jede Berechtigung, die das Intranet bei anderen Systemen hat, mit Zweck, Stelle im Code und Begründung, warum keine kleinere reicht. Bei jeder neuen Anbindung mitziehen; einmal je Halbjahr mit den tatsächlich vergebenen Rechten abgleichen und Überzähliges entziehen. Einrichtung: [inbetriebnahme.md](inbetriebnahme.md) Kap. 3.

## Microsoft Entra ID (eine App-Registrierung)

Anmeldung per Clientgeheimnis (`ENTRA_CLIENT_SECRET`, mit Ablaufdatum). Ein Zertifikat statt des Geheimnisses wäre besser und ist offen.

### Delegiert (im Namen der angemeldeten Person)

| Berechtigung                 | Zweck                                                                                             | Stelle im Code                                  | Warum nicht kleiner                                                                                                                                                                                 |
| ---------------------------- | ------------------------------------------------------------------------------------------------- | ----------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `openid`, `profile`, `email` | Anmeldung (OIDC)                                                                                  | `src/lib/server/auth/entra.ts` (`ENTRA_SCOPES`) | Mindestumfang für OIDC                                                                                                                                                                              |
| `User.Read`                  | eigenes Profil bei der Anmeldung (`/me`: Name, Mail, Konto aktiv)                                 | `fetchMe` in `auth/entra.ts`                    | kleinste Berechtigung für das eigene Profil                                                                                                                                                         |
| `GroupMember.Read.All`       | eigene Gruppen bei der Anmeldung (`/me/transitiveMemberOf`): Zugangsgruppe und Rollen aus Gruppen | `fetchGroupIds` in `auth/entra.ts`              | `GroupMember.Read.All` ist die kleinste delegierte Berechtigung für verschachtelte Gruppenmitgliedschaften; Gruppen-Claims im Token wären eine Alternative, scheitern aber ab 200 Gruppen (Overage) |

### Anwendung (ohne angemeldete Person, Administratorzustimmung)

| Berechtigung                    | Zweck                                                                                                    | Stelle im Code                            | Warum nicht kleiner                                                          |
| ------------------------------- | -------------------------------------------------------------------------------------------------------- | ----------------------------------------- | ---------------------------------------------------------------------------- |
| `User.Read.All`                 | nächtlicher Abgleich (gelöschte und deaktivierte Konten sperren), Personensuche beim Hinzufügen ins Team | `auth/entra-sync.ts`, `personen-suche.ts` | Lesen fremder Konten geht nur mit `User.Read.All` (oder breiter); nur lesend |
| `GroupMember.Read.All`          | Mitglieder der Zugangsgruppe beim Abgleich und bei der Personensuche                                     | `auth/entra-sync.ts`, `personen-suche.ts` | kleiner als `Group.Read.All` und `Directory.Read.All`; nur lesend            |
| `TeamsActivity.Send` (optional) | Benachrichtigungen im Aktivitätsfeed von Teams                                                           | `teams.ts`                                | einzige Berechtigung dafür; sendet nur an Personen, kein Lesen               |

### Für die Teams-App freigegeben

| Freigabe                                                         | Zweck                                                       | Stelle im Code |
| ---------------------------------------------------------------- | ----------------------------------------------------------- | -------------- |
| Bereich `access_as_user`, vorab berechtigt für die Teams-Clients | Anmeldung ohne erneute Eingabe in Teams (SSO, On-Behalf-Of) | `teams-sso.ts` |

## Weitere Zugänge

| System                             | Zugang                                                                      | Zweck                                                  | Begrenzung (empfohlen)                                           |
| ---------------------------------- | --------------------------------------------------------------------------- | ------------------------------------------------------ | ---------------------------------------------------------------- |
| SMTP-Server                        | Benutzer und Passwort (`SMTP_*` oder Verwaltung, verschlüsselt gespeichert) | Einladungen, Zurücksetzen, Benachrichtigungen per Mail | Konto nur zum Senden, eine Absenderadresse                       |
| S3-kompatibler Speicher (optional) | Zugangsschlüssel in der Verwaltung, verschlüsselt gespeichert               | Videos der Mediathek                                   | eigenes Projekt nur für diesen Bucket, Rechte nur auf den Bucket |
| Push-Dienste der Browser           | eigene VAPID-Schlüssel (erzeugt die App, verschlüsselt gespeichert)         | Push-Benachrichtigungen                                | keine Rechte bei Dritten                                         |
| `api.pwnedpasswords.com`           | ohne Zugang (k-Anonymität, nur die ersten 5 Zeichen des Hashes)             | Prüfung lokaler Passwörter                             | –                                                                |

## Offen

- Clientgeheimnis durch ein Zertifikat ersetzen.
- Abgleich mit den tatsächlich vergebenen Rechten: halbjährlich, Ergebnis privat festhalten (nicht im Repo).
