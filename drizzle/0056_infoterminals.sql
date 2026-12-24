CREATE TABLE "terminals" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"location_id" uuid,
	"name" text NOT NULL,
	"code_hash" text,
	"code_expires_at" timestamp with time zone,
	"token_hash" text,
	"paired_at" timestamp with time zone,
	"last_seen_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "terminals_code_hash_unique" UNIQUE("code_hash"),
	CONSTRAINT "terminals_token_hash_unique" UNIQUE("token_hash"),
	CONSTRAINT "terminals_code" CHECK (("terminals"."code_hash" is null) = ("terminals"."code_expires_at" is null))
);
--> statement-breakpoint
ALTER TABLE "events" ADD COLUMN "terminal" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "news" ADD COLUMN "terminal" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "plans" ADD COLUMN "terminal" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "terminals" ADD CONSTRAINT "terminals_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "terminals" ADD CONSTRAINT "terminals_location_id_locations_id_fk" FOREIGN KEY ("location_id") REFERENCES "public"."locations"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "terminals_tenant" ON "terminals" USING btree ("tenant_id");--> statement-breakpoint
ALTER TABLE "events" ADD CONSTRAINT "events_terminal" CHECK (not "events"."terminal" or "events"."team_scope" is null);--> statement-breakpoint
ALTER TABLE "news" ADD CONSTRAINT "news_terminal" CHECK (not "news"."terminal" or ("news"."team_scope" is null and "news"."channel" = 'news'));--> statement-breakpoint
-- Infoterminals (Kap. 8.18): Geräte sieht die App-Rolle nie (RLS ohne Policy, kein GRANT)
ALTER TABLE "terminals" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
-- Lesen am Terminal läuft mit der App-Rolle nur über diese Sichten. Sie laufen mit
-- den Rechten der Besitzer-Rolle (umgehen RLS), daher stehen alle Bedingungen hier:
-- Haken gesetzt, nicht intern, veröffentlicht, nicht abgelaufen, Mandant aus app.tenant_id.
CREATE VIEW terminal_beitraege WITH (security_barrier) AS
	SELECT n.id, n.title, n.body_html, n.body_text, n.publish_at, n.pinned_until, n.urgent_until,
		u.name AS unit_name
	FROM news n JOIN units u ON u.id = n.unit_id
	WHERE n.terminal
		AND n.team_scope IS NULL
		AND n.channel = 'news'
		AND n.publish_at <= now()
		AND (n.expires_at IS NULL OR n.expires_at > now())
		AND u.archived_at IS NULL
		AND app_tenant_id() IS NOT NULL
		AND (n.all_tenants OR EXISTS (
			SELECT 1 FROM news_tenants nt WHERE nt.news_id = n.id AND nt.tenant_id = app_tenant_id()
		));--> statement-breakpoint
CREATE VIEW terminal_termine WITH (security_barrier) AS
	SELECT e.id, e.title, e.date, e.all_day, e.start_time, e.end_time, e.place, e.description,
		u.name AS unit_name
	FROM events e JOIN units u ON u.id = e.unit_id
	WHERE e.terminal
		AND e.team_scope IS NULL
		AND e.date >= (now() AT TIME ZONE 'Europe/Berlin')::date
		AND u.archived_at IS NULL
		AND app_tenant_id() IS NOT NULL
		AND (e.all_tenants OR e.tenant_id = app_tenant_id() OR EXISTS (
			SELECT 1 FROM event_tenants et WHERE et.event_id = e.id AND et.tenant_id = app_tenant_id()
		));--> statement-breakpoint
CREATE VIEW terminal_plaene WITH (security_barrier) AS
	SELECT p.id, p.title, p.valid_from, p.valid_until, p.file_id
	FROM plans p JOIN tenants t ON t.kbb_unit_id = p.unit_id
	WHERE p.terminal
		AND t.id = app_tenant_id()
		AND p.valid_until >= (now() AT TIME ZONE 'Europe/Berlin')::date;--> statement-breakpoint
CREATE VIEW terminal_dateien WITH (security_barrier) AS
	SELECT p.file_id, NULL::uuid AS news_id, NULL::integer AS position, NULL::text AS description
	FROM terminal_plaene p
	UNION ALL
	SELECT a.file_id, a.news_id, a.position, f.description
	FROM news_attachments a
		JOIN terminal_beitraege b ON b.id = a.news_id
		JOIN files f ON f.id = a.file_id
	WHERE f.kind IN ('jpeg', 'png', 'webp')
	UNION ALL
	SELECT x.file_id, x.news_id, NULL, NULL
	FROM text_images x JOIN terminal_beitraege b ON b.id = x.news_id;--> statement-breakpoint
GRANT SELECT ON terminal_beitraege, terminal_termine, terminal_plaene, terminal_dateien TO intranet_app;
