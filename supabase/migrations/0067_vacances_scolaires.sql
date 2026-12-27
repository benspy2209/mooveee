-- 0067 — Vacances scolaires par foyer, alertes e-mail au choix du parent
--
-- Retours de Stéphane du 27/12 :
-- - chaque foyer choisit son calendrier dans Mon foyer : Fédération
--   Wallonie-Bruxelles par défaut, Flandre en option (ou aucun) ;
-- - pendant les vacances du foyer, ses trajets d'activité ne sont plus
--   « à organiser » : ni rouge dans le calendrier (côté application), ni
--   rappel « semaine à compléter », ni alerte « il manque un conducteur » ;
-- - les alertes par e-mail sont activées par le parent lui-même
--   (planche 10) : désactivées par défaut, y compris pour les comptes
--   existants (aucune vraie famille en pilote à ce jour).
--
-- Calendrier 2026-2027 : app_settings.vacances_scolaires, à mettre à jour
-- chaque année (fwb = Fédération Wallonie-Bruxelles, vl = Flandre).
-- Fin de l'été FWB 2027 à confirmer.
--
-- Aucune instruction destructive. Idempotente.

-- --- 1. Calendriers ----------------------------------------------------------
insert into app_settings (key, value, description)
values ('vacances_scolaires', 'null'::jsonb, '')
on conflict (key) do nothing;
update app_settings
   set value = $json${
  "fwb": [
    {"du": "2026-10-19", "au": "2026-11-01", "nom": "Congé d'automne"},
    {"du": "2026-11-11", "au": "2026-11-11", "nom": "Armistice"},
    {"du": "2026-12-21", "au": "2027-01-03", "nom": "Vacances d'hiver"},
    {"du": "2027-02-22", "au": "2027-03-07", "nom": "Congé de détente"},
    {"du": "2027-03-29", "au": "2027-03-29", "nom": "Lundi de Pâques"},
    {"du": "2027-04-26", "au": "2027-05-09", "nom": "Vacances de printemps"},
    {"du": "2027-05-17", "au": "2027-05-17", "nom": "Lundi de Pentecôte"},
    {"du": "2027-07-03", "au": "2027-08-29", "nom": "Vacances d'été"}
  ],
  "vl": [
    {"du": "2026-11-02", "au": "2026-11-08", "nom": "Congé d'automne"},
    {"du": "2026-11-11", "au": "2026-11-11", "nom": "Armistice"},
    {"du": "2026-12-21", "au": "2027-01-03", "nom": "Vacances de Noël"},
    {"du": "2027-02-08", "au": "2027-02-14", "nom": "Congé de carnaval"},
    {"du": "2027-03-29", "au": "2027-04-11", "nom": "Vacances de Pâques"},
    {"du": "2027-05-06", "au": "2027-05-07", "nom": "Ascension"},
    {"du": "2027-05-17", "au": "2027-05-17", "nom": "Lundi de Pentecôte"},
    {"du": "2027-07-01", "au": "2027-08-31", "nom": "Vacances d'été"}
  ]
}$json$::jsonb,
       description = 'Vacances scolaires par calendrier (fwb, vl) : périodes du/au inclus, nom. Choix par foyer (households.calendrier_scolaire). À mettre à jour chaque année.'
 where key = 'vacances_scolaires';

-- --- 2. Choix du foyer -------------------------------------------------------
alter table households add column if not exists calendrier_scolaire text not null default 'fwb';
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'households_calendrier_scolaire_check') then
    alter table households add constraint households_calendrier_scolaire_check
      check (calendrier_scolaire in ('fwb', 'vl', 'aucun'));
  end if;
end $$;

create or replace function set_household_school_calendar(p_household uuid, p_calendrier text)
returns void language plpgsql security definer set search_path = public as $$
begin
  if p_household not in (select auth_household_ids()) then
    raise exception 'Foyer introuvable';
  end if;
  if p_calendrier not in ('fwb', 'vl', 'aucun') then
    raise exception 'Calendrier inconnu';
  end if;
  update households set calendrier_scolaire = p_calendrier, updated_at = now()
   where id = p_household;
end $$;
revoke execute on function set_household_school_calendar(uuid, text) from public, anon;
grant execute on function set_household_school_calendar(uuid, text) to authenticated;

