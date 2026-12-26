-- Falsche Passwörter an unbekannten Geräten zählen je eingegebener Adresse, ob es ein Konto gibt oder nicht (Kap. 4.2).
-- Der bisherige zweite Zähler im Konto gilt jetzt für Passwörter an bekannten Geräten und beginnt bei 0.
CREATE TABLE "anmeldeversuche" (
	"schluessel" text PRIMARY KEY NOT NULL,
	"anzahl" integer DEFAULT 0 NOT NULL,
	"zuletzt" timestamp with time zone
);--> statement-breakpoint
CREATE INDEX "anmeldeversuche_zuletzt" ON "anmeldeversuche" USING btree ("zuletzt");--> statement-breakpoint
ALTER TABLE "local_credentials" RENAME COLUMN "fremde_fehlversuche" TO "geraet_fehlversuche";--> statement-breakpoint
ALTER TABLE "local_credentials" RENAME COLUMN "fremder_fehlversuch_am" TO "geraet_fehlversuch_am";--> statement-breakpoint
UPDATE "local_credentials" SET "geraet_fehlversuche" = 0, "geraet_fehlversuch_am" = null;
