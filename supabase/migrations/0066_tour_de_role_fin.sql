-- 0066 — Correctif 0065 : least() ignore NULL, donc sans calendrier de
-- vacances la fin par défaut tombait à +200 jours au lieu de 10 semaines
-- (et le renouvellement à +200 jours). Idempotente, non destructive.

create or replace function default_rotation_end(p_from date)
returns date language sql stable security definer set search_path = public as $$
  select case when next_school_holiday(p_from) is null then p_from + 70
              else least(next_school_holiday(p_from), p_from + 200) end
$$;

create or replace function renew_rotation(p_agreement uuid)
returns date language plpgsql security definer set search_path = public as $$
declare
  a rotation_agreements%rowtype;
  v_end date;
begin
  select * into a from rotation_agreements where id = p_agreement and id in (select auth_rotation_ids());
  if a.id is null or a.status <> 'actif' then
    raise exception 'Seul un tour de rôle en cours se renouvelle';
  end if;
  v_end := case when next_school_holiday(a.ends_on) is null
                then a.ends_on + (a.ends_on - a.starts_on)
                else least(next_school_holiday(a.ends_on), a.ends_on + 200) end;
  if v_end > a.starts_on + 200 then
    update rotation_agreements set starts_on = a.ends_on, ends_on = v_end where id = p_agreement;
  else
    update rotation_agreements set ends_on = v_end where id = p_agreement;
  end if;
  perform rotation_plan(p_agreement);
  perform rotation_apply(p_agreement);
  return v_end;
end $$;