-- Périodes d'un calendrier (données publiques, aucune donnée de foyer).
create or replace function school_holiday_periods(p_calendrier text)
returns table (du date, au date, nom text)
language sql stable security definer set search_path = public as $$
  select (e->>'du')::date, (e->>'au')::date, e->>'nom'
    from app_settings s,
         jsonb_array_elements(case when jsonb_typeof(s.value -> p_calendrier) = 'array'
                                   then s.value -> p_calendrier else '[]'::jsonb end) e
   where s.key = 'vacances_scolaires'
   order by 1
$$;
revoke execute on function school_holiday_periods(text) from public, anon;
grant execute on function school_holiday_periods(text) to authenticated;

-- Usage interne (rappels) : le foyer est-il en vacances ce jour-là ?
create or replace function household_on_holiday(p_household uuid, p_day date)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from households h
      cross join lateral school_holiday_periods(h.calendrier_scolaire) p
     where h.id = p_household and p_day between p.du and p.au)
$$;
revoke execute on function household_on_holiday(uuid, date) from public, anon, authenticated;

-- --- 3. Tour de rôle : la fin par défaut suit le calendrier FWB ------------
create or replace function next_school_holiday(p_from date)
returns date language sql stable security definer set search_path = public as $$
  select min(du) from school_holiday_periods('fwb') where du > p_from and au > du
$$;
revoke execute on function next_school_holiday(date) from public, anon;
grant execute on function next_school_holiday(date) to authenticated;

-- --- 4. Rappels silencieux pendant les vacances ----------------------------
create or replace function notify_upcoming_trips()
returns integer language plpgsql security definer set search_path = public as $$
declare
  fenetre interval;
  m record;
  n integer := 0;
begin
  select make_interval(hours => coalesce(value::text::int, 24)) into fenetre
  from app_settings where key = 'concierge_trip_reminder_hours';
  fenetre := coalesce(fenetre, interval '24 hours');

  for m in
    select t.id as trip_id, t.scheduled_at, t.direction, t.driver_id, u.user_id,
           (u.user_id = t.driver_id) as conduit
    from trips t
    cross join lateral (
      select t.driver_id as user_id where t.driver_id is not null
      union
      select hm.user_id from trip_children tc
      join children c on c.id = tc.child_id
      join household_members hm on hm.household_id = c.household_id
      where tc.trip_id = t.id
    ) u
    where t.status <> 'annule'
      and t.scheduled_at > now()
      and t.scheduled_at <= now() + fenetre
  loop
    if m.driver_id is null then
      -- 0067 : pendant les vacances scolaires du foyer qui organise, pas
      -- d'alerte « il manque un conducteur ».
      continue when exists (select 1 from trips tt
                             where tt.id = m.trip_id
                               and household_on_holiday(tt.household_id,
                                     (tt.scheduled_at at time zone 'Europe/Brussels')::date));
      perform notify(m.user_id, 'conducteur_manquant', m.trip_id, null,
        'Il manque un conducteur',
        format('Personne ne conduit encore le trajet %s du %s. Ouvrez le calendrier pour le prendre ou demander à quelqu’un.',
          case when m.direction = 'aller' then 'aller' else 'retour' end,
          brussels_label(m.scheduled_at)),
        format('bientot:%s:%s', m.trip_id, m.user_id));
    else
      perform notify(m.user_id, 'trajet_bientot', m.trip_id, null,
        case when m.conduit then 'Vous conduisez bientôt' else 'Trajet bientôt' end,
        format('Trajet %s du %s. %s',
          case when m.direction = 'aller' then 'aller' else 'retour' end,
          brussels_label(m.scheduled_at),
          case when m.conduit
            then 'Pensez à confirmer chaque dépôt une fois le trajet fait.'
            else 'Le détail et le point de rendez-vous sont dans l’application.' end),
        format('bientot:%s:%s', m.trip_id, m.user_id));
    end if;
    n := n + 1;
  end loop;
  return n;
end
$$;

revoke execute on function notify_upcoming_trips() from public, anon, authenticated;

create or replace function weekly_recap_tick(p_now timestamptz default now())
returns integer language plpgsql security definer set search_path = public as $$
declare
  v_local timestamp := p_now at time zone 'Europe/Brussels';
  v_jour int := extract(dow from v_local);
  v_heure int := extract(hour from v_local);
  v_lundi date := date_trunc('week', v_local)::date;
  v_suivant date := v_lundi + 7;
  h record;
  m record;
  v_etape text;
  n integer := 0;
  v_msgs text[] := array[
    'En piste ! Voici votre semaine au volant.',
    'Ceinture bouclée ? Votre programme de la semaine est prêt.',
    'Les enfants comptent sur leur chauffeur préféré cette semaine.',
    'Une semaine bien organisée, ça roule tout seul.'];
