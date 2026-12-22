begin;

-- A grandparent/grandchild connection is one assertion between two consenting accounts.
-- It must not synthesize an intermediate person or parent-child connections.
alter table atlas_private.invites drop constraint invites_relation_check,
  add constraint invites_relation_check check (relation in ('parent', 'child', 'sibling', 'partner', 'grandparent', 'grandchild'));
alter table atlas_private.connections drop constraint connections_relation_check,
  add constraint connections_relation_check check (relation in ('parent', 'child', 'sibling', 'partner', 'grandparent', 'grandchild'));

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
      select jsonb_agg(jsonb_build_object('id', i.id, 'email', i.recipient_email, 'relation', i.relation, 'expires_at', i.expires_at)
        order by i.created_at desc, i.id)
      from atlas_private.invites i where i.inviter_id = auth.uid() and i.state = 'pending' and i.expires_at > now()
    ), '[]'::jsonb)
  )
$$;

commit;
