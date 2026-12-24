begin;

-- Account-level operations that the privacy page promises and the Data API cannot provide.
--
-- atlas_private has no RLS policies and is not exposed to PostgREST on purpose, so every
-- statement here is a security-definer function scoped to auth.uid(). Without these,
-- /api/user/export and /api/user/delete queried the schema directly, were denied, discarded
-- the error, and answered HTTP 200 — a portability request that returned nothing and a
-- deletion that reported success while keeping every row.
--
-- Requires 202612240002_shareable_invites_and_retention.sql (the `shareable` column).

-- ---------------------------------------------------------------------------
-- 1. Removing a confirmed connection. The privacy page offered this right and no
--    function existed to honour it. Either party may dissolve the link; the pair
--    index then permits a fresh invitation later. Requires atlas_connections_home()
--    from 202612240002 to render the result.
-- ---------------------------------------------------------------------------
create or replace function public.atlas_revoke_connection(p_id uuid) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  delete from atlas_private.connections
    where id = p_id and auth.uid() in (inviter_id, recipient_id);
  return found;
end;
$$;

-- ---------------------------------------------------------------------------
-- 2. Portability and erasure. atlas_private is intentionally invisible to the Data API,
--    so the /api/user routes must go through these instead of table queries.
-- ---------------------------------------------------------------------------
create or replace function public.atlas_export_data() returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'profile', (select to_jsonb(pp) from atlas_private.people pp where pp.user_id = auth.uid()),
    'connections', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', c.id, 'inviter_id', c.inviter_id, 'recipient_id', c.recipient_id,
        'other_name', p.display_name, 'relation', c.relation,
        'from_me', c.inviter_id = auth.uid(), 'created_at', c.created_at
      ) order by c.created_at, c.id)
      from atlas_private.connections c
      join atlas_private.people p on p.user_id = case when c.inviter_id = auth.uid() then c.recipient_id else c.inviter_id end
      where auth.uid() in (c.inviter_id, c.recipient_id)
    ), '[]'::jsonb),
    'invites', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', i.id, 'relation', i.relation, 'shareable', i.shareable, 'state', i.state,
        'recipient_email', i.recipient_email, 'created_at', i.created_at, 'expires_at', i.expires_at
      ) order by i.created_at, i.id)
      from atlas_private.invites i where i.inviter_id = auth.uid()
    ), '[]'::jsonb),
    'format', 'family-atlas/1'
  )
$$;

create or replace function public.atlas_delete_account() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  caller uuid := auth.uid();
  removed_invites integer := 0;
  removed_connections integer := 0;
  removed_profile integer := 0;
begin
  if caller is null then raise exception using errcode = '42501', message = 'Authentication required'; end if;
  -- Explicit order, so the counts are trustworthy. The foreign keys from invites and
  -- connections to people(user_id) cascade, so deleting the profile row alone would
  -- also clear both child tables.
  delete from atlas_private.invites where inviter_id = caller;
  get diagnostics removed_invites = row_count;
  delete from atlas_private.connections where caller in (inviter_id, recipient_id);
  get diagnostics removed_connections = row_count;
  delete from atlas_private.people where user_id = caller;
  get diagnostics removed_profile = row_count;
  -- The upstream identity (the Google/Facebook user) is out of reach without a
  -- service-role key, which this app deliberately never holds. See README.
  return jsonb_build_object(
    'invites_removed', removed_invites,
    'connections_removed', removed_connections,
    'profile_removed', removed_profile,
    'auth_user_removed', false
  );
end;
$$;

-- ---------------------------------------------------------------------------
-- 3. Execute rights: authenticated only, never anon.
-- ---------------------------------------------------------------------------
revoke execute on function
  public.atlas_revoke_connection(uuid), public.atlas_export_data(), public.atlas_delete_account()
from public, anon, authenticated;

grant execute on function
  public.atlas_revoke_connection(uuid), public.atlas_export_data(), public.atlas_delete_account()
to authenticated;

commit;
