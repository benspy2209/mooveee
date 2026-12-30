-- 0071 — Une seule couleur par enfant, partout (topo de Stéphane, point 3).
-- La couleur est choisie une fois sur la fiche de l'enfant (Mon foyer) et
-- reprise par le calendrier, la liste, la grille et les cartes. Palette
-- fermée, distincte des couleurs d'état des trajets (vert, orange, rouge,
-- gris, bleu-gris des vacances). Null = choix stable dérivé de l'id
-- (src/lib/couleur-enfant.ts).
-- Écriture : la policy children_household_all (ALL) couvre déjà la mise à
-- jour par le foyer ; aucune policy nouvelle.

alter table public.children add column if not exists color text;

alter table public.children drop constraint if exists children_color_check;
alter table public.children
  add constraint children_color_check
  check (color is null or color in ('violet', 'magenta', 'indigo', 'canard', 'brun'));

comment on column public.children.color is
  'Couleur d''affichage de l''enfant, choisie par le foyer. Null = couleur dérivée de l''id.';
