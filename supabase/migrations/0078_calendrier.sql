-- 0078 (30/12/2026) : agent calendrier. regular_trips (0075) est arrivée
-- sans droits de table : la RLS foyer filtre les lignes, mais sans GRANT
-- le rôle authenticated ne peut rien lire (« permission denied »). On
-- donne les droits de table au seul rôle authenticated ; anon n'a rien.
grant select, insert, update, delete on table regular_trips to authenticated;
revoke all on table regular_trips from anon;
