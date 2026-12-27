/**
 * „Meine Daten herunterladen“ (Kap. 15, DSGVO Art. 15 und 20): alle Daten über
 * eine Person als ZIP mit JSON, dazu Lies-mich und Profilfoto. Liest mit der
 * Besitzer-Verbindung; wer exportieren darf, prüfen die Routen.
 *
 * Nicht enthalten: Geheimnisse (Passwort-Hash, TOTP-Schlüssel, Token,
 * Push-Schlüssel, Sitzungskennungen), Inhalte von Beiträgen, die der Einheit
 * gehören (nur Titel und Datum), Bildschirmfotos zu Rückmeldungen (nur der Hinweis).
 */
import { sql, type SQL } from 'drizzle-orm';
import { schluesselZurPerson } from './auth/fehlversuche.ts';
import { db } from './db/index.ts';
import { ohneMetadaten } from './files/metadaten.ts';
import { readStored } from './files/store.ts';
import { ROLE_LABEL } from './messages.ts';
import { zip } from './zip.ts';

type Zeile = Record<string, unknown>;

async function q(abfrage: SQL): Promise<Zeile[]> {
	return [...(await db.execute<Zeile>(abfrage))];
}

const LIES_MICH = `Kopie deiner Daten aus dem Intranet

Diese Datei enthält alle Daten, die das Intranet über dich speichert, als JSON
(maschinenlesbar, z. B. mit einem Texteditor oder Browser zu öffnen):

- person.json: Profil, Mandant, Abteilungen und Hubs, Rollen, Standorte, Leitung, Ansprechperson,
  Zuständigkeiten, Einladungen
- einstellungen.json: Darstellung, Startseite, Favoriten, Benachrichtigungen
- anmeldung.json: Sitzungen (gekürzte Adresse), Passkeys, lokales Konto, Kalender-Abos, Push-Geräte
- protokoll.json: Einträge im Protokoll, die dich betreffen oder die du ausgelöst hast (bei
  Einträgen über andere Personen ohne Einzelheiten)
- benachrichtigungen.json: deine Benachrichtigungen
- nachrichten.json: Gespräche, an denen du beteiligt bist, mit allen Nachrichten (Antworten eines
  Postfachs mit dem Namen des Postfachs), und deine eigenen Antworten für ein Postfach
- beitraege.json: was du angelegt hast (Titel und Datum; die Inhalte gehören der Einheit)
- beteiligung.json: Reaktionen, Umfragen, Fortschritt in der Mediathek, Hubs, Anträge, Rückmeldungen,
  Meldungen zu Anzeigen, Themenvorschläge, ausgeblendete dringende Meldungen, Entwürfe
- profilfoto.*: dein Profilfoto, falls vorhanden

Nicht enthalten sind Geheimnisse wie Passwort, Schlüssel und Zugangscodes sowie
Bildschirmfotos zu Rückmeldungen. Zeiten in UTC.
`;

const postfach = (box: unknown) =>
	typeof box === 'string' && box in ROLE_LABEL
		? ROLE_LABEL[box as keyof typeof ROLE_LABEL]
		: 'Postfach';

const json = (wert: unknown) => new TextEncoder().encode(JSON.stringify(wert, null, 2) + '\n');

const ENDUNG: Record<string, string> = {
	'image/jpeg': 'jpg',
	'image/png': 'png',
	'image/webp': 'webp',
	'image/gif': 'gif'
};

