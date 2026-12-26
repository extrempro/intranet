-- Falsche Passwörter von unbekannten Geräten zählen getrennt (Kap. 4.2)
ALTER TABLE "local_credentials" ADD COLUMN "fremde_fehlversuche" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "local_credentials" ADD COLUMN "fremder_fehlversuch_am" timestamp with time zone;
