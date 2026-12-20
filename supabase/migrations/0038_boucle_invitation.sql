-- 0038 — Boucle d'invitation, étape 1 (note de Stéphane du 18/12/2026)
--
-- Quand personne dans le hub ne peut prendre un trajet, le parent peut
-- partager sa demande dans un groupe (WhatsApp de l'équipe, de la
-- classe…). Le message porte un lien UNIQUE par demande et par parent,
-- pour mesurer qui a fait venir qui.
--
-- Ce que le lien ne fait PAS (règles non négociables de la note) :
-- - il ne donne accès à rien : il transporte le code d'adhésion du hub,
--   et l'entrée passe par le Pacte puis la validation d'un responsable,
--   comme toute adhésion ;
-- - il ne contient ni prénom, ni âge, ni adresse, ni identifiant de
--   trajet lisible : un jeton aléatoire ;
-- - aucune page publique ne l'affiche (étape 4, page web D, non codée).
--
-- Choix provisoires en attendant les réponses de Stéphane à ses 5
-- questions : proposition immédiate quand aucun trajet ne correspond,
-- pas de page web, validation par les responsables du hub (règle
-- actuelle), AUCUNE récompense en Mooves (à faire valider dans la Note
-- d'arbitrage avant tout code).
--
-- Mesure : share_link_events n'a AUCUNE policy (table muette voulue,
-- comme opportunity_matches) : écrite seulement par les fonctions
-- ci-dessous, lue par l'opérateur en SQL. « Lien ouvert » n'est compté
-- que pour une personne connectée : le rôle anon n'exécute aucune
-- fonction (audit étape 12), on ne rouvre pas cette porte.
--
-- Idempotente.

create table if not exists share_links (
  id          uuid primary key default gen_random_uuid(),
  token       text not null unique
                default replace(gen_random_uuid()::text, '-', ''),
  hub_id      uuid not null references hubs(id) on delete cascade,
  trip_id     uuid references trips(id) on delete cascade,
  created_by  uuid not null references users(id) on delete cascade,
  channel     text check (channel in ('partage_natif', 'whatsapp', 'copie')),
  created_at  timestamptz not null default now(),
  expires_at  timestamptz not null
);
create index if not exists share_links_hub_idx on share_links (hub_id);

alter table share_links enable row level security;

-- Le parent voit ses propres liens. Aucune écriture directe : création
-- par create_share_link, qui vérifie le hub et le trajet.
drop policy if exists share_links_own_select on share_links;
create policy share_links_own_select on share_links for select
  using (created_by = auth.uid());

create table if not exists share_link_events (
  id          uuid primary key default gen_random_uuid(),
  link_id     uuid not null references share_links(id) on delete cascade,
  kind        text not null check (kind in (
                'partage_lance', 'lien_ouvert',
                'adhesion_demandee', 'adhesion_validee')),
  user_id     uuid references users(id) on delete cascade,
  created_at  timestamptz not null default now()
);
-- Un événement par personne et par lien : un double clic ou un lien
-- rouvert ne gonfle pas la mesure.
create unique index if not exists share_link_events_unique
  on share_link_events (link_id, kind, user_id);

alter table share_link_events enable row level security;

-- --- Création d'un lien ---------------------------------------------------
create or replace function create_share_link(
  p_hub uuid, p_trip uuid, p_channel text)
returns text language plpgsql security definer set search_path = public as $$
declare
  v_trip    trips%rowtype;
  v_expires timestamptz := now() + interval '7 days';
  v_link    share_links%rowtype;
begin
  if auth.uid() is null then
    raise exception 'Connexion requise.';
  end if;
  if p_hub not in (select auth_hub_ids()) then
    raise exception 'Vous devez être membre validé de ce hub.';
  end if;
  if p_channel is not null
     and p_channel not in ('partage_natif', 'whatsapp', 'copie') then
    raise exception 'Canal inconnu.';
  end if;

  if p_trip is not null then
    select * into v_trip from trips where id = p_trip;
    if not found or v_trip.household_id not in (select auth_household_ids()) then
      raise exception 'Ce trajet n’appartient pas à votre foyer.';
    end if;
    if v_trip.scheduled_at <= now() then
      raise exception 'Ce trajet est déjà passé.';
    end if;
    -- Le lien expire quand la demande est passée, au plus tard à 7 jours.
    v_expires := least(v_expires, v_trip.scheduled_at);
  end if;

  insert into share_links (hub_id, trip_id, created_by, channel, expires_at)
  values (p_hub, p_trip, auth.uid(), p_channel, v_expires)
  returning * into v_link;

  insert into share_link_events (link_id, kind, user_id)
  values (v_link.id, 'partage_lance', auth.uid())
  on conflict do nothing;

  return v_link.token;
end $$;

revoke execute on function create_share_link(uuid, uuid, text) from public, anon;
grant execute on function create_share_link(uuid, uuid, text) to authenticated;

-- --- Événements côté personne invitée --------------------------------------
-- Lien périmé ou inconnu : rien n'est enregistré, sans erreur (l'adhésion
-- elle-même ne doit jamais échouer à cause de la mesure).
create or replace function record_share_link_event(p_token text, p_kind text)
returns void language plpgsql security definer set search_path = public as $$
declare
  v_link share_links%rowtype;
begin
  if auth.uid() is null then
    return;
  end if;
  if p_kind not in ('lien_ouvert', 'adhesion_demandee') then
    raise exception 'Événement non autorisé.';
  end if;
  select * into v_link from share_links
   where token = p_token and expires_at > now();
  if not found or v_link.created_by = auth.uid() then
    return;
  end if;
  insert into share_link_events (link_id, kind, user_id)
  values (v_link.id, p_kind, auth.uid())
  on conflict do nothing;
end $$;

revoke execute on function record_share_link_event(text, text) from public, anon;
grant execute on function record_share_link_event(text, text) to authenticated;

-- --- Validation par le responsable : un fait de la base ---------------------
create or replace function share_link_on_member_validated()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if old.validated_at is null and new.validated_at is not null then
    insert into share_link_events (link_id, kind, user_id)
    select e.link_id, 'adhesion_validee', new.user_id
      from share_link_events e
      join share_links l on l.id = e.link_id
     where e.kind = 'adhesion_demandee'
       and e.user_id = new.user_id
       and l.hub_id = new.hub_id
    on conflict do nothing;
  end if;
  return new;
end $$;

revoke execute on function share_link_on_member_validated() from public, anon, authenticated;

drop trigger if exists trg_share_link_member_validated on hub_members;
create trigger trg_share_link_member_validated
  after update of validated_at on hub_members
  for each row execute function share_link_on_member_validated();

grant select on share_links to authenticated;