export async function datenexport(
	personId: string,
	jetzt = new Date()
): Promise<{ name: string; data: Uint8Array }> {
	const P = personId;
	const [profil] = await q(sql`
		select p.id, p.email, p.display_name, p.given_name, p.position, p.phone, p.mobile,
			p.mobile_visibility, p.room, p.auth_source, p.status, p.hidden, p.created_at,
			p.updated_at, p.last_login_at, p.disabled_at, p.photo_file_id, t.name as mandant
		from persons p join tenants t on t.id = p.tenant_id where p.id = ${P}`);
	if (!profil) throw new Error('Person nicht gefunden');

	const person = {
		profil: { ...profil, photo_file_id: undefined, profilfoto: Boolean(profil.photo_file_id) },
		mitgliedschaften: await q(sql`
			select u.name, u.type, m.is_primary, m.hub_task, m.may_write_news, m.may_write_events,
				m.may_write_faqs, m.may_write_documents, m.may_write_behind_scenes, m.may_write_media,
				m.may_write_surveys, m.created_at
			from unit_members m join units u on u.id = m.unit_id where m.person_id = ${P} order by u.name`),
		rollen: await q(sql`
			select r.role, r.scope, t.name as mandant, u.name as einheit, r.source, r.created_at
			from role_assignments r
			left join tenants t on t.id = r.scope_tenant_id
			left join units u on u.id = r.scope_unit_id
			where r.person_id = ${P} order by r.created_at`),
		standorte: await q(sql`
			select l.name from person_locations pl join locations l on l.id = pl.location_id
			where pl.person_id = ${P} order by l.name`),
		leitung: await q(sql`
			select name, type,
				case when lead_person_id = ${P} then 'Leitung'
					when second_lead_person_id = ${P} then 'zweite Leitung' else 'Vertretung' end as rolle
			from units where ${P} in (lead_person_id, second_lead_person_id, deputy_person_id)
			order by name`),
		ansprechperson: await q(sql`
			select u.name as einheit, c.task from unit_contacts c join units u on u.id = c.unit_id
			where c.person_id = ${P} order by u.name, c.position`),
		standort_betrieb: await q(sql`
			select l.name, o.created_at from location_operators o join locations l on l.id = o.location_id
			where o.person_id = ${P}`),
		einladungen: await q(sql`
			select created_at, expires_at, used_at from invitations where person_id = ${P} order by created_at`),
		zustaendigkeiten: await q(sql`
			select u.name as einheit, r.topic, r.description,
				case when r.person_id = ${P} then 'zuständig' else 'Vertretung' end as rolle
			from responsibilities r join units u on u.id = r.unit_id
			where ${P} in (r.person_id, r.deputy_id) order by u.name, r.topic`)
	};

	// Spalten einzeln, damit neue Spalten (etwa mit Geheimnissen) nicht ungeprüft im Export landen
	const [vorlieben] = await q(sql`
		select theme, home_layout, calendar_tenants, notify, board_tenants, behind_tenants, help_seen,
			news_seen_at, hub_defaults, version_hint, version_seen, video_progress, list_view, updated_at
		from person_preferences where person_id = ${P}`);
	const einstellungen = {
		einstellungen: vorlieben ?? null,
		favoriten: await q(
			sql`select key, position, created_at from favorites where person_id = ${P} order by position`
		)
	};

	const [lokal] = await q(sql`
		select password_hash is not null as passwort_gesetzt, password_changed_at,
			totp_confirmed_at is not null as totp_eingerichtet, totp_confirmed_at,
			failed_attempts, last_failed_at, geraet_fehlversuche, geraet_fehlversuch_am, updated_at
		from local_credentials where person_id = ${P}`);
	const [unbekannteGeraete] = await q(sql`
		select anzahl, zuletzt from anmeldeversuche
		where schluessel = ${await schluesselZurPerson(P)}`);
	const [codes] = await q(sql`
		select count(*) filter (where used_at is null)::int as unbenutzt, count(*)::int as gesamt
		from recovery_codes where person_id = ${P}`);
	const anmeldung = {
		sitzungen: await q(sql`
			select auth_method, created_at, last_active_at, expires_at, confirmed_at, user_agent, ip_prefix
			from sessions where person_id = ${P} order by created_at desc`),
		passkeys: await q(sql`
			select name, transports, created_at, last_used_at from passkeys
			where person_id = ${P} order by created_at`),
		lokales_konto: lokal ?? null,
		fehlversuche_an_unbekannten_geraeten: unbekannteGeraete ?? null,
		wiederherstellungscodes: codes,
		kalender_abos: await q(sql`
			select created_at, last_fetched_at, revoked_at, config from calendar_feeds
			where person_id = ${P} order by created_at`),
		push_geraete: await q(sql`
			select label, created_at, last_success_at from push_subscriptions
			where person_id = ${P} order by created_at`)
	};

	const protokoll = await q(sql`
		select a.at, a.category, a.action, a.entity_type, a.entity_id,
			-- Einzelheiten nicht, wenn sie eine andere Person betreffen; Adresse nur bei eigenen Einträgen
			case when a.entity_type = 'person' and a.entity_id <> ${P}::text then null else a.details end as details,
			case when a.actor_id = ${P} then a.ip_prefix end as ip_prefix,
			case when a.actor_id = ${P} then 'du' else coalesce(p.display_name, 'unbekannt') end as ausgeloest_von
		from audit_log a left join persons p on p.id = a.actor_id
		where a.actor_id = ${P} or (a.entity_type = 'person' and a.entity_id = ${P}::text)
		order by a.at desc`);

	const benachrichtigungen = await q(sql`
		select topic, title, detail, link, created_at, read_at from notifications
		where person_id = ${P} order by created_at desc`);

	const gespraeche = await q(sql`
		select c.id, c.kind, c.subject, c.role_box, c.created_at, c.closed_at
		from conversations c where exists (
			select 1 from conversation_members m where m.conversation_id = c.id and m.person_id = ${P}
		) order by c.created_at`);
	const nachrichten = [];
	for (const g of gespraeche) {
		nachrichten.push({
			...g,
			beteiligte: (
				await q(sql`
					select p.display_name from conversation_members m join persons p on p.id = m.person_id
					where m.conversation_id = ${g.id as string} order by p.display_name`)
			).map((r) => r.display_name),
			// Für ein Postfach geschrieben: wie in der Oberfläche nur der Name des Postfachs
			nachrichten: (
				await q(sql`
					select coalesce(p.display_name, 'unbekannt') as von, m.author_id = ${P} as von_dir,
						m.as_role as als_postfach, m.body, m.created_at
					from messages m left join persons p on p.id = m.author_id
					where m.conversation_id = ${g.id as string} order by m.created_at`)
			).map((n) => (n.als_postfach && !n.von_dir ? { ...n, von: postfach(g.role_box) } : n))
		});
	}
	// Eigene Antworten für ein Postfach in Gesprächen, an denen die Person nicht beteiligt ist
	const alsPostfach = await q(sql`
		select c.subject, c.role_box, m.body, m.created_at from messages m
		join conversations c on c.id = m.conversation_id
		where m.author_id = ${P} and m.as_role and not exists (
			select 1 from conversation_members cm where cm.conversation_id = c.id and cm.person_id = ${P}
		) order by m.created_at`);

	const beitraege = {
		neuigkeiten: await q(
			sql`select id, title, created_at from news where created_by = ${P} order by created_at`
		),
		termine: await q(
			sql`select id, title, date, created_at from events where created_by = ${P} order by created_at`
		),
		anzeigen: await q(sql`
			select id, title, status, created_at, ended_at from board_ads
			where person_id = ${P} order by created_at`),
		videos: await q(
			sql`select id, title, status, created_at from videos where created_by = ${P} order by created_at`
		),
		dokumente: await q(
			sql`select id, title, created_at from unit_documents where created_by = ${P} order by created_at`
		),
		umfragen: await q(sql`
			select s.id, n.title as beitrag, s.anonymous, s.created_at from surveys s
			left join news n on n.id = s.news_id where s.created_by = ${P} order by s.created_at`)
	};

	const beteiligung = {
		reaktionen: await q(sql`
			select n.title as beitrag, r.emoji from news_reactions r join news n on n.id = r.news_id
			where r.person_id = ${P} order by n.created_at`),
		umfragen_teilgenommen: await q(sql`
			select n.title as beitrag, s.anonymous from survey_participations sp
			join surveys s on s.id = sp.survey_id left join news n on n.id = s.news_id
			where sp.person_id = ${P}`),
		// Antworten anonymer Umfragen sind keiner Person zugeordnet
		umfragen_antworten: await q(sql`
			select n.title as beitrag, sq.text as frage, a.value from survey_answers a
			join survey_questions sq on sq.id = a.question_id
			join surveys s on s.id = a.survey_id left join news n on n.id = s.news_id
			where a.person_id = ${P} order by n.title, sq.position`),
		mediathek_fortschritt: await q(sql`
			select v.title, f.position_sec, f.updated_at from video_progress f
			join videos v on v.id = f.video_id where f.person_id = ${P}`),
		hubs_abonniert: await q(sql`
			select u.name, h.bell, h.push, h.email, h.created_at from hub_subscriptions h
			join units u on u.id = h.unit_id where h.person_id = ${P} order by u.name`),
		hub_antraege: await q(sql`
			select name, description, reason, status, decision_reason, created_at, updated_at
			from hub_applications where applicant_id = ${P} order by created_at`),
		rueckmeldungen: await q(sql`
			select kind, text, page, status, answer, created_at, closed_at,
				screenshot_file_id is not null as bildschirmfoto
			from feedback where person_id = ${P} order by created_at`),
		meldungen_zu_anzeigen: await q(sql`
			select b.title as anzeige, r.reason, r.created_at, r.resolved_at from board_reports r
			left join board_ads b on b.id = r.ad_id where r.reporter_id = ${P} order by r.created_at`),
		themen_vorgeschlagen: await q(sql`
			select name, created_at from topic_suggestions where suggested_by = ${P} order by created_at`),
		dringende_ausgeblendet: await q(sql`
			select n.title from urgent_dismissals d join news n on n.id = d.news_id where d.person_id = ${P}`),
		entwuerfe: await q(sql`
			select art, title, fields, created_at, updated_at from drafts
			where person_id = ${P} order by updated_at desc`)
	};

	const dateien: { name: string; data: Uint8Array }[] = [
		{ name: 'lies-mich.txt', data: new TextEncoder().encode(LIES_MICH) },
		{
			name: 'person.json',
			data: json({ erstellt: jetzt.toISOString(), ...person })
		},
		{ name: 'einstellungen.json', data: json(einstellungen) },
		{ name: 'anmeldung.json', data: json(anmeldung) },
		{ name: 'protokoll.json', data: json(protokoll) },
		{ name: 'benachrichtigungen.json', data: json(benachrichtigungen) },
		{
			name: 'nachrichten.json',
			data: json({ gespraeche: nachrichten, als_postfach: alsPostfach })
		},
		{ name: 'beitraege.json', data: json(beitraege) },
		{ name: 'beteiligung.json', data: json(beteiligung) }
	];
	if (typeof profil.photo_file_id === 'string') {
		const foto = await readStored(profil.photo_file_id).catch(() => null);
		const data = foto && ohneMetadaten(foto.data, foto.kind);
		if (data) dateien.push({ name: `profilfoto.${ENDUNG[foto.mime] ?? 'bin'}`, data });
	}
	const tag = jetzt.toISOString().slice(0, 10);
	return { name: `meine-daten-${tag}.zip`, data: zip(dateien, jetzt) };
}
