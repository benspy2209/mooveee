-- 0054 — Lot 4 (étape 2) : bouton « Dites-le à voix haute ».
--
-- La dictée n'existe pas encore : le bouton dit « Bientôt » et propose de
-- s'inscrire comme testeur. On ne garde qu'un drapeau sur son propre
-- profil, jamais un enregistrement de voix (interdit 7 : rien d'enfant
-- vers une IA externe ; la future dictée devra exclure les prénoms).
-- Idempotente.

alter table users add column if not exists testeur_vocal_at timestamptz;

create or replace function inscrire_testeur_vocal(p_actif boolean default true)
returns timestamptz language plpgsql security definer set search_path = public as $$
declare
  v timestamptz;
begin
  if auth.uid() is null then
    raise exception 'Connectez-vous d’abord.';
  end if;
  update users
     set testeur_vocal_at = case when p_actif then coalesce(testeur_vocal_at, now()) end
   where id = auth.uid()
  returning testeur_vocal_at into v;
  return v;
end $$;

revoke execute on function inscrire_testeur_vocal(boolean) from public, anon;
grant execute on function inscrire_testeur_vocal(boolean) to authenticated;
