begin;

-- Account registration is independent of team membership. Supabase Auth
-- verifies the email, and the existing bootstrap creates a personal workspace.
create or replace function studio_private.enforce_owner_signup()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.is_anonymous is true or nullif(btrim(new.email), '') is null then
    raise exception 'Email registration required' using errcode = '42501';
  end if;

  if tg_op = 'UPDATE' then
    if new.email is distinct from old.email or new.is_anonymous is distinct from old.is_anonymous then
      raise exception 'Email change is not available' using errcode = '42501';
    end if;
    return new;
  end if;

  new.raw_user_meta_data := new.raw_user_meta_data - 'owner_activation';
  return new;
end
$$;

alter function studio_private.enforce_owner_signup() rename to enforce_email_registration;

commit;
