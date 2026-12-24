-- Testdaten für die Browser-Tests (nur CI und lokal, nie im Betrieb).
-- Zwei Mandanten, eine Abteilung, zwei Hubs und vier Personen mit festen
-- Sitzungen. Das Cookie enthält das Token, die Datenbank nur dessen SHA-256.
insert into tenants (id, name, short_name, is_main) values
	('00000000-0000-4000-8000-000000000001', 'Beispielhaus', 'BH', true),
	('00000000-0000-4000-8000-000000000002', 'Zweithaus', 'ZH', false);

insert into units (id, tenant_id, type, name, slug, is_central, about) values
	('00000000-0000-4000-8000-0000000000a1', '00000000-0000-4000-8000-000000000001', 'abteilung', 'IT', 'it', true, null),
	('00000000-0000-4000-8000-0000000000b1', '00000000-0000-4000-8000-000000000001', 'hub', 'Chor', 'chor', true, 'Treffen und Auftritte des Betriebschors'),
	('00000000-0000-4000-8000-0000000000b2', '00000000-0000-4000-8000-000000000001', 'hub', 'Laufgruppe', 'laufgruppe', false, 'Gemeinsam laufen nach Feierabend'),
	-- Ohne eigene Pflege: hier schreibt die Redaktion
	('00000000-0000-4000-8000-0000000000a2', '00000000-0000-4000-8000-000000000001', 'abteilung', 'Lager', 'lager', false, null);

insert into persons (id, tenant_id, email, display_name, auth_source, position) values
	('00000000-0000-4000-8000-0000000000c1', '00000000-0000-4000-8000-000000000001', 'ada@haus-a.test', 'Ada Admin', 'local', 'IT-Leitung'),
	('00000000-0000-4000-8000-0000000000c2', '00000000-0000-4000-8000-000000000001', 'nils@haus-a.test', 'Nils Normal', 'local', 'Technik'),
	('00000000-0000-4000-8000-0000000000c3', '00000000-0000-4000-8000-000000000001', 'hanna@haus-a.test', 'Hanna Hub', 'local', 'Kostüm'),
	('00000000-0000-4000-8000-0000000000c4', '00000000-0000-4000-8000-000000000002', 'bea@zweithaus.test', 'Bea Bauer', 'local', 'Tanz'),
	('00000000-0000-4000-8000-0000000000c5', '00000000-0000-4000-8000-000000000001', 'rita@haus-a.test', 'Rita Redaktion', 'local', 'Kommunikation'),
	('00000000-0000-4000-8000-0000000000c6', '00000000-0000-4000-8000-000000000001', 'ida@haus-a.test', 'Ida Ansicht', 'local', 'IT');

insert into role_assignments (person_id, role, scope) values
	('00000000-0000-4000-8000-0000000000c1', 'system_admin', 'all'),
	('00000000-0000-4000-8000-0000000000c5', 'redaktion', 'all'),
	('00000000-0000-4000-8000-0000000000c6', 'system_admin', 'all');
insert into role_assignments (person_id, role, scope, scope_unit_id) values
	('00000000-0000-4000-8000-0000000000c3', 'hub_team', 'unit', '00000000-0000-4000-8000-0000000000b1');

-- Infoterminal: Standort mit Öffnungszeiten und ein freigegebener Termin
insert into locations (id, tenant_id, name, hours) values
	('00000000-0000-4000-8000-0000000000e1', '00000000-0000-4000-8000-000000000001', 'Kantine Haus A',
		(select jsonb_agg(jsonb_build_object('open', d < 6, 'from', '08:00', 'to', '15:00')) from generate_series(1, 7) d));
insert into events (unit_id, tenant_id, title, date, all_day, place, terminal) values
	('00000000-0000-4000-8000-0000000000a2', '00000000-0000-4000-8000-000000000001', 'Führung durch das Lager',
		current_date + 5, true, 'Foyer', true);

-- Pläne: Das Lager ist im Beispielhaus das KBB, Ida pflegt seine Pläne
update tenants set kbb_unit_id = '00000000-0000-4000-8000-0000000000a2'
where id = '00000000-0000-4000-8000-000000000001';
insert into role_assignments (person_id, role, scope, scope_unit_id) values
	('00000000-0000-4000-8000-0000000000c6', 'fachpflege', 'unit', '00000000-0000-4000-8000-0000000000a2');

insert into unit_members (unit_id, person_id, is_primary, may_write_news) values
	('00000000-0000-4000-8000-0000000000a1', '00000000-0000-4000-8000-0000000000c1', true, true),
	('00000000-0000-4000-8000-0000000000a1', '00000000-0000-4000-8000-0000000000c2', true, false),
	('00000000-0000-4000-8000-0000000000b1', '00000000-0000-4000-8000-0000000000c3', false, false);

-- Mediathek: ein Thema, ein veröffentlichtes Video (nur Beispielhaus), ein Entwurf im Chor
insert into topics (id, name) values ('00000000-0000-4000-8000-0000000000e1', 'Software');
insert into videos (id, unit_id, title, description, status, tenant_ids, key_enc, bytes, duration_sec, heights, captions_vtt, captions_text, chapters, created_by, published_at) values
	('00000000-0000-4000-8000-0000000000d1', '00000000-0000-4000-8000-0000000000a1', 'Drucker einrichten', 'So richtest du den Drucker ein.', 'veroeffentlicht', '{00000000-0000-4000-8000-000000000001}', 'x', 1000, 125, '{360}', E'WEBVTT\n\n00:00.000 --> 00:02.000\nHallo\n', 'Hallo', '[{"s":0,"t":"Einleitung"},{"s":60,"t":"Treiber"}]', '00000000-0000-4000-8000-0000000000c1', now()),
	('00000000-0000-4000-8000-0000000000d2', '00000000-0000-4000-8000-0000000000b1', 'Video im Entwurf', '', 'entwurf', null, 'x', 1000, 60, '{360}', null, '', '[]', '00000000-0000-4000-8000-0000000000c3', null);
insert into video_topics (video_id, topic_id) values ('00000000-0000-4000-8000-0000000000d1', '00000000-0000-4000-8000-0000000000e1');

-- Einführungen und „Neu in Version“ als gesehen, damit nichts die Seiten überdeckt
insert into person_preferences (person_id, help_seen, version_hint)
select id, '["fuehrung","seite:neuigkeiten","seite:kalender","seite:brett","seite:nachrichten","seite:mediathek","rolle:abteilungsverwaltung","rolle:hub_team","rolle:redaktion","rolle:moderation"]'::jsonb, false
from persons;

insert into sessions (id, person_id, auth_method, expires_at)
select encode(sha256(convert_to('e2e-' || split_part(email, '@', 1), 'UTF8')), 'hex'), id, 'local', now() + interval '1 day'
from persons;
-- Ida: eigener System-Admin für „Ansicht als …“ (verändert ihre Sitzung), Anmeldung bereits bestätigt
update sessions set confirmed_at = now() + interval '1 day'
where person_id = '00000000-0000-4000-8000-0000000000c6';

-- Umfragen eingeschaltet (in der Verwaltung voreingestellt aus)
insert into settings (key, value) values ('regeln.inhalte', '{"surveys": true}')
on conflict (key) do update set value = settings.value || excluded.value;
update units set surveys = true where id = '00000000-0000-4000-8000-0000000000b1';
