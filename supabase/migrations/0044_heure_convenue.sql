-- 0044 — Document unique de Stéphane (23/12), étape 1, bug A5 et écart C1
--
-- A5. L'heure convenue par les deux familles (proposition approuvée,
-- 0034) ne s'affichait que dans le bloc « Ce qui a été convenu » : la
-- fiche, les titres et les notifications lisaient l'heure du trajet
-- (08:30 convenu, 08:35 partout ailleurs). L'heure du trajet reste celle
-- du conducteur ; ce qui est MONTRÉ suit désormais l'accord :
-- - famille aidée : l'heure de prise en charge convenue ;
-- - foyer conducteur : la plus tôt entre son départ et les prises en
--   charge convenues (il doit être là à l'heure promise) ;
-- - sinon : l'heure du trajet.
-- Appliqué à la fiche du jour et à toutes les notifications liées à un
-- trajet (dans notify, point d'entrée unique).
--
-- C1. « Trajet bientôt » parlait du rendez-vous alors qu'aucun
-- conducteur n'était désigné : il dit maintenant qu'il manque un
-- conducteur (nouveau type, qui ouvre le calendrier).
--
-- Idempotente.

create or replace function trip_time_for_user(p_trip uuid, p_user uuid)
returns timestamptz language sql stable security definer set search_path = public as $$
  with t as (select * from trips where id = p_trip),
  convenu as (
    select r.requester_household_id, p.pickup_at
      from trip_requests r
      join lateral (
        select pp.pickup_at from trip_request_proposals pp
         where pp.request_id = r.id and pp.rejected_at is null
           and (select count(*) from trip_request_approvals a where a.proposal_id = pp.id) >= 2
         order by pp.version desc limit 1) p on true
     where r.trip_id = p_trip and r.status = 'accepte'),
  mes_foyers as (select household_id from household_members where user_id = p_user)
  select case
    when (select household_id from t) in (select household_id from mes_foyers)
      then least((select scheduled_at from t), (select min(pickup_at) from convenu))
    when exists (select 1 from convenu where requester_household_id in (select household_id from mes_foyers))
      then (select min(pickup_at) from convenu
             where requester_household_id in (select household_id from mes_foyers))
    else (select scheduled_at from t) end
$$;

revoke execute on function trip_time_for_user(uuid, uuid) from public, anon, authenticated;

-- notify : l'heure du trajet citée dans le texte devient l'heure que ce
-- destinataire doit retenir.
create or replace function notify(
  p_user uuid, p_kind text, p_trip uuid, p_request uuid,
  p_title text, p_body text, p_dedup text)
returns void language plpgsql security definer set search_path = public as $$
declare
  v_prevu timestamptz;
  v_montre timestamptz;
  v_body text := p_body;
begin
  if p_trip is not null then
    select scheduled_at into v_prevu from trips where id = p_trip;
    v_montre := trip_time_for_user(p_trip, p_user);
    if v_prevu is not null and v_montre is not null and v_montre <> v_prevu then
      v_body := replace(v_body, brussels_label(v_prevu), brussels_label(v_montre));
    end if;
  end if;
  insert into notifications (user_id, kind, trip_id, request_id, title, body, dedup_key)
  values (p_user, p_kind, p_trip, p_request, p_title, v_body, p_dedup)
  on conflict (dedup_key) do nothing;
end
$$;

revoke execute on function notify(uuid, text, uuid, uuid, text, text, text) from public, anon, authenticated;

-- Fiche du jour : la fonction de 0036 devient la base, la fiche publique
-- y ajoute l'heure à retenir (scheduled_at) et garde l'heure du trajet
-- (planned_at).
do $$
begin
  if not exists (select 1 from pg_proc where proname = 'trip_day_sheet_base') then
    alter function trip_day_sheet(uuid) rename to trip_day_sheet_base;
  end if;
end $$;

revoke execute on function trip_day_sheet_base(uuid) from public, anon, authenticated;

create or replace function trip_day_sheet(p_trip uuid)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare
  r jsonb;
begin
  r := trip_day_sheet_base(p_trip);
  return r || jsonb_build_object(
    'planned_at', r->'scheduled_at',
    'scheduled_at', trip_time_for_user(p_trip, auth.uid()));
end
$$;

revoke execute on function trip_day_sheet(uuid) from public, anon;
grant execute on function trip_day_sheet(uuid) to authenticated;

alter table notifications drop constraint if exists notifications_kind_check;
alter table notifications add constraint notifications_kind_check check (kind in (
  'demande_recue', 'demande_acceptee', 'demande_refusee', 'demande_annulee',
  'trajet_annule', 'trajet_bientot', 'discussion_ouverte', 'proposition',
  'message', 'demande_expiree', 'evenement_trajet',
  'adhesion_hub_demandee', 'adhesion_hub_validee', 'conducteur_manquant'));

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

-- Bandeau « Trajet à venir prochainement » et listes : l'heure à retenir
-- par l'appelant, et si le trajet est déjà terminé (remise déclarée pour
-- chaque enfant, ou arrivée finale) ou annulé.
create or replace function my_trip_display(p_trips uuid[])
returns table (trip_id uuid, shown_at timestamptz, termine boolean, annule boolean)
language sql stable security definer set search_path = public as $$
  select t.id,
         trip_time_for_user(t.id, auth.uid()),
         exists (select 1 from trip_events e where e.trip_id = t.id and e.kind = 'arrivee_finale')
           or (exists (select 1 from trip_children tc where tc.trip_id = t.id)
               and not exists (
                 select 1 from trip_children tc where tc.trip_id = t.id
                    and not exists (select 1 from trip_events e
                                     where e.trip_id = t.id and e.child_id = tc.child_id
                                       and e.kind in ('remise_declaree', 'remise_confirmee')))),
         t.status = 'annule'
    from trips t
   where t.id = any(p_trips)
     and (t.household_id in (select auth_household_ids())
          or t.driver_id = auth.uid()
          or exists (select 1 from trip_requests r where r.trip_id = t.id
                      and r.requester_household_id in (select auth_household_ids())))
$$;

revoke execute on function my_trip_display(uuid[]) from public, anon;
grant execute on function my_trip_display(uuid[]) to authenticated;