begin
  -- 1. Récapitulatif et rappel, seulement si la semaine suivante est incomplète.
  for h in
    select hh.* from households hh
     where hh.recap_jour = v_jour and v_heure in (hh.recap_heure, hh.rappel_heure)
       and exists (select 1 from trips t
                    where t.household_id = hh.id and t.status <> 'annule'
                      and t.driver_id is null and not t.published_to_hub
                      and (t.scheduled_at at time zone 'Europe/Brussels')::date
                          between v_suivant and v_suivant + 6
                      -- 0067 : un trajet en vacances scolaires n'est pas « à compléter ».
                      and not household_on_holiday(hh.id,
                            (t.scheduled_at at time zone 'Europe/Brussels')::date))
  loop
    v_etape := case when v_heure = h.recap_heure then 'recap' else 'rappel' end;
    for m in
      select hm.user_id from household_members hm
       where hm.household_id = h.id
         and not exists (select 1 from household_week_responses r
                          where r.household_id = h.id and r.week_start = v_suivant
                            and r.user_id = hm.user_id)
         and not user_suspended(hm.user_id, v_suivant, v_suivant + 6)
    loop
      perform notify(m.user_id, 'rappel_semaine', null, null,
        case when v_etape = 'recap' then 'La semaine prochaine se prépare'
             else 'Rappel : la semaine prochaine' end,
        'Il reste des trajets sans conducteur la semaine prochaine. Indiquez ceux que vous pouvez faire dans le calendrier.',
        format('%s:%s:%s:%s', v_etape, h.id, v_suivant, m.user_id));
      n := n + 1;
    end loop;
  end loop;

  -- 2. Programme personnel du lundi, 7 h.
  if v_jour = 1 and v_heure = 7 then
    for m in
      select t.driver_id as user_id, count(*) as nb, min(t.scheduled_at) as premier
        from trips t
       where t.driver_id is not null and t.status <> 'annule'
         and (t.scheduled_at at time zone 'Europe/Brussels')::date between v_lundi and v_lundi + 6
       group by t.driver_id
    loop
      continue when user_suspended(m.user_id, v_lundi, v_lundi + 6);
      perform notify(m.user_id, 'rappel_semaine', null, null,
        v_msgs[1 + (extract(week from v_local)::int % array_length(v_msgs, 1))],
        format('Vous conduisez %s trajet%s cette semaine. Premier départ : %s.',
          m.nb, case when m.nb > 1 then 's' else '' end, brussels_label(m.premier)),
        format('programme:%s:%s', m.user_id, v_lundi));
      n := n + 1;
    end loop;
  end if;

  -- 3. Rappel la veille de chaque trajet, 19 h.
  if v_heure = 19 then
    for m in
      select t.id, t.driver_id, t.direction, t.scheduled_at from trips t
       where t.driver_id is not null and t.status <> 'annule'
         and (t.scheduled_at at time zone 'Europe/Brussels')::date = v_local::date + 1
    loop
      continue when user_suspended(m.driver_id, v_local::date + 1, v_local::date + 1);
      perform notify(m.driver_id, 'rappel_semaine', m.id, null,
        'Demain, vous conduisez',
        format('Trajet %s du %s.',
          case when m.direction = 'aller' then 'aller' else 'retour' end,
          brussels_label(m.scheduled_at)),
        format('veille:%s:%s', m.id, m.driver_id));
      n := n + 1;
    end loop;
  end if;
  return n;
end $$;
revoke execute on function weekly_recap_tick(timestamptz) from public, anon, authenticated;

-- --- 5. Alertes e-mail : le parent les active lui-même ---------------------
alter table users alter column alertes_email set default false;
do $$ begin
  if not exists (select 1 from app_settings where key = 'alertes_email_opt_in_0067') then
    update users set alertes_email = false;
    insert into app_settings (key, value, description)
    values ('alertes_email_opt_in_0067', 'true'::jsonb,
            'Repère : 0067 a remis les alertes e-mail à « non » une seule fois.');
  end if;
end $$;
