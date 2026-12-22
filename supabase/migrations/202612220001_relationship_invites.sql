begin;

create schema atlas_private;
revoke all on schema atlas_private from public, anon, authenticated;

create table atlas_private.people (
  user_id uuid primary key references auth.users(id) on delete cascade,
  display_name text not null check (char_length(display_name) between 1 and 80)
);

create table atlas_private.invites (
  id uuid primary key default gen_random_uuid(),
  inviter_id uuid not null references atlas_private.people(user_id) on delete cascade,
  recipient_email text,
  relation text not null check (relation in ('parent', 'child', 'sibling', 'partner')),
  state text not null default 'pending' check (state in ('pending', 'accepted', 'revoked', 'expired')),
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default (now() + interval '7 days'),
  check ((recipient_email is not null) = (state = 'pending'))
);
create unique index atlas_one_pending_invite on atlas_private.invites (inviter_id, recipient_email) where state = 'pending';
create index atlas_invites_by_sender on atlas_private.invites (inviter_id, created_at desc);

create table atlas_private.connections (
  id uuid primary key default gen_random_uuid(),
  inviter_id uuid not null references atlas_private.people(user_id) on delete cascade,
  recipient_id uuid not null references atlas_private.people(user_id) on delete cascade,
  relation text not null check (relation in ('parent', 'child', 'sibling', 'partner')),
  created_at timestamptz not null default now(),
  check (inviter_id <> recipient_id)
);
create unique index atlas_one_connection_per_pair on atlas_private.connections
  (least(inviter_id, recipient_id), greatest(inviter_id, recipient_id));
create index atlas_connections_by_sender on atlas_private.connections (inviter_id);
create index atlas_connections_by_recipient on atlas_private.connections (recipient_id);

alter table atlas_private.people enable row level security;
alter table atlas_private.invites enable row level security;
alter table atlas_private.connections enable row level security;
revoke all on all tables in schema atlas_private from public, anon, authenticated;

create function atlas_private.verified_email() returns text
language sql stable set search_path = '' as $$
  select lower(btrim(email)) from auth.users
  where id = auth.uid() and email_confirmed_at is not null and email is not null
$$;

create function public.atlas_create_invite(p_email text, p_relation text, p_name text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  caller uuid := auth.uid();
  my_email text := atlas_private.verified_email();
  target text := lower(btrim(p_email));
  name text := btrim(p_name);
  invite_id uuid;
begin
  if my_email is null or my_email = '' then raise exception using errcode = '42501', message = 'Verified email required'; end if;
  if name is null or char_length(name) not between 1 and 80
     or target is null or char_length(target) > 254 or target !~ '^[^[:space:]@]+@[^[:space:]@]+[.][^[:space:]@]+$'
     or target = my_email or p_relation is null or p_relation not in ('parent', 'child', 'sibling', 'partner') then
    raise exception using errcode = '22023', message = 'Invalid invitation details';
  end if;
  insert into atlas_private.people (user_id, display_name) values (caller, name)
    on conflict (user_id) do update set display_name = excluded.display_name;
  update atlas_private.invites set state = 'expired', recipient_email = null
    where inviter_id = caller and state = 'pending' and expires_at <= now();
  insert into atlas_private.invites (inviter_id, recipient_email, relation)
    values (caller, target, p_relation) returning id into invite_id;
  return invite_id;
end;
$$;

create function public.atlas_read_invite(p_id uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('inviter_name', p.display_name, 'relation', i.relation)
  from atlas_private.invites i join atlas_private.people p on p.user_id = i.inviter_id
  where i.id = p_id and i.state = 'pending' and i.expires_at > now()
    and i.inviter_id <> auth.uid() and i.recipient_email = atlas_private.verified_email()
$$;

create function public.atlas_accept_invite(p_id uuid, p_name text) returns boolean
language plpgsql security definer set search_path = '' as $$
declare
  caller uuid := auth.uid();
  name text := btrim(p_name);
  invitation atlas_private.invites%rowtype;
begin
  if name is null or char_length(name) not between 1 and 80 then
    raise exception using errcode = '22023', message = 'Invalid display name';
  end if;
  select i.* into invitation from atlas_private.invites i
    where i.id = p_id and i.state = 'pending' and i.expires_at > now()
      and i.inviter_id <> caller and i.recipient_email = atlas_private.verified_email()
    for update;
  if not found then return false; end if;

  insert into atlas_private.people (user_id, display_name) values (caller, name)
    on conflict (user_id) do update set display_name = excluded.display_name;
  -- The pair constraint prevents a later invitation from changing a confirmed relationship.
  insert into atlas_private.connections (inviter_id, recipient_id, relation)
    values (invitation.inviter_id, caller, invitation.relation);
  update atlas_private.invites set state = 'accepted', recipient_email = null where id = invitation.id;
  return true;
end;
$$;

create function public.atlas_revoke_invite(p_id uuid) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  update atlas_private.invites set state = 'revoked', recipient_email = null
    where id = p_id and inviter_id = auth.uid() and state = 'pending';
  return found;
end;
$$;

create function public.atlas_connections_home() returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'display_name', (select display_name from atlas_private.people where user_id = auth.uid()),
    'connections', coalesce((
      select jsonb_agg(jsonb_build_object('id', c.id, 'name', p.display_name, 'relation',
        case when c.inviter_id = auth.uid() then c.relation
             when c.relation = 'parent' then 'child'
             when c.relation = 'child' then 'parent'
             else c.relation end) order by c.created_at desc, c.id)
      from atlas_private.connections c
      join atlas_private.people p on p.user_id = case when c.inviter_id = auth.uid() then c.recipient_id else c.inviter_id end
      where auth.uid() in (c.inviter_id, c.recipient_id)
    ), '[]'::jsonb),
    'pending', coalesce((
      select jsonb_agg(jsonb_build_object('id', i.id, 'email', i.recipient_email, 'relation', i.relation, 'expires_at', i.expires_at)
        order by i.created_at desc, i.id)
      from atlas_private.invites i where i.inviter_id = auth.uid() and i.state = 'pending' and i.expires_at > now()
    ), '[]'::jsonb)
  )
$$;

revoke execute on function public.atlas_create_invite(text, text, text), public.atlas_read_invite(uuid),
  public.atlas_accept_invite(uuid, text), public.atlas_revoke_invite(uuid), public.atlas_connections_home()
  from public, anon, authenticated;
grant execute on function public.atlas_create_invite(text, text, text), public.atlas_read_invite(uuid),
  public.atlas_accept_invite(uuid, text), public.atlas_revoke_invite(uuid), public.atlas_connections_home()
  to authenticated;

commit;
