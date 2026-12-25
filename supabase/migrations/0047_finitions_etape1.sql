-- 0047 — Document unique de Stéphane (23/12), étape 1, finitions D
--
-- Échéance différente d'une minute selon l'écran (10:17 et 10:18) :
-- ouvrir la discussion recalculait « maintenant + 30 min » une minute
-- plus tard. L'échéance n'est plus jamais avancée : elle passe à
-- « départ − 2 h » si c'est plus tard, sinon elle garde sa valeur, et ne
-- dépasse jamais le départ (0043).
--
-- Idempotente.

create or replace function open_trip_request_discussion(p_request uuid)
returns void language plpgsql security definer set search_path = public as $$
declare
  req trip_requests%rowtype;
  v_trip timestamptz;
begin
  if trip_request_driver_household(p_request) not in (select auth_household_ids()) then
    raise exception 'Seul le foyer conducteur peut ouvrir la discussion.';
  end if;
  select * into req from trip_requests where id = p_request for update;
  if req.status <> 'en_attente' then
    raise exception 'Cette demande a déjà reçu une réponse.';
  end if;
  if req.expires_at < now() then
    raise exception 'Cette demande a expiré.';
  end if;
  select scheduled_at into v_trip from trips where id = req.trip_id;
  if v_trip <= now() then
    raise exception 'Ce trajet est déjà parti.';
  end if;
  update trip_requests
     set status = 'en_discussion', responded_at = now(),
         expires_at = least(greatest(req.expires_at, v_trip - interval '2 hours'), v_trip)
   where id = p_request;
end
$$;

revoke execute on function open_trip_request_discussion(uuid) from public, anon;
grant execute on function open_trip_request_discussion(uuid) to authenticated;
