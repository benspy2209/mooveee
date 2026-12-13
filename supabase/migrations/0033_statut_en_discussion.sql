-- 0033 — Nouveau statut de demande : « en_discussion » (planches 29-31)
--
-- Seul dans sa migration : PostgreSQL refuse d'utiliser une valeur
-- d'enum dans la transaction qui l'a créée. À appliquer AVANT 0034.
-- Idempotente.

alter type trip_request_status add value if not exists 'en_discussion' after 'en_attente';
