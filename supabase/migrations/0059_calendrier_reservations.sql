-- 0059 — Lot 11 (étape 2) : le calendrier du foyer montre aussi qui
-- conduit ses enfants quand un conducteur extérieur a une place réservée
-- (prénom et cercle). Lecture seule, par une fonction qui choisit ses
-- colonnes : jamais de select direct sur trips côté cercle (interdit 9).
-- Rien de neuf n'est exposé : le prénom du conducteur et le cercle sont
-- déjà sur la fiche du trajet réservé. Idempotente.

create or replace function my_child_reservations(p_from timestamptz, p_to timestamptz)
returns table (
  request_id uuid,
  trip_id uuid,
  child_id uuid,
  scheduled_at timestamptz,
  direction trip_direction,
  driver_first_name text,
  hub_name text,
  pickup_label text,
  dropoff_label text
)
language sql stable security definer set search_path = public as $$
  select rq.id, t.id, rq.child_id,
         trip_time_for_user(t.id, auth.uid()),
         t.direction,
         (select first_name from users where id = t.driver_id),
         (select name from hubs where id = t.hub_id),
         p.pickup_label, p.dropoff_label
    from trip_requests rq
    join trips t on t.id = rq.trip_id
    left join lateral (
      select pp.pickup_label, pp.dropoff_label from trip_request_proposals pp
       where pp.request_id = rq.id and pp.rejected_at is null
       order by pp.version desc limit 1) p on true
   where rq.status = 'accepte'
     and t.status <> 'annule'
     and rq.requester_household_id in (select auth_household_ids())
     and t.household_id not in (select auth_household_ids())
     and t.scheduled_at >= p_from and t.scheduled_at < p_to
   order by t.scheduled_at
$$;
revoke execute on function my_child_reservations(timestamptz, timestamptz) from public, anon;
grant execute on function my_child_reservations(timestamptz, timestamptz) to authenticated;
