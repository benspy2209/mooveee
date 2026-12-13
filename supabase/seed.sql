-- =====================================================================
-- Jeu de données FICTIVES pour la démonstration (porteur, 03/11/2026) :
-- deux clubs, dix familles par club, deux familles inscrites dans les
-- deux clubs, des offres et des demandes pour comprendre l'intérêt.
--
-- BASE LOCALE OU PROJET DE DÉMO UNIQUEMENT. Jamais en production :
-- `supabase start` / `supabase db reset` l'appliquent à la base locale.
-- Aucune personne réelle : prénoms inventés, e-mails en .test,
-- adresses = lieux publics fictifs.
--
-- Connexion locale : demo01@mooveee.test … demo18@mooveee.test,
-- mot de passe « demo-mooveee » (base locale seulement).
-- Responsables : demo01 (Tennis des Étangs), demo11 (Hockey du Lac).
-- =====================================================================

do $seed$
declare
  pw text := crypt('demo-mooveee', gen_salt('bf'));
  prenoms_parents text[] := array[
    'Claire','Thomas','Sophie','Nicolas','Julie','Antoine','Camille',
    'Pierre','Laura','Maxime','Élodie','Julien','Sarah','Olivier',
    'Marie','François','Anne','Guillaume'];
  noms text[] := array[
    'Lambert','Dubois','Peeters','Martin','Janssens','Leroy','Dupont',
    'Maes','Simon','Laurent','Renard','Hermans','Lefèvre','Wouters',
    'Mertens','Lemaire','Claes','Michel'];
  prenoms_enfants text[] := array[
    'Léo','Emma','Louis','Alice','Noah','Olivia','Arthur','Louise',
    'Jules','Lina','Adam','Mila','Victor','Zoé','Gabriel','Nina',
    'Hugo','Rose','Lucas','Elsa','Sacha','Jade','Nathan','Léa'];
  u uuid; h uuid; c uuid; c2 uuid; a uuid;
  hub_tennis uuid := gen_random_uuid();
  hub_hockey uuid := gen_random_uuid();
  mp_tennis uuid := gen_random_uuid();
  mp_hockey uuid := gen_random_uuid();
  place_tennis uuid := gen_random_uuid();
  place_hockey uuid := gen_random_uuid();
  users_ids uuid[] := '{}';
  households_ids uuid[] := '{}';
  enfants_ids uuid[] := '{}';
  i int; k int; semaine int;
  hub uuid; club_label text; club_lat numeric; club_lng numeric;
  mp uuid; jour_semaine int; heure int;
  lundi timestamptz;
  t_aller uuid; t_retour uuid; t uuid;
  conduit boolean; publie boolean;
  req uuid;
