-- 0057 — Lot 7 (étape 2) : notifications à deux niveaux.
--
-- Dossier étape 2, lot 7 :
-- - « L'essentiel » (par défaut) : trajet réservé, enfant déposé, et tout
--   problème. « Tout suivre » : en plus, chaque étape du trajet ;
-- - les alertes de sécurité passent toujours : désistement, retard
--   annoncé, enfant absent, incident ;
-- - « Suivre ce trajet en direct » : « Tout suivre » pour un seul trajet.
-- Vérification : en « L'essentiel », un trajet sans incident produit deux
-- notifications (réservé, déposé), pas plus.
--
-- Le filtre est un trigger BEFORE INSERT sur notifications : il ne retient
-- que les étapes ordinaires du trajet (et le rappel « trajet bientôt »).
-- Le type d'étape est lu dans trip_events par la clé « evt:<id>:… », jamais
-- deviné à partir du titre. Idempotente.

alter table users add column if not exists niveau_notifications text not null default 'essentiel';
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'users_niveau_notifications_check') then
    alter table users add constraint users_niveau_notifications_check
      check (niveau_notifications in ('essentiel', 'tout'));
  end if;
end $$;

create or replace function changer_niveau_notifications(p_niveau text)
returns text language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then
    raise exception 'Connectez-vous d’abord.';
  end if;
  if p_niveau not in ('essentiel', 'tout') then
    raise exception 'Choisissez « L’essentiel » ou « Tout suivre ».';
  end if;
  update users set niveau_notifications = p_niveau where id = auth.uid();
  return p_niveau;
end $$;
revoke execute on function changer_niveau_notifications(text) from public, anon;
grant execute on function changer_niveau_notifications(text) to authenticated;

-- Trajets suivis en direct, par personne.
create table if not exists trip_follows (
  user_id    uuid not null references users(id) on delete cascade,
  trip_id    uuid not null references trips(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, trip_id)
);
alter table trip_follows enable row level security;
revoke all on trip_follows from anon;
grant select on trip_follows to authenticated;
drop policy if exists trip_follows_self_select on trip_follows;
create policy trip_follows_self_select on trip_follows for select
  using (user_id = auth.uid());
-- Écriture uniquement par suivre_trajet (participant vérifié).

create or replace function suivre_trajet(p_trip uuid, p_actif boolean)
returns boolean language plpgsql security definer set search_path = public as $$
begin
  if not is_trip_participant(p_trip) then
    raise exception 'Vous ne participez pas à ce trajet.';
  end if;
  if p_actif then
    insert into trip_follows (user_id, trip_id) values (auth.uid(), p_trip)
    on conflict do nothing;
  else
    delete from trip_follows where user_id = auth.uid() and trip_id = p_trip;
  end if;
  return p_actif;
end $$;
revoke execute on function suivre_trajet(uuid, boolean) from public, anon;
grant execute on function suivre_trajet(uuid, boolean) to authenticated;

-- Le filtre.
create or replace function notifications_niveau()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  v_event_kind text;
begin
  if new.kind not in ('evenement_trajet', 'trajet_bientot') then
    return new;
  end if;
  if new.kind = 'evenement_trajet' then
    if new.dedup_key is null or new.dedup_key not like 'evt:%' then
      return new;
    end if;
    begin
      select e.kind into v_event_kind from trip_events e
       where e.id = split_part(new.dedup_key, ':', 2)::uuid;
    exception when others then
      return new;
    end;
    -- Toujours : enfant déposé, alertes de sécurité et tout problème
    -- (appel tenté, correction). Seules les étapes ordinaires se taisent.
    if v_event_kind is null
       or v_event_kind not in ('arrive_rdv', 'prise_en_charge',
                               'remise_confirmee', 'arrivee_finale') then
      return new;
    end if;
  end if;
  if exists (select 1 from users where id = new.user_id and niveau_notifications = 'tout')
     or (new.trip_id is not null and exists (
           select 1 from trip_follows f where f.user_id = new.user_id and f.trip_id = new.trip_id)) then
    return new;
  end if;
  return null;  -- « L'essentiel » : étape ordinaire non notifiée.
end $$;
revoke execute on function notifications_niveau() from public, anon, authenticated;

drop trigger if exists trg_notifications_niveau on notifications;
create trigger trg_notifications_niveau
  before insert on notifications
  for each row execute function notifications_niveau();
