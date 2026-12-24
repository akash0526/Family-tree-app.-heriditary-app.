begin;

-- Corrects the shareable-invite work from
-- 202612240001_shareable_invites.sql and adds invitation retention. Account portability,
-- erasure and connection removal follow in 202612240003_connection_removal_and_account_data.sql.
--
-- Read this alongside docs/architecture.md, which states the invariants below.
-- Numbers repeated in SQL are kept in step with lib/invitations.ts:
--   display name  80   (displayNameLimit)
--   email        254   (emailLimit)
--   expiry     7 days  (inviteExpiryDays, from the column default in migration 0001)
--   retention  7 days after expiry (inviteRetentionDays)
--   open cap      25   (openInviteCap)

-- ---------------------------------------------------------------------------
-- 1. Shareable invitations could never be created.
--
--    Migration 0001 added an unnamed table check:
--      check ((recipient_email is not null) = (state = 'pending'))
--    which reads "pending <=> has an email". A shareable invite is pending with a
--    null email, so every INSERT from atlas_create_shareable_invite failed with
--    SQLSTATE 23514. The action mapped only 23505/22023/42501, so the UI showed a
--    generic "try again" and the feature looked like an operator error.
--
--    The constraint is dropped by inspecting the catalog instead of by name, since
--    an unnamed constraint is labelled invites_check only by convention, and that
--    convention depends on how the migration was first applied.
-- ---------------------------------------------------------------------------
do $$
declare
  found text;
begin
  for found in
    select con.conname
      from pg_constraint con
      join pg_class cls on cls.oid = con.conrelid
      join pg_namespace nsp on nsp.oid = cls.relnamespace
     where nsp.nspname = 'atlas_private'
       and cls.relname = 'invites'
       and con.contype = 'c'
       and pg_get_constraintdef(con.oid) ilike '%recipient_email%pending%'
  loop
    execute format('alter table atlas_private.invites drop constraint %I', found);
  end loop;
end;
$$;

-- An explicit flag, so "shareable" stops being encoded as the absence of an email.
-- That overload is what made the old constraint wrong.
alter table atlas_private.invites
  add column if not exists shareable boolean not null default false;

-- Backfill rows written before the column existed: a pending invite with no address
-- was, by definition, a shareable one. (None could be created, but a deployment that
-- worked around the failure manually is covered.)
update atlas_private.invites set shareable = true where state = 'pending' and recipient_email is null;

alter table atlas_private.invites
  add constraint invites_email_cleared_when_closed
    check (state = 'pending' or recipient_email is null),
  add constraint invites_one_recipient_model
    check (state <> 'pending' or (recipient_email is null) = shareable);

comment on constraint invites_email_cleared_when_closed on atlas_private.invites is
  'Privacy: the intended recipient''s address is cleared as soon as a link stops being usable.';
comment on constraint invites_one_recipient_model on atlas_private.invites is
  'A pending link either carries an address or is shareable, never both and never neither.';

create index if not exists atlas_invites_retention on atlas_private.invites (expires_at) where state = 'pending';

-- ---------------------------------------------------------------------------
-- 2. Retention. Nothing ever deleted invitation rows, while the privacy page claimed
--    addresses were removed after seven days. Two mechanisms now exist:
--      - atlas_private.purge_expired_invites() runs inside every invitation write, so
--        progress is guaranteed by ordinary traffic;
--      - public.atlas_retention_sweep() is the same work exposed for a scheduler.
--
--    Schedule it (requires pg_cron; run as a role with execute rights on the sweep, and
--    grant that role explicitly since service_role does not exist in the test engine):
--      select cron.schedule('atlas-invite-retention', '17 3 * * *',
--        $$select public.atlas_retention_sweep()$$);
-- ---------------------------------------------------------------------------
create or replace function atlas_private.purge_expired_invites() returns integer
language plpgsql security definer set search_path = '' as $$
declare removed integer;
begin
  -- Close out expired links for every inviter, not only the caller: an abandoned
  -- inviter's pending address must not survive its own expiry indefinitely.
  update atlas_private.invites set state = 'expired', recipient_email = null
    where state = 'pending' and expires_at <= now();
  delete from atlas_private.invites
    where state <> 'pending' and expires_at < now() - interval '7 days';
  get diagnostics removed = row_count;
  return removed;
