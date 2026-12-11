-- Seed studio_private.owner_signup_allowlist manually with the approved
-- owner email, on the dedicated project, outside version control.
begin;
create table studio_private.owner_signup_allowlist (
  email text primary key check (email = lower(btrim(email)) and length(email) between 3 and 254),
  activation_digest bytea not null check (octet_length(activation_digest)=32),
  expires_at timestamptz not null
);
alter table studio_private.owner_signup_allowlist enable row level security;
revoke all on studio_private.owner_signup_allowlist from public, anon, authenticated;

create function studio_private.enforce_owner_signup() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if new.is_anonymous is true or new.email is null or not exists(
    select 1 from studio_private.owner_signup_allowlist a where a.email = lower(btrim(new.email))
  ) then
    raise exception 'Private activation only' using errcode = '42501';
  end if;
  if tg_op = 'INSERT' then
    if not exists (
      select 1 from studio_private.owner_signup_allowlist a
      where a.email = lower(btrim(new.email)) and a.expires_at > now()
        and a.activation_digest = pg_catalog.sha256(pg_catalog.convert_to(coalesce(new.raw_user_meta_data->>'owner_activation',''),'UTF8'))
    ) then raise exception 'Private activation only' using errcode = '42501'; end if;
    new.raw_user_meta_data := new.raw_user_meta_data - 'owner_activation';
  end if;
  return new;
end
$$;
revoke all on function studio_private.enforce_owner_signup() from public, anon, authenticated;
create trigger studio_private_signup
before insert or update of email, is_anonymous on auth.users
for each row execute function studio_private.enforce_owner_signup();
commit;
