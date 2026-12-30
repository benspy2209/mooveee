-- 0074 — Fiche du trajet complète (supplément du 29/12, point 2).
-- trip_day_sheet_base (dernière version : 0058) gagne trois informations :
-- - les coordonnées du point PUBLIC de rendez-vous, pour « Itinéraire » ;
-- - le lien vers le trajet du conducteur quand un parent a accepté
--   quelqu'un par « Trouver quelqu'un » (0070) ;
-- - « Appeler » : le téléphone, SEULEMENT entre les familles d'un trajet
--   confirmé (comme la carte du conducteur, 0058). Jamais d'adresse.
-- La vérification d'appartenance au trajet (is_trip_participant) reste la
-- première instruction. Aucune instruction destructive. Idempotente.

create or replace function trip_day_sheet_base(p_trip uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  t trips%rowtype;
  v_driver boolean;
  v_reserve boolean;
  v_jour_j boolean;
  r jsonb;
begin
  if not is_trip_participant(p_trip) then
    raise exception 'Vous ne participez pas à ce trajet.';
  end if;
  select * into t from trips where id = p_trip;
  v_driver := t.household_id in (select auth_household_ids());
  -- Lot 8 : la carte du conducteur n'est visible qu'après la réservation.
  v_reserve := v_driver or exists (
    select 1 from trip_requests rq
     where rq.trip_id = t.id and rq.status = 'accepte'
       and rq.requester_household_id in (select auth_household_ids()));
  -- Le mot de passe de famille n'est montré au conducteur que le jour J.
  v_jour_j := (t.scheduled_at at time zone 'Europe/Brussels')::date
              = (now() at time zone 'Europe/Brussels')::date;

  select jsonb_build_object(
    'id', t.id,
    'direction', t.direction,
    'status', t.status,
    'scheduled_at', t.scheduled_at,
    'origin_label', t.origin_label,
    'destination_label', t.destination_label,
    'meeting_point', (select label from meeting_points where id = t.meeting_point_id),
    -- 0074 : coordonnées du point PUBLIC de rendez-vous (bouton « Itinéraire »).
    'meeting_point_lat', (select lat from meeting_points where id = t.meeting_point_id),
    'meeting_point_lng', (select lng from meeting_points where id = t.meeting_point_id),
    -- 0074 : trajet du parent couvert par le trajet d'un conducteur (0070).
    'covered_by_trip_id', case when v_driver then t.covered_by_trip_id end,
    -- 0074 : « Appeler », seulement entre les familles d'un trajet confirmé
    -- (supplément du 29/12, point 2). Le conducteur voit les adultes des
    -- foyers dont l'enfant est à bord ; la famille voit le conducteur.
    'contacts', case when v_reserve and t.status <> 'annule' and t.driver_id is not null then (
      case when v_driver then coalesce((
        select jsonb_agg(jsonb_build_object('first_name', u.first_name, 'phone', u.phone, 'role', 'parent')
                         order by u.first_name)
          from (select distinct rq.requester_household_id from trip_requests rq
                 where rq.trip_id = t.id and rq.status = 'accepte') hh
          join household_members m on m.household_id = hh.requester_household_id
          join users u on u.id = m.user_id
         where nullif(trim(coalesce(u.phone, '')), '') is not null), '[]'::jsonb)
      else coalesce((
        select jsonb_agg(jsonb_build_object('first_name', u.first_name, 'phone', u.phone, 'role', 'conducteur'))
          from users u
         where u.id = t.driver_id and nullif(trim(coalesce(u.phone, '')), '') is not null), '[]'::jsonb)
      end) else '[]'::jsonb end,
    'driver_first_name', (select first_name from users where id = t.driver_id),
    'i_am_driver', t.driver_id = auth.uid(),
    'driver_household', v_driver,
    'driver_card', case when v_reserve and t.driver_id is not null then (
      select jsonb_build_object(
        'car_model', dp.car_model,
        'car_color', dp.car_color,
        'plate', case when dp.share_plate then dp.plate end,
        'photo_path', dp.photo_path)
        from driver_profiles dp where dp.user_id = t.driver_id) end,
    'children', coalesce((
      select jsonb_agg(jsonb_build_object(
        'child_id', c.id,
        'first_name', case when v_driver or c.household_id in (select auth_household_ids())
                           then c.first_name end,
        'mine', c.household_id in (select auth_household_ids()),
        'booster', c.booster_seat,
        'custody', trip_child_custody(t.id, c.id)) order by c.created_at)
      from trip_children tc join children c on c.id = tc.child_id
      where tc.trip_id = t.id), '[]'::jsonb),
    'agreements', coalesce((
      select jsonb_agg(jsonb_build_object(
        'request_id', rq.id,
        'version', p.version,
        'pickup_label', p.pickup_label,
        'pickup_at', p.pickup_at,
        'dropoff_label', p.dropoff_label,
        'receiver_name', p.receiver_name,
        'dropoff_mode', p.dropoff_mode,
        'child_id', rq.child_id,
        'booster', p.booster,
        'emergency', p.emergency,
        'note', p.note,
        'relay_label', p.relay_label,
        'relay_at', p.relay_at,
        'relay_adult', p.relay_adult,
        'family_password', case when v_driver and v_jour_j then (
          select hp.word from household_passwords hp
           where hp.household_id = rq.requester_household_id) end))
      from trip_requests rq
      join lateral (
        select pp.* from trip_request_proposals pp
        where pp.request_id = rq.id and pp.rejected_at is null
          and (select count(*) from trip_request_approvals a where a.proposal_id = pp.id) >= 2
        order by pp.version desc limit 1) p on true
      where rq.trip_id = t.id and rq.status = 'accepte'
        and is_trip_request_participant(rq.id)), '[]'::jsonb),
    'events', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', e.id,
        'kind', e.kind,
        'child_id', e.child_id,
        'actor_first_name', u.first_name,
        'occurred_at', e.occurred_at,
        'eta', e.eta,
        'note', e.note,
        'corrects', e.corrects,
        'active', trip_event_active(e.id)) order by e.occurred_at, e.created_at)
      from trip_events e left join users u on u.id = e.actor_id
      where e.trip_id = t.id), '[]'::jsonb)
  ) into r;
  return r;
end
$function$;

revoke execute on function trip_day_sheet_base(uuid) from public, anon, authenticated;
