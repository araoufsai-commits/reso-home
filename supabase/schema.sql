-- RéSo Home : schéma Supabase
-- À coller une seule fois dans Supabase > SQL Editor > New query, puis « Run ».
-- Pas de compte utilisateur à gérer : chaque foyer a un identifiant secret (uuid)
-- connu seulement des appareils du foyer, et un code d'invitation court.
-- Les tables ne sont lisibles qu'à travers les fonctions ci-dessous.

create table if not exists public.rsh_houses (
  id uuid primary key default gen_random_uuid(),
  code text unique not null,
  created_at timestamptz not null default now()
);

create sequence if not exists public.rsh_seq;

create table if not exists public.rsh_records (
  house_id uuid not null references public.rsh_houses(id) on delete cascade,
  id text not null,
  kind text not null,
  data jsonb not null default '{}'::jsonb,
  deleted boolean not null default false,
  updated_at bigint not null,          -- horodatage client (ms), dernier écrit gagne
  seq bigint not null default nextval('public.rsh_seq'),
  primary key (house_id, id)
);
create index if not exists rsh_records_seq on public.rsh_records (house_id, seq);

alter table public.rsh_houses enable row level security;
alter table public.rsh_records enable row level security;
-- Aucune policy : l'accès direct aux tables est refusé, tout passe par les fonctions.

-- Crée un foyer et renvoie {id, code}
create or replace function public.rsh_create_house()
returns json language plpgsql security definer set search_path = public as $$
declare v_code text; v_id uuid; v_abc text := 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
begin
  loop
    select string_agg(substr(v_abc, 1 + floor(random() * length(v_abc))::int, 1), '')
      into v_code from generate_series(1, 8);
    exit when not exists (select 1 from rsh_houses where code = v_code);
  end loop;
  insert into rsh_houses(code) values (v_code) returning id into v_id;
  return json_build_object('id', v_id, 'code', v_code);
end $$;

-- Rejoint un foyer avec son code d'invitation, renvoie l'id secret
create or replace function public.rsh_join(p_code text)
returns uuid language sql security definer set search_path = public as $$
  select id from rsh_houses where code = upper(trim(p_code));
$$;

-- Lit les changements depuis p_since
create or replace function public.rsh_pull(p_house uuid, p_since bigint)
returns table(id text, kind text, data jsonb, deleted boolean, updated_at bigint, seq bigint)
language sql security definer set search_path = public as $$
  select r.id, r.kind, r.data, r.deleted, r.updated_at, r.seq
  from rsh_records r where r.house_id = p_house and r.seq > p_since
  order by r.seq limit 5000;
$$;

-- Écrit une liste de changements [{id, kind, data, deleted, updated_at}]
create or replace function public.rsh_push(p_house uuid, p_rows jsonb)
returns bigint language plpgsql security definer set search_path = public as $$
declare r jsonb;
begin
  if not exists (select 1 from rsh_houses where id = p_house) then
    raise exception 'foyer inconnu';
  end if;
  for r in select * from jsonb_array_elements(p_rows) loop
    insert into rsh_records(house_id, id, kind, data, deleted, updated_at)
    values (p_house, r->>'id', r->>'kind', coalesce(r->'data', '{}'::jsonb),
            coalesce((r->>'deleted')::boolean, false), (r->>'updated_at')::bigint)
    on conflict (house_id, id) do update
      set data = excluded.data, kind = excluded.kind, deleted = excluded.deleted,
          updated_at = excluded.updated_at, seq = nextval('rsh_seq')
      where rsh_records.updated_at <= excluded.updated_at;
  end loop;
  return (select coalesce(max(seq), 0) from rsh_records where house_id = p_house);
end $$;

revoke all on public.rsh_houses, public.rsh_records from anon, authenticated;
grant execute on function public.rsh_create_house(), public.rsh_join(text),
  public.rsh_pull(uuid, bigint), public.rsh_push(uuid, jsonb) to anon, authenticated;
