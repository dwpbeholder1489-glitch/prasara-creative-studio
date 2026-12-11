begin;

create or replace function studio_private.enforce_owner_signup()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  email_address text := lower(btrim(new.email));
begin
  if new.is_anonymous is true or email_address is null then
    raise exception 'Private registration only' using errcode = '42501';
  end if;

  if tg_op = 'UPDATE' then
    if new.email is distinct from old.email or new.is_anonymous is distinct from old.is_anonymous then
      raise exception 'Private registration only' using errcode = '42501';
    end if;
    return new;
  end if;

  -- Auth still requires the recipient to verify ownership of the email address.
  if not exists (
    select 1 from studio_private.owner_signup_allowlist where email = email_address and expires_at > now()
  ) and not exists (
    select 1 from studio_private.team_invitations where email = email_address and expires_at > now()
  ) then
    raise exception 'Private registration only' using errcode = '42501';
  end if;

  new.raw_user_meta_data := new.raw_user_meta_data - 'owner_activation';
  return new;
end
$$;

commit;
