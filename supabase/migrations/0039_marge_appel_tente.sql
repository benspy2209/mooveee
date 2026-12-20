-- 0039 — Deck V3, planches 56 et 91 (comparaison docs/15)
--
-- 56 : un retard annoncé se compare à la marge d'arrivée de l'activité
--      (« dans la marge » ou « hors marge, décidez »). La fiche du jour
--      ne portait pas cette marge : trip_arrival_margin la donne aux seuls
--      participants du trajet. Une marge n'est pas une donnée sensible,
--      mais l'activité reste illisible pour les autres foyers (RLS).
-- 91 : sans compter sur les notifications, l'adulte note qu'il a tenté
--      d'appeler. Résultat en LISTE FERMÉE (aucun texte libre, même règle
--      que le motif d'absence en 0037), journal en ajout seul, les autres
--      participants sont prévenus.
--
-- declare_trip_event (0035) n'est pas modifiée : son libellé par défaut
-- (« Correction du journal ») ne convient pas à ce nouvel événement,
-- d'où une fonction dédiée.
--
-- Idempotente.

alter table trip_events drop constraint if exists trip_events_kind_check;
alter table trip_events add constraint trip_events_kind_check check (kind in (
  'arrive_rdv', 'prise_en_charge', 'remise_declaree',
  'remise_confirmee', 'arrivee_finale', 'retard', 'absence',
  'incident', 'correction', 'appel_tente'));

alter table trip_events drop constraint if exists trip_events_appel_resultat;
alter table trip_events add constraint trip_events_appel_resultat
  check (kind <> 'appel_tente' or note in (
    'Pas de réponse', 'Message laissé', 'Personne jointe'
  )) not valid;

-- --- Marge d'arrivée de l'activité ----------------------------------------------
create or replace function trip_arrival_margin(p_trip uuid)
returns integer language plpgsql stable security definer set search_path = public as $$
declare
  v_marge integer;
begin
  if not is_trip_participant(p_trip) then
    raise exception 'Vous ne participez pas à ce trajet.';
  end if;
  select a.arrival_margin_min into v_marge
    from trips t join activities a on a.id = t.activity_id
   where t.id = p_trip;
  -- null : marge non renseignée, l'écran applique son défaut affiché.
  return v_marge;
end $$;

revoke execute on function trip_arrival_margin(uuid) from public, anon;
grant execute on function trip_arrival_margin(uuid) to authenticated;

-- --- Appel tenté ------------------------------------------------------------------
create or replace function note_call_attempt(p_trip uuid, p_result text)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  t trips%rowtype;
  v_id uuid;
  v_prenom text;
  m record;
begin
  if not is_trip_participant(p_trip) then
    raise exception 'Vous ne participez pas à ce trajet.';
  end if;
  if p_result not in ('Pas de réponse', 'Message laissé', 'Personne jointe') then
    raise exception 'Choisissez le résultat de l’appel.';
  end if;
  select * into t from trips where id = p_trip;

  insert into trip_events (trip_id, kind, actor_id, note)
  values (p_trip, 'appel_tente', auth.uid(), p_result)
  returning id into v_id;

  select first_name into v_prenom from users where id = auth.uid();
  for m in
    select distinct hm.user_id from household_members hm
    where hm.household_id in (select trip_participant_households(p_trip))
      and hm.user_id <> auth.uid()
  loop
    perform notify(m.user_id, 'evenement_trajet', p_trip, null,
      'Appel tenté',
      format('%s a tenté d’appeler (%s), trajet %s du %s.',
        coalesce(v_prenom, 'Un adulte'), lower(p_result),
        case when t.direction = 'aller' then 'aller' else 'retour' end,
        brussels_label(t.scheduled_at)),
      format('evt:%s:%s', v_id, m.user_id));
  end loop;
  return v_id;
end $$;

revoke execute on function note_call_attempt(uuid, text) from public, anon;
grant execute on function note_call_attempt(uuid, text) to authenticated;
