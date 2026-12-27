begin;
do $$
declare h uuid; errs int := 0; t uuid;
begin
  select household_id into h from household_members limit 1;
  if not household_on_holiday(h, '2026-12-28') then errs := errs+1; raise notice 'KO 28/12 FWB'; end if;
  if household_on_holiday(h, '2026-11-04') then errs := errs+1; raise notice 'KO 04/11 FWB'; end if;
  if not household_on_holiday(h, '2027-01-03') then errs := errs+1; raise notice 'KO 03/01 inclus'; end if;
  if household_on_holiday(h, '2027-01-04') then errs := errs+1; raise notice 'KO 04/01'; end if;
  update households set calendrier_scolaire = 'vl' where id = h;
  if not household_on_holiday(h, '2026-11-04') then errs := errs+1; raise notice 'KO 04/11 VL'; end if;
  if household_on_holiday(h, '2027-02-24') then errs := errs+1; raise notice 'KO 24/02 VL'; end if;
  update households set calendrier_scolaire = 'aucun' where id = h;
  if household_on_holiday(h, '2026-12-28') then errs := errs+1; raise notice 'KO aucun'; end if;
  if next_school_holiday('2027-01-04') <> '2027-02-22' then errs := errs+1; raise notice 'KO next %', next_school_holiday('2027-01-04'); end if;
  if (select count(*) from users where alertes_email) <> 0 then errs := errs+1; raise notice 'KO email'; end if;
  begin
    update households set calendrier_scolaire = 'xx' where id = h; errs := errs+1; raise notice 'KO check';
  exception when check_violation then null; end;
  if has_function_privilege('authenticated', 'household_on_holiday(uuid,date)', 'execute') then errs := errs+1; raise notice 'KO revoke'; end if;
  -- rappel : un trajet sans conducteur pendant les vacances ne déclenche pas d'alerte
  update households set calendrier_scolaire = 'fwb' where id = h;
  raise notice 'erreurs: %', errs;
end $$;
rollback;
