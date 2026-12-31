-- 0077 (30/12/2026) : retour complet de Stéphane, côté accueil.
-- D1/E3 : détails d'une demande pour le macaron du conducteur. Seulement
--         des points PUBLICS (point de rendez-vous du cercle, lieu de
--         l'activité), jamais le départ de la famille ni son domicile ;
--         des faits sur le lien entre les deux foyers (retour demandé,
--         nombre de trajets déjà faits ensemble). Aucun prénom d'enfant.
-- E3/G5 : préférences de rappel du parent (fréquence des suggestions,
--         invitations : dernier rappel, « Ne plus proposer ») et « Pas
--         cette fois » sur une demande, qui ne prévient personne.
-- G2 : « Relancer le cercle » quand personne ne répond, au plus une
--      fois toutes les 12 heures.

-- --- Préférences de rappel (une ligne par parent) --------------------------
create table if not exists user_prompts (
  user_id uuid primary key references users(id) on delete cascade,
  suggestion_frequency text not null default 'semaine'
    check (suggestion_frequency in ('jour', 'semaine', 'jamais')),
  suggestion_last_at timestamptz,
  invite_last_at timestamptz,
  invite_never boolean not null default false,
  updated_at timestamptz not null default now()
);
alter table user_prompts enable row level security;
drop policy if exists user_prompts_self_select on user_prompts;
create policy user_prompts_self_select on user_prompts for select to authenticated
  using (user_id = auth.uid());
drop policy if exists user_prompts_self_insert on user_prompts;
create policy user_prompts_self_insert on user_prompts for insert to authenticated
  with check (user_id = auth.uid());
drop policy if exists user_prompts_self_update on user_prompts;
create policy user_prompts_self_update on user_prompts for update to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());
grant select, insert, update on user_prompts to authenticated;
revoke all on user_prompts from anon;

-- --- « Pas cette fois » : personnel, ne prévient personne ------------------
create table if not exists need_dismissals (
  user_id uuid not null references users(id) on delete cascade,
  need_id uuid not null references trip_needs(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, need_id)
);
alter table need_dismissals enable row level security;
drop policy if exists need_dismissals_self_select on need_dismissals;
create policy need_dismissals_self_select on need_dismissals for select to authenticated
  using (user_id = auth.uid());
drop policy if exists need_dismissals_self_insert on need_dismissals;
create policy need_dismissals_self_insert on need_dismissals for insert to authenticated
  with check (user_id = auth.uid());
drop policy if exists need_dismissals_self_delete on need_dismissals;
create policy need_dismissals_self_delete on need_dismissals for delete to authenticated
  using (user_id = auth.uid());
grant select, insert, delete on need_dismissals to authenticated;
revoke all on need_dismissals from anon;

-- --- Détails d'une demande pour le macaron ----------------------------------
-- Mêmes demandes que needs_for_me (0070), mêmes filtres. Points publics
-- seulement : le point de rendez-vous du cercle (meeting_points) ou, à
-- défaut, le lieu de l'activité (arrivée à l'aller, départ au retour).
create or replace function needs_for_me_details()
returns table (
  need_id uuid,
  rdv_lat double precision,
  rdv_lng double precision,
  activity_lat double precision,
  activity_lng double precision,
  return_requested boolean,
  trips_together int
)
language sql stable security definer set search_path = public as $$
  select n.id,
         coalesce(mp.lat, act.lat)::double precision,
         coalesce(mp.lng, act.lng)::double precision,
         act.lat::double precision,
         act.lng::double precision,
         exists (
           select 1 from trip_needs n2 join trips t2 on t2.id = n2.trip_id
            where n2.household_id = n.household_id
              and n2.id <> n.id
              and n2.status in ('recherche', 'trouve')
              and t2.activity_id is not distinct from t.activity_id
              and t2.direction <> t.direction
              and (t2.scheduled_at at time zone 'Europe/Brussels')::date
                  = (t.scheduled_at at time zone 'Europe/Brussels')::date),
         (select count(*)::int
            from trip_needs n3
            join trip_need_offers o3 on o3.id = n3.accepted_offer_id
           where n3.status = 'confirme'
             and ((n3.household_id = n.household_id and o3.driver_household_id = mine.household_id)
               or (n3.household_id = mine.household_id and o3.driver_household_id = n.household_id)))
    from trip_needs n
    join trips t on t.id = n.trip_id
    left join meeting_points mp on mp.id = t.meeting_point_id and mp.statut = 'valide'
    left join activities a on a.id = t.activity_id
    -- Le lieu de l'activité (public) : coordonnées du trajet côté activité,
    -- sinon le lieu de l'annuaire du trajet, sinon celui de l'activité.
    cross join lateral (
      select coalesce(case when t.direction = 'aller' then t.destination_lat else t.origin_lat end, pl.lat, pa.lat) as lat,
             coalesce(case when t.direction = 'aller' then t.destination_lng else t.origin_lng end, pl.lng, pa.lng) as lng
        from (select 1) x
        left join places pl on pl.id = case when t.direction = 'aller' then t.destination_place_id else t.origin_place_id end
                           and pl.visibility = 'public'
        left join places pa on pa.id = a.place_id and pa.visibility = 'public'
    ) act
    cross join lateral (
      select m.household_id from household_members m
       where m.user_id = auth.uid() order by m.joined_at limit 1
    ) mine
   where auth.uid() is not null
     and n.status in ('recherche', 'trouve')
     and t.scheduled_at > now()
     and t.status <> 'annule'
     and n.household_id <> mine.household_id
     and households_common_hub(n.household_id, mine.household_id) is not null
     and not households_blocked(n.household_id, mine.household_id)
