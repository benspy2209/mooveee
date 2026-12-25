-- 0042 — Document unique de Stéphane (23/12), étape 1, bug A1 et A2
--
-- A1. Modifier l'heure ou les jours d'une activité ajoutait une nouvelle
-- série sans retirer l'ancienne : la génération (src/lib/trips.ts) ne
-- fait qu'ajouter. Désormais, après chaque génération, le front appelle
-- reconcile_activity_trips avec la liste des occurrences attendues :
-- - un trajet futur hors de cette liste, sans autre famille, est retiré ;
--   son conducteur et sa publication passent au trajet du même jour et du
--   même sens à la nouvelle heure ;
-- - un trajet futur avec une autre famille n'est jamais modifié en
--   silence : il prend la nouvelle heure, le doublon est retiré, et chaque
--   demande en discussion ou réservée reçoit une proposition de
--   changement (nouvelle version). Tant que les deux familles ne l'ont
--   pas approuvée, la version précédente reste en vigueur ;
-- - un trajet futur avec une autre famille dont la date disparaît de la
--   série est conservé et compté « à traiter », comme stop_activity_series.
-- Les trajets passés, annulés ou déplacés à la main (moved_from) ne sont
-- jamais touchés.
--
-- A2. Supprimer une activité laissait ses trajets publiés et réservables
-- (activity_id on delete set null). delete_activity retire les trajets
-- futurs sans autre famille, annule ceux qui en ont une (la famille est
-- prévenue par le trigger d'annulation de 0031), puis supprime
-- l'activité. Avec p_dry_run, il compte seulement, pour prévenir avant.
--
-- Idempotente.

create or replace function reconcile_activity_trips(
  p_household uuid, p_expected jsonb, p_from timestamptz, p_until timestamptz)
returns table (retires integer, deplaces integer, propositions integer, a_traiter integer)
language plpgsql security definer set search_path = public as $$
declare
  t record;
  c trips%rowtype;
  r record;
  p trip_request_proposals%rowtype;
  v_delta interval;
  v_retires integer := 0;
  v_deplaces integer := 0;
  v_props integer := 0;
  v_a_traiter integer := 0;
begin
  if p_household is null or p_household not in (select auth_household_ids()) then
    raise exception 'Foyer introuvable.';
  end if;

  create temp table if not exists _attendus (
    activity_id uuid, direction trip_direction, scheduled_at timestamptz
  ) on commit drop;
  -- « where true » : PostgREST (safeupdate) refuse un DELETE sans WHERE.
  delete from _attendus where true;
  insert into _attendus
  select (e->>'activity_id')::uuid, (e->>'direction')::trip_direction,
         (e->>'scheduled_at')::timestamptz
    from jsonb_array_elements(coalesce(p_expected, '[]'::jsonb)) e;

  for t in
    select tr.* from trips tr
     where tr.household_id = p_household
       and tr.activity_id is not null
       and tr.status <> 'annule'
       and tr.moved_from is null
       and tr.scheduled_at > greatest(p_from, now())
       and tr.scheduled_at < p_until
       -- Seules les activités dont le front a calculé les occurrences.
       and tr.activity_id in (select activity_id from _attendus)
       and not exists (select 1 from _attendus a
                        where a.activity_id = tr.activity_id
                          and a.direction = tr.direction
                          and a.scheduled_at = tr.scheduled_at)
     order by tr.scheduled_at
  loop
    -- Le trajet attendu du même jour (Bruxelles) et du même sens.
    select tr2.* into c from trips tr2
      join _attendus a on a.activity_id = tr2.activity_id
                      and a.direction = tr2.direction
                      and a.scheduled_at = tr2.scheduled_at
     where tr2.activity_id = t.activity_id
       and tr2.direction = t.direction
       and tr2.id <> t.id
       and (tr2.scheduled_at at time zone 'Europe/Brussels')::date
           = (t.scheduled_at at time zone 'Europe/Brussels')::date
     limit 1;

    if not exists (select 1 from trip_requests q where q.trip_id = t.id
                   and q.status in ('en_attente', 'en_discussion', 'accepte')) then
      -- Aucune autre famille : on retire, en reportant ce qui avait été
      -- réglé (conducteur, places offertes, publication).
      if c.id is not null and c.driver_id is null and t.driver_id is not null then
        update trips set driver_id = t.driver_id, status = t.status, updated_at = now()
         where id = c.id;
      end if;
      if c.id is not null and t.published_to_hub and not c.published_to_hub then
        update trips set published_to_hub = true, seats_available = t.seats_available,
               seats_total = t.seats_total, meeting_point_id = t.meeting_point_id,
               -- departure_zone : colonne créée par 0046 (plpgsql la résout
               -- à l'exécution ; 0042 à 0048 s'appliquent ensemble).
               departure_zone = t.departure_zone,
               hub_id = t.hub_id, updated_at = now()
         where id = c.id;
      end if;
      delete from trips where id = t.id;
      v_retires := v_retires + 1;
      continue;
    end if;

    if c.id is null then
      -- La date n'existe plus dans la série et une famille est concernée.
      v_a_traiter := v_a_traiter + 1;
      continue;
    end if;

    -- Une famille est concernée : le trajet prend la nouvelle heure à la
    -- place du doublon, jamais en silence.
    if exists (select 1 from trip_requests q where q.trip_id = c.id) then
      v_a_traiter := v_a_traiter + 1;
      continue;
    end if;
    v_delta := c.scheduled_at - t.scheduled_at;
    delete from trips where id = c.id;
    update trips set scheduled_at = scheduled_at + v_delta, updated_at = now()
     where id = t.id;
    v_deplaces := v_deplaces + 1;

    for r in select q.* from trip_requests q where q.trip_id = t.id
              and q.status in ('en_attente', 'en_discussion', 'accepte') loop
      select pr.* into p from trip_request_proposals pr
       where pr.request_id = r.id order by pr.version desc limit 1;
      if r.status in ('en_discussion', 'accepte') and p.id is not null then
        perform propose_trip_request_terms(r.id, p.pickup_label,
          p.pickup_at + v_delta, p.dropoff_label, p.receiver_name, p.booster,
          p.emergency,
          'L’horaire de l’activité a changé : nouvelle heure à confirmer.',
          p.relay_label, p.relay_at + v_delta, p.relay_adult);
        v_props := v_props + 1;
      else
        -- Demande encore sans proposition : la famille est prévenue.
        perform notify(m.user_id, 'evenement_trajet', t.id, r.id,
          'L’horaire du trajet a changé',
          format('Le trajet du %s part désormais à une autre heure. Ouvrez la demande pour vérifier qu’il vous convient toujours.',
            brussels_label(t.scheduled_at)),
          format('horaire:%s:%s:%s', t.id, m.user_id, c.scheduled_at))
          from household_members m where m.household_id = r.requester_household_id;
      end if;
    end loop;
  end loop;

  -- Le lieu affiché suit l'activité sur les trajets futurs.
  update trips tr set
    destination_label = case when tr.direction = 'aller'
      then coalesce(a.location_label, a.label) else tr.destination_label end,
    origin_label = case when tr.direction = 'retour'
      then coalesce(a.location_label, a.label) else tr.origin_label end
    from activities a
   where a.id = tr.activity_id
     and tr.household_id = p_household
     and tr.scheduled_at > now()
     and tr.activity_id in (select activity_id from _attendus)
     and ((tr.direction = 'aller' and tr.destination_label is distinct from coalesce(a.location_label, a.label))
       or (tr.direction = 'retour' and tr.origin_label is distinct from coalesce(a.location_label, a.label)));

  return query select v_retires, v_deplaces, v_props, v_a_traiter;
end
$$;

revoke execute on function reconcile_activity_trips(uuid, jsonb, timestamptz, timestamptz) from public, anon;
grant execute on function reconcile_activity_trips(uuid, jsonb, timestamptz, timestamptz) to authenticated;

create or replace function delete_activity(p_activity uuid, p_dry_run boolean default false)
returns table (retires integer, annules integer)
language plpgsql security definer set search_path = public as $$
declare
  a activities%rowtype;
  v_retires integer;
  v_annules integer;
begin
  select * into a from activities where id = p_activity;
  if not found or a.household_id not in (select auth_household_ids()) then
    raise exception 'Activité introuvable.';
  end if;

  select count(*) filter (where not concernee), count(*) filter (where concernee)
    into v_retires, v_annules
    from (select exists (select 1 from trip_requests q where q.trip_id = t.id
                          and q.status in ('en_attente', 'en_discussion', 'accepte')) concernee
            from trips t
           where t.activity_id = p_activity and t.scheduled_at > now()
             and t.status <> 'annule') s;

  if p_dry_run then
    return query select v_retires, v_annules;
    return;
  end if;

  delete from trips t
   where t.activity_id = p_activity and t.scheduled_at > now()
     and not exists (select 1 from trip_requests q where q.trip_id = t.id
                     and q.status in ('en_attente', 'en_discussion', 'accepte'));

  -- L'annulation prévient les familles concernées (trigger de 0031).
  update trips set status = 'annule', published_to_hub = false, updated_at = now()
   where activity_id = p_activity and scheduled_at > now() and status <> 'annule';

  -- Les trajets futurs non publiés et les trajets passés restent dans
  -- l'historique, détachés de l'activité.
  update trips set published_to_hub = false
   where activity_id = p_activity and published_to_hub;

  delete from activities where id = p_activity;
  return query select v_retires, v_annules;
end
$$;

revoke execute on function delete_activity(uuid, boolean) from public, anon;
grant execute on function delete_activity(uuid, boolean) to authenticated;
