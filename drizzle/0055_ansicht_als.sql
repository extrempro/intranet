-- Ansicht als … (Kap. 14): System-Admins sehen das Intranet mit den Rechten einer Person, nur lesend
ALTER TABLE "sessions" ADD COLUMN "ansicht_person_id" uuid;--> statement-breakpoint
ALTER TABLE "sessions" ADD COLUMN "ansicht_bis" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "sessions" ADD CONSTRAINT "sessions_ansicht_person_id_persons_id_fk" FOREIGN KEY ("ansicht_person_id") REFERENCES "public"."persons"("id") ON DELETE set null ON UPDATE no action;
