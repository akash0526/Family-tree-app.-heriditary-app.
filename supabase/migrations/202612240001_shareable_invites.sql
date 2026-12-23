begin;

-- Add support for shareable invitation links (no recipient email required)
-- The relation field always stores the inviter's relationship TO the recipient
-- e.g., relation='child' means "I am their child" (they are my parent)

alter table atlas_private.invites
  alter column recipient_email drop not null,
  drop constraint if exists invites_relation_check,
  add constraint invites_relation_check check (relation in ('parent', 'child', 'sibling', 'partner', 'grandparent', 'grandchild'));

-- Drop the unique index that required recipient_email
drop index if exists atlas_one_pending_invite;

-- New unique index: one pending shareable invite per inviter (optional, can have multiple)
-- For email-based invites, keep one per (inviter, email)
create unique index atlas_one_pending_invite_per_email on atlas_private.invites (inviter_id, recipient_email) where state = 'pending' and recipient_email is not null;

-- Shareable invites don't need a unique constraint (inviter can create multiple)

create or replace function public.atlas_create_invite(p_email text, p_relation text, p_name text)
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
     or target = my_email or p_relation is null or p_relation not in ('parent', 'child', 'sibling', 'partner', 'grandparent', 'grandchild') then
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

-- New function: create shareable invite (no recipient email)
create function public.atlas_create_shareable_invite(p_relation text, p_name text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  caller uuid := auth.uid();
  my_email text := atlas_private.verified_email();
  name text := btrim(p_name);
  invite_id uuid;
begin
  if my_email is null or my_email = '' then raise exception using errcode = '42501', message = 'Verified email required'; end if;
  if name is null or char_length(name) not between 1 and 80
     or p_relation is null or p_relation not in ('parent', 'child', 'sibling', 'partner', 'grandparent', 'grandchild') then
    raise exception using errcode = '22023', message = 'Invalid invitation details';
  end if;
  insert into atlas_private.people (user_id, display_name) values (caller, name)
    on conflict (user_id) do update set display_name = excluded.display_name;
  update atlas_private.invites set state = 'expired', recipient_email = null
    where inviter_id = caller and state = 'pending' and expires_at <= now();
  insert into atlas_private.invites (inviter_id, recipient_email, relation)
    values (caller, null, p_relation) returning id into invite_id;
  return invite_id;
end;
$$;

-- Updated read_invite: works for both email-based and shareable invites
create or replace function public.atlas_read_invite(p_id uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'inviter_name', p.display_name,
    'relation', i.relation,
    'is_shareable', i.recipient_email is null
  )
  from atlas_private.invites i join atlas_private.people p on p.user_id = i.inviter_id
  where i.id = p_id and i.state = 'pending' and i.expires_at > now()
    and i.inviter_id <> auth.uid()
    and (i.recipient_email is null or i.recipient_email = atlas_private.verified_email())
$$;

-- Updated accept_invite: works for both email-based and shareable invites
create or replace function public.atlas_accept_invite(p_id uuid, p_name text) returns boolean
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
      and i.inviter_id <> caller
      and (i.recipient_email is null or i.recipient_email = atlas_private.verified_email())
    for update;
  if not found then return false; end if;

  insert into atlas_private.people (user_id, display_name) values (caller, name)
    on conflict (user_id) do update set display_name = excluded.display_name;
  insert into atlas_private.connections (inviter_id, recipient_id, relation)
    values (invitation.inviter_id, caller, invitation.relation);
  update atlas_private.invites set state = 'accepted', recipient_email = null where id = invitation.id;
  return true;
end;
$$;

-- Updated connections_home to show shareable invites
create or replace function public.atlas_connections_home() returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'display_name', (select display_name from atlas_private.people where user_id = auth.uid()),
    'connections', coalesce((
      select jsonb_agg(jsonb_build_object('id', c.id, 'name', p.display_name, 'relation',
        case when c.inviter_id = auth.uid() then c.relation
             when c.relation = 'parent' then 'child'
             when c.relation = 'child' then 'parent'
             when c.relation = 'grandparent' then 'grandchild'
             when c.relation = 'grandchild' then 'grandparent'
             else c.relation end) order by c.created_at desc, c.id)
      from atlas_private.connections c
      join atlas_private.people p on p.user_id = case when c.inviter_id = auth.uid() then c.recipient_id else c.inviter_id end
      where auth.uid() in (c.inviter_id, c.recipient_id)
    ), '[]'::jsonb),
    'pending', coalesce((
      select jsonb_agg(jsonb_build_object('id', i.id, 'email', i.recipient_email, 'relation', i.relation, 'expires_at', i.expires_at, 'is_shareable', i.recipient_email is null)
        order by i.created_at desc, i.id)
      from atlas_private.invites i where i.inviter_id = auth.uid() and i.state = 'pending' and i.expires_at > now()
    ), '[]'::jsonb)
  )
$$;

revoke execute on function public.atlas_create_shareable_invite(text, text), public.atlas_read_invite(uuid),
  public.atlas_accept_invite(uuid, text), public.atlas_revoke_invite(uuid), public.atlas_connections_home()
from public, anon, authenticated;
grant execute on function public.atlas_create_shareable_invite(text, text), public.atlas_read_invite(uuid),
  public.atlas_accept_invite(uuid, text), public.atlas_revoke_invite(uuid), public.atlas_connections_home()
to authenticated;

commit;