$$;
revoke execute on function needs_for_me_details() from public, anon;
grant execute on function needs_for_me_details() to authenticated;

-- --- G2 : relancer le cercle -------------------------------------------------
alter table trip_needs add column if not exists relance_at timestamptz;

create or replace function relancer_need(p_trip uuid)
returns int
language plpgsql security definer set search_path = public as $$
declare
  n trip_needs%rowtype;
  t trips%rowtype;
  v_sens text;
  v_lieu text;
  v_nb int;
  v_envois int := 0;
  u record;
begin
  if auth.uid() is null then
    raise exception 'Connexion requise';
  end if;
  select * into n from trip_needs where trip_id = p_trip for update;
  if n.id is null or n.household_id not in (select auth_household_ids()) then
    raise exception 'Recherche introuvable';
  end if;
  if n.status <> 'recherche' then
    raise exception 'Cette recherche a déjà une réponse';
  end if;
  if n.relance_at is not null and n.relance_at > now() - interval '12 hours' then
    raise exception 'Le cercle a déjà été relancé il y a moins de 12 heures';
  end if;
  select * into t from trips where id = n.trip_id;
  if t.scheduled_at <= now() or t.status = 'annule' then
    raise exception 'Ce trajet est passé';
  end if;

  update trip_needs set relance_at = now() where id = n.id;

  v_sens := case when t.direction = 'aller' then 'l’aller' else 'le retour' end;
  v_lieu := coalesce(nullif(trim(trip_public_place(t.id)), ''), 'l’activité');
  select count(*) into v_nb from trip_children where trip_id = t.id;

  -- Les familles des cercles qui n'ont ni répondu ni dit « Pas cette fois ».
  for u in
    select distinct hm.user_id, h.name as hub_name
      from hub_members hm
      join hubs h on h.id = hm.hub_id
     where hm.validated_at is not null
       and hm.hub_id in (select hm2.hub_id from hub_members hm2
                           join household_members m2 on m2.user_id = hm2.user_id
                          where m2.household_id = n.household_id and hm2.validated_at is not null)
       and hm.user_id not in (select user_id from household_members where household_id = n.household_id)
       and not exists (select 1 from household_members mb
                        where mb.user_id = hm.user_id
                          and households_blocked(mb.household_id, n.household_id))
       and not exists (select 1 from trip_need_offers o join household_members mo
                         on mo.household_id = o.driver_household_id
                        where o.need_id = n.id and mo.user_id = hm.user_id)
       and not exists (select 1 from need_dismissals d
                        where d.need_id = n.id and d.user_id = hm.user_id)
  loop
    perform notify(u.user_id, 'besoin_cercle', null, null,
      'Toujours personne pour ce trajet',
      format('Une famille du cercle %s cherche toujours quelqu’un pour %s du %s, %s, %s enfant%s. Répondez dans Mooveee : rien n’est confirmé sans le parent.',
        u.hub_name, v_sens, brussels_label(t.scheduled_at), v_lieu,
        v_nb, case when v_nb > 1 then 's' else '' end),
      format('relance:%s:%s:%s', n.id, u.user_id, extract(epoch from now())::bigint));
    v_envois := v_envois + 1;
  end loop;
  return v_envois;
end $$;
revoke execute on function relancer_need(uuid) from public, anon;
grant execute on function relancer_need(uuid) to authenticated;
