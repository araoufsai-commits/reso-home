-- RéSo Home : comptes e-mail + mot de passe (Supabase Auth)
-- Les mots de passe sont gérés et chiffrés par Supabase Auth (jamais stockés en clair).
-- Cette table relie chaque compte à son foyer et à sa fiche membre.

create table if not exists public.rsh_accounts (
  user_id uuid primary key references auth.users(id) on delete cascade,
  house_id uuid not null references public.rsh_houses(id) on delete cascade,
  member_id text not null,
  email text,
  created_at timestamptz not null default now()
);
alter table public.rsh_accounts enable row level security;
revoke all on public.rsh_accounts from anon, authenticated;

-- Relie le compte connecté à un foyer (il faut connaître l'identifiant secret du foyer)
create or replace function public.rsh_link(p_house uuid, p_member text)
returns void language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'non connecté'; end if;
  if not exists (select 1 from rsh_houses where id = p_house) then raise exception 'foyer inconnu'; end if;
  insert into rsh_accounts(user_id, house_id, member_id, email)
  values (auth.uid(), p_house, p_member, auth.jwt()->>'email')
  on conflict (user_id) do update set house_id = excluded.house_id, member_id = excluded.member_id, email = excluded.email;
end $$;

-- Retrouve le foyer du compte connecté (connexion sur un nouvel appareil)
create or replace function public.rsh_my_house()
returns json language sql security definer set search_path = public as $$
  select json_build_object('id', h.id, 'code', h.code, 'member', a.member_id)
  from rsh_accounts a join rsh_houses h on h.id = a.house_id
  where a.user_id = auth.uid();
$$;

revoke execute on function public.rsh_link(uuid, text), public.rsh_my_house() from anon, public;
grant execute on function public.rsh_link(uuid, text), public.rsh_my_house() to authenticated;