end;
$$;

revoke all on function atlas_private.purge_expired_invites() from public, anon, authenticated;

create or replace function public.atlas_retention_sweep() returns integer
language plpgsql security definer set search_path = '' as $$
begin
  return atlas_private.purge_expired_invites();
end;
$$;

-- ---------------------------------------------------------------------------
-- 3. Invitation writes: shared cap, purge first, and the corrected shareable insert.
-- ---------------------------------------------------------------------------
create or replace function public.atlas_create_invite(p_email text, p_relation text, p_name text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  caller uuid := auth.uid();
  my_email text := atlas_private.verified_email();
  target text := lower(btrim(p_email));
  name text := btrim(p_name);
  open_invites integer;
  invite_id uuid;
begin
  if my_email is null or my_email = '' then raise exception using errcode = '42501', message = 'Verified email required'; end if;
  if name is null or char_length(name) not between 1 and 80
     or target is null or char_length(target) > 254 or target !~ '^[^[:space:]@]+@[^[:space:]@]+[.][^[:space:]@]+$'
     or target = my_email or p_relation is null or p_relation not in ('parent', 'child', 'sibling', 'partner', 'grandparent', 'grandchild') then
    raise exception using errcode = '22023', message = 'Invalid invitation details';
  end if;
  perform atlas_private.purge_expired_invites();
  -- Per-account cap, because the in-process limiter in the web tier is per instance.
  select count(*) into open_invites from atlas_private.invites
    where inviter_id = caller and state = 'pending' and expires_at > now();
  if open_invites >= 25 then raise exception using errcode = '54000', message = 'Too many open invitations'; end if;
  insert into atlas_private.people (user_id, display_name) values (caller, name)
    on conflict (user_id) do update set display_name = excluded.display_name;
  insert into atlas_private.invites (inviter_id, recipient_email, relation, shareable)
    values (caller, target, p_relation, false) returning id into invite_id;
  return invite_id;
end;
$$;

create or replace function public.atlas_create_shareable_invite(p_relation text, p_name text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  caller uuid := auth.uid();
  my_email text := atlas_private.verified_email();
  name text := btrim(p_name);
  open_invites integer;
  invite_id uuid;
begin
  if my_email is null or my_email = '' then raise exception using errcode = '42501', message = 'Verified email required'; end if;
  if name is null or char_length(name) not between 1 and 80
     or p_relation is null or p_relation not in ('parent', 'child', 'sibling', 'partner', 'grandparent', 'grandchild') then
    raise exception using errcode = '22023', message = 'Invalid invitation details';
  end if;
  perform atlas_private.purge_expired_invites();
  select count(*) into open_invites from atlas_private.invites
    where inviter_id = caller and state = 'pending' and expires_at > now();
  if open_invites >= 25 then raise exception using errcode = '54000', message = 'Too many open invitations'; end if;
  insert into atlas_private.people (user_id, display_name) values (caller, name)
    on conflict (user_id) do update set display_name = excluded.display_name;
  insert into atlas_private.invites (inviter_id, recipient_email, relation, shareable)
    values (caller, null, p_relation, true) returning id into invite_id;
  return invite_id;
end;
$$;

-- Reads now close out an expired link the moment anyone touches it, so the address is
-- not retained until the inviter happens to create another invitation.
--
-- Voluntary write on a read path, hence no `stable`: Postgres rejects an UPDATE inside a
-- stable function with SQLSTATE 0A000, so this must stay declared volatile.
create or replace function public.atlas_read_invite(p_id uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  caller uuid := auth.uid();
  result jsonb;
begin
  if caller is null then return null; end if;
  update atlas_private.invites set state = 'expired', recipient_email = null
    where id = p_id and state = 'pending' and expires_at <= now();
  select jsonb_build_object(
    'inviter_name', p.display_name,
    'relation', i.relation,
    'is_shareable', i.shareable
  ) into result
    from atlas_private.invites i
    join atlas_private.people p on p.user_id = i.inviter_id
    where i.id = p_id and i.state = 'pending' and i.expires_at > now()
      and i.inviter_id <> caller
      and (i.shareable or i.recipient_email = atlas_private.verified_email());
  return result;
end;
$$;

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
  if atlas_private.verified_email() is null then
    raise exception using errcode = '42501', message = 'Verified email required';
  end if;
  -- FOR UPDATE serialises two people claiming one shareable link: the loser re-checks
  -- the predicate under EvalPlanQual, sees state = 'accepted' and gets false.
  select i.* into invitation from atlas_private.invites i
    where i.id = p_id and i.state = 'pending' and i.expires_at > now()
      and i.inviter_id <> caller
      and (i.shareable or i.recipient_email = atlas_private.verified_email())
    for update;
  if not found then return false; end if;

  perform atlas_private.purge_expired_invites();
  insert into atlas_private.people (user_id, display_name) values (caller, name)
    on conflict (user_id) do update set display_name = excluded.display_name;
  insert into atlas_private.connections (inviter_id, recipient_id, relation)
    values (invitation.inviter_id, caller, invitation.relation);
  update atlas_private.invites set state = 'accepted', recipient_email = null where id = invitation.id;
  return true;
end;
$$;

create or replace function public.atlas_revoke_invite(p_id uuid) returns boolean
language plpgsql security definer set search_path = '' as $$
declare changed integer;
begin
  update atlas_private.invites set state = 'revoked', recipient_email = null
    where id = p_id and inviter_id = auth.uid() and state = 'pending';
  -- Captured before the purge on purpose. FOUND is a session-wide flag that the nested
  -- function's own UPDATE overwrites, so `return found` here would report success for a
  -- link the caller never owned whenever any expired row happened to be cleaned up.
  get diagnostics changed = row_count;
  perform atlas_private.purge_expired_invites();
  return changed > 0;
end;
$$;

-- ---------------------------------------------------------------------------
-- 4. One home query, one source of truth for perspective.
--
--    The previous version inverted the relation inside a CASE expression, duplicating
--    relationshipOfInviter() in TypeScript. It now returns the stored value verbatim
--    plus from_me, and lib/invitations.ts::viewerRole is the only place the mirror
--    term is computed.
-- ---------------------------------------------------------------------------
create or replace function public.atlas_connections_home() returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'display_name', (select display_name from atlas_private.people where user_id = auth.uid()),
    'connections', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', c.id,
        'name', p.display_name,
        'relation', c.relation,
        'from_me', c.inviter_id = auth.uid(),
        'created_at', c.created_at
      ) order by c.created_at desc, c.id)
      from atlas_private.connections c
      join atlas_private.people p on p.user_id = case when c.inviter_id = auth.uid() then c.recipient_id else c.inviter_id end
      where auth.uid() in (c.inviter_id, c.recipient_id)
    ), '[]'::jsonb),
    'pending', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', i.id, 'email', i.recipient_email, 'relation', i.relation,
        'expires_at', i.expires_at, 'is_shareable', i.shareable
      ) order by i.created_at desc, i.id)
      from atlas_private.invites i
      where i.inviter_id = auth.uid() and i.state = 'pending' and i.expires_at > now()
    ), '[]'::jsonb)
  )
$$;


-- ---------------------------------------------------------------------------
-- 5. Execute rights: authenticated only, never anon.
-- ---------------------------------------------------------------------------
revoke execute on function
  public.atlas_create_invite(text, text, text), public.atlas_create_shareable_invite(text, text),
  public.atlas_read_invite(uuid), public.atlas_accept_invite(uuid, text),
  public.atlas_revoke_invite(uuid), public.atlas_connections_home(), public.atlas_retention_sweep()
from public, anon, authenticated;

grant execute on function
  public.atlas_create_invite(text, text, text), public.atlas_create_shareable_invite(text, text),
  public.atlas_read_invite(uuid), public.atlas_accept_invite(uuid, text),
  public.atlas_revoke_invite(uuid), public.atlas_connections_home(), public.atlas_retention_sweep()
to authenticated;

commit;