begin
  -- Lundi de la semaine en cours, minuit bruxellois.
  lundi := (date_trunc('week', now() at time zone 'Europe/Brussels'))
           at time zone 'Europe/Brussels';

  -- --- 18 parents (comptes de connexion locaux) ----------------------
  for i in 1..18 loop
    u := gen_random_uuid();
    insert into auth.users (
      instance_id, id, aud, role, email, encrypted_password,
      email_confirmed_at, raw_app_meta_data, raw_user_meta_data,
      created_at, updated_at, confirmation_token, recovery_token,
      email_change_token_new, email_change)
    values (
      '00000000-0000-0000-0000-000000000000', u, 'authenticated',
      'authenticated', format('demo%s@mooveee.test', lpad(i::text, 2, '0')),
      pw, now(), '{"provider":"email","providers":["email"]}', '{}',
      now(), now(), '', '', '', '');
    insert into auth.identities (
      provider_id, user_id, identity_data, provider, created_at, updated_at)
    values (
      u::text, u,
      jsonb_build_object('sub', u::text,
        'email', format('demo%s@mooveee.test', lpad(i::text, 2, '0'))),
      'email', now(), now());

    insert into public.users (id, first_name, last_name, locale)
    values (u, prenoms_parents[i], noms[i], 'fr');

    h := gen_random_uuid();
    insert into households (id, name, created_by)
    values (h, 'Famille ' || noms[i], u);
    insert into household_members (household_id, user_id, role, is_admin)
    values (h, u, 'parent', true);

    users_ids := users_ids || u;
    households_ids := households_ids || h;
  end loop;

  -- --- demo19 : le deuxième adulte de la famille Lambert (foyer 1) -----
  -- Compte créé, profil rempli, pas encore de foyer : il a reçu un lien
  -- d'invitation (planche 3). Lien local :
  --   http://localhost:3000/invitation-foyer?t=demoinvitationfoyer
  u := gen_random_uuid();
  insert into auth.users (
    instance_id, id, aud, role, email, encrypted_password,
    email_confirmed_at, raw_app_meta_data, raw_user_meta_data,
    created_at, updated_at, confirmation_token, recovery_token,
    email_change_token_new, email_change)
  values (
    '00000000-0000-0000-0000-000000000000', u, 'authenticated',
    'authenticated', 'demo19@mooveee.test', pw, now(),
    '{"provider":"email","providers":["email"]}', '{}',
    now(), now(), '', '', '', '');
  insert into auth.identities (provider_id, user_id, identity_data, provider, created_at, updated_at)
  values (u::text, u, jsonb_build_object('sub', u::text, 'email', 'demo19@mooveee.test'),
          'email', now(), now());
  insert into public.users (id, first_name, last_name, locale)
  values (u, 'Marc', 'Lambert', 'fr');
  insert into household_invitations (household_id, email, role, invited_by, token)
  values (households_ids[1], 'demo19@mooveee.test', 'parent', users_ids[1], 'demoinvitationfoyer');

  -- --- Enfants : un ou deux par foyer ----------------------------------
  k := 1;
  for i in 1..18 loop
    c := gen_random_uuid();
    insert into children (id, household_id, first_name, birth_year, booster_seat)
    values (c, households_ids[i], prenoms_enfants[k], 2014 + (i % 5), i % 4 = 0);
    enfants_ids := enfants_ids || c;
    k := k + 1;
    if i % 3 = 0 and k <= 24 then
      c2 := gen_random_uuid();
      insert into children (id, household_id, first_name, birth_year)
      values (c2, households_ids[i], prenoms_enfants[k], 2016 + (i % 3));
      k := k + 1;
    end if;
  end loop;

  -- --- Deux clubs (lieux publics fictifs) ------------------------------
  insert into places (id, label, lat, lng, postal_code, municipality, created_by)
  values
    (place_tennis, 'Tennis Club des Étangs, entrée principale', 50.7180, 4.3990, '1410', 'Waterloo', users_ids[1]),
    (place_hockey, 'Hockey Club du Lac, accueil', 50.7270, 4.4210, '1410', 'Waterloo', users_ids[11]);

  insert into hubs (id, name, kind, join_code, place_label, place_lat, place_lng, municipality, owner_id)
  values
    (hub_tennis, 'Tennis Club des Étangs', 'club', 'DEMOTENNIS', 'Tennis Club des Étangs, entrée principale', 50.7180, 4.3990, 'Waterloo', users_ids[1]),
    (hub_hockey, 'Hockey Club du Lac', 'club', 'DEMOHOCKEY', 'Hockey Club du Lac, accueil', 50.7270, 4.4210, 'Waterloo', users_ids[11]);

  insert into meeting_points (id, hub_id, label, description, is_default)
  values
    (mp_tennis, hub_tennis, 'Parking du club, côté entrée', 'Devant le panneau d’affichage, à côté du local à vélos.', true),
    (mp_hockey, hub_hockey, 'Accueil du club-house', 'Sous l’auvent, face au terrain 1.', true);

  -- Membres : foyers 1 à 10 au tennis, 9 à 18 au hockey (9 et 10 dans
  -- les deux clubs). Tous validés, pacte accepté.
  for i in 1..18 loop
    if i <= 10 then
      insert into hub_members (hub_id, user_id, household_id, is_admin, validated_at)
      values (hub_tennis, users_ids[i], households_ids[i], i = 1, now());
      insert into hub_pact_acceptances (hub_id, user_id, pact_version)
      values (hub_tennis, users_ids[i], 'v1');
    end if;
    if i >= 9 then
      insert into hub_members (hub_id, user_id, household_id, is_admin, validated_at)
      values (hub_hockey, users_ids[i], households_ids[i], i = 11, now());
      insert into hub_pact_acceptances (hub_id, user_id, pact_version)
      values (hub_hockey, users_ids[i], 'v1');
    end if;
  end loop;

  -- --- Activités et trajets sur trois semaines -------------------------
  -- Chaque premier enfant a une activité hebdomadaire au club de son
  -- foyer : mercredi après-midi au tennis, samedi matin au hockey.
  for i in 1..18 loop
    if i <= 10 then
      hub := hub_tennis; club_label := 'Tennis Club des Étangs, entrée principale';
      club_lat := 50.7180; club_lng := 4.3990; mp := mp_tennis;
      jour_semaine := 2; heure := 14 + (i % 3);
    else
      hub := hub_hockey; club_label := 'Hockey Club du Lac, accueil';
      club_lat := 50.7270; club_lng := 4.4210; mp := mp_hockey;
      jour_semaine := 5; heure := 9 + (i % 3);
    end if;

    select id into c from children where household_id = households_ids[i]
      order by created_at limit 1;
    a := gen_random_uuid();
    insert into activities (id, child_id, household_id, hub_id, label,
      location_label, lat, lng, rrule, starts_at, ends_at, place_id,
      arrival_margin_min, departure_delay_min, travel_minutes)
    values (a, c, households_ids[i], hub,
      case when hub = hub_tennis then 'Tennis' else 'Hockey' end,
      club_label, club_lat, club_lng,
      case when hub = hub_tennis then 'FREQ=WEEKLY;BYDAY=WE' else 'FREQ=WEEKLY;BYDAY=SA' end,
      lundi + make_interval(days => jour_semaine, hours => heure),
      lundi + make_interval(days => jour_semaine, hours => heure + 1, mins => 30),
      case when hub = hub_tennis then place_tennis else place_hockey end,
      10, 5, 15);

    for semaine in 0..2 loop
      -- Une famille sur deux conduit, et une sur trois publie ses places.
      conduit := (i + semaine) % 2 = 0;
      publie := conduit and (i + semaine) % 3 <> 0;

      t_aller := gen_random_uuid();
      t_retour := gen_random_uuid();
      insert into trips (id, household_id, activity_id, hub_id, direction,
        status, driver_id, scheduled_at, origin_label, destination_label,
        destination_lat, destination_lng, destination_place_id,
        meeting_point_id, seats_total, seats_available, published_to_hub,
        has_children)
      values
        (t_aller, households_ids[i], a, hub, 'aller',
         case when publie then 'couvert_ouvert' when conduit then 'couvert' else 'non_couvert' end::trip_status,
         case when conduit then users_ids[i] end,
         lundi + make_interval(days => jour_semaine + 7 * semaine, hours => heure, mins => -25),
         'Domicile', club_label, club_lat, club_lng,
         case when hub = hub_tennis then place_tennis else place_hockey end,
         case when publie then mp end,
         case when publie then 3 end, case when publie then 2 + (i % 2) end,
         publie, true),
        (t_retour, households_ids[i], a, hub, 'retour',
         case when (i + semaine) % 4 = 0 then 'couvert' else 'non_couvert' end::trip_status,
         case when (i + semaine) % 4 = 0 then users_ids[i] end,
         lundi + make_interval(days => jour_semaine + 7 * semaine, hours => heure + 1, mins => 35),
         club_label, 'Domicile', null, null, null, null, null, null, false, true);
      update trips set linked_trip_id = t_retour where id = t_aller;
      update trips set linked_trip_id = t_aller where id = t_retour;
      insert into trip_children (trip_id, child_id) values (t_aller, c), (t_retour, c);
    end loop;
  end loop;

  -- --- Scénario « aller-retour » (planches 10 et 53) --------------------
  -- La semaine prochaine, la famille 4 conduit et publie l'aller ET le
  -- retour du tennis. La famille 3 demande les deux pour son enfant :
  -- l'aller est accepté, le retour attend. L'écran « Mes demandes » de
  -- la famille 3 doit montrer un seul besoin, non assuré.
  update trips set driver_id = users_ids[4], status = 'couvert_ouvert',
    published_to_hub = true, seats_total = 3, seats_available = 2,
    meeting_point_id = case when direction = 'aller' then mp_tennis end
  where household_id = households_ids[4]
    and scheduled_at between lundi + interval '7 days' and lundi + interval '14 days';

  select id into c from children where household_id = households_ids[3]
    order by created_at limit 1;
  for t in
    select id from trips where household_id = households_ids[4]
      and scheduled_at between lundi + interval '7 days' and lundi + interval '14 days'
    order by scheduled_at
  loop
    req := gen_random_uuid();
    insert into trip_requests (id, trip_id, requester_id, requester_household_id, child_id)
    values (req, t, users_ids[3], households_ids[3], c);
    if (select direction from trips where id = t) = 'aller' then
      perform set_config('request.jwt.claims',
        json_build_object('sub', users_ids[4], 'role', 'authenticated')::text, true);
      perform accept_trip_request(req);
    end if;
  end loop;

  -- --- Scénario « jour du trajet » (planches 38-52) --------------------
  -- Un trajet dans une heure : la famille 2 conduit au tennis, l'enfant
  -- de la famille 5 a une place réservée. De quoi dérouler la fiche du
  -- jour : rendez-vous, prise en charge, remise, confirmation.
  t := gen_random_uuid();
  select id into c from children where household_id = households_ids[2]
    order by created_at limit 1;
  insert into trips (id, household_id, hub_id, direction, status, driver_id,
    scheduled_at, origin_label, destination_label, destination_place_id,
    meeting_point_id, seats_total, seats_available, published_to_hub, has_children)
  values (t, households_ids[2], hub_tennis, 'aller', 'couvert_ouvert', users_ids[2],
    date_trunc('hour', now()) + interval '1 hour', 'Domicile',
    'Tennis Club des Étangs, entrée principale', place_tennis, mp_tennis,
    3, 3, true, true);
  insert into trip_children (trip_id, child_id) values (t, c);
  select id into c from children where household_id = households_ids[5]
    order by created_at limit 1;
  req := gen_random_uuid();
  insert into trip_requests (id, trip_id, requester_id, requester_household_id, child_id)
  values (req, t, users_ids[5], households_ids[5], c);
  perform set_config('request.jwt.claims',
    json_build_object('sub', users_ids[2], 'role', 'authenticated')::text, true);
  perform accept_trip_request(req);

  -- --- Demandes de place entre familles --------------------------------
  -- Pour chaque trajet publié, une famille du même hub sans conducteur
  -- ce jour-là demande une place. La moitié sont acceptées par un vrai
  -- appel à accept_trip_request au nom du conducteur (même chemin que
  -- l'interface : places, Mooves et rattachement de l'enfant).
  for t, hub, k in
    select tr.id, tr.hub_id, row_number() over (order by tr.scheduled_at)::int
    from trips tr where tr.published_to_hub and tr.scheduled_at > now()
  loop
    select hm.user_id, hm.household_id, ch.id into u, h, c
    from hub_members hm
    join trips own on own.household_id = hm.household_id
      and own.direction = 'aller'
      and own.driver_id is null
      and own.scheduled_at::date = (select scheduled_at::date from trips where id = t)
    join children ch on ch.household_id = hm.household_id
    where hm.hub_id = hub
      and hm.household_id <> (select household_id from trips where id = t)
      and not exists (select 1 from trip_requests r
                      where r.child_id = ch.id and r.status in ('en_attente', 'accepte'))
    order by hm.joined_at, ch.created_at
    limit 1;
    continue when u is null;

    req := gen_random_uuid();
    insert into trip_requests (id, trip_id, requester_id, requester_household_id, child_id, message)
    values (req, t, u, h, c,
      case when k % 3 = 0 then 'Bonjour, nous serions très reconnaissants, merci !' end);

    if k % 2 = 0 then
      perform set_config('request.jwt.claims',
        json_build_object('sub', (select driver_id from trips where id = t), 'role', 'authenticated')::text,
        true);
      perform accept_trip_request(req);
    end if;
    u := null;
  end loop;
  perform set_config('request.jwt.claims', '', true);
end
$seed$;
