-- =====================================================================
-- supabase_additional_migrations.sql   (ADDITIVE + IDEMPOTENT — run ONCE)
-- Run in: Supabase Dashboard → SQL Editor, on the EXISTING project.
--
-- This file does NOT touch: existing tables' data, the Owner account,
-- existing RLS policies, existing functions, or Storage policies.
-- It only ADDS: 1 private table, 1 trigger, and SECURITY DEFINER functions.
-- Safe to re-run (create-if-not-exists / create-or-replace / drop-own-object).
--
-- WHY EACH PART EXISTS (limitation of the existing schema it resolves):
--  A. profile_private + trigger : profiles has no email column, and adding one
--     to profiles would expose it to anyone who can read profiles (e.g. Admins).
--     A separate owner-only table keeps emails visible to the Owner ONLY.
--  B. get_public_contacts()      : anon users cannot read other profiles, so the
--     WhatsApp picker cannot show avatar/name/number. Exposes ONLY those fields.
--  C. get_public_reviews(), get_product_stats(), get_best_sellers():
--     public reviews need reviewer first name + avatar (profiles are private),
--     like counts/average ratings need aggregation across other users' rows,
--     and best-sellers need counts over orders. All return aggregates only.
--  D. quote_order(), place_whatsapp_order(): the client can NOT be trusted to
--     compute price/discount. These re-check product price, availability,
--     coupon validity/min-purchase/expiry and the active contact ON THE SERVER,
--     and record the order with status 'requested' (NOT a paid/confirmed sale).
--  E. get_profile_directory(), owner_list_accounts(), owner_set_role(),
--     owner_set_blocked(), staff_save_profile(): Admin Product Records need
--     creator names/pictures; the Owner needs email lookup, promote/demote,
--     block/unblock with side effects (deactivate WhatsApp contact) done
--     atomically; Admins need to edit ONLY their own contact.
--  F. (optional) banners.description : the demo hero banner has a description
--     line but the banners table has no such column. See bottom of file.
-- =====================================================================

-- ---------- A. Owner-only private email table ----------
create table if not exists public.profile_private (
  user_id    uuid primary key references auth.users(id) on delete cascade,
  email      text,
  updated_at timestamptz not null default now()
);
alter table public.profile_private enable row level security;
revoke all on public.profile_private from anon, authenticated;
grant select on public.profile_private to authenticated;
drop policy if exists profile_private_owner_select on public.profile_private;
create policy profile_private_owner_select on public.profile_private
  for select to authenticated using (public.is_owner());

insert into public.profile_private (user_id, email)
select id, email from auth.users
on conflict (user_id) do update set email = excluded.email, updated_at = now();

create or replace function public.sync_profile_private_email()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.profile_private (user_id, email) values (new.id, new.email)
  on conflict (user_id) do update set email = excluded.email, updated_at = now();
  return new;
end $$;

drop trigger if exists zz_sync_profile_private_email on auth.users;
create trigger zz_sync_profile_private_email
  after insert or update of email on auth.users
  for each row execute function public.sync_profile_private_email();

-- ---------- B. Public WhatsApp contacts (Owner first) ----------
create or replace function public.get_public_contacts()
returns table (id text, display_name text, whatsapp_number text, avatar_url text, is_owner boolean, sort_order int)
language sql stable security definer set search_path = public as $$
  select c.id::text, c.display_name::text, c.whatsapp_number::text, p.avatar_url::text,
         c.is_owner, coalesce(c.sort_order, 0)::int
  from public.whatsapp_contacts c
  left join public.profiles p on p.id = c.profile_id
  where c.is_active and coalesce(p.is_blocked, false) = false
  order by c.is_owner desc, c.sort_order asc, c.created_at asc;
$$;

-- ---------- C. Public aggregates (no private data) ----------
create or replace function public.get_public_reviews(p_product_id text default null, p_limit int default 50)
returns table (id text, product_id text, rating int, review_text text, created_at timestamptz,
               reviewer_name text, reviewer_avatar text, is_mine boolean)
language sql stable security definer set search_path = public as $$
  select r.id::text, r.product_id::text, r.rating::int, r.review_text::text, r.created_at,
         coalesce(nullif(split_part(trim(p.full_name), ' ', 1), ''), 'Customer')::text,
         p.avatar_url::text,
         (r.user_id = auth.uid())
  from public.reviews r
  left join public.profiles p on p.id = r.user_id
  where r.is_visible and (p_product_id is null or r.product_id::text = p_product_id)
  order by r.created_at desc
  limit least(greatest(coalesce(p_limit, 50), 1), 200);
$$;

create or replace function public.get_product_stats(p_product_id text default null)
returns table (product_id text, avg_rating numeric, review_count int, like_count int)
language sql stable security definer set search_path = public as $$
  select p.id::text,
    coalesce((select round(avg(r.rating)::numeric, 1) from public.reviews r where r.product_id = p.id and r.is_visible), 0),
    coalesce((select count(*)::int from public.reviews r where r.product_id = p.id and r.is_visible), 0),
    coalesce((select count(*)::int from public.product_likes l where l.product_id = p.id), 0)
  from public.products p
  where p.is_active and (p_product_id is null or p.id::text = p_product_id);
$$;

-- Counts only orders the staff moved past 'requested'. Adjust the status list
-- below if your orders.status vocabulary differs.
create or replace function public.get_best_sellers(p_limit int default 6)
returns table (product_id text, units bigint)
language sql stable security definer set search_path = public as $$
  select o.product_id::text, sum(o.quantity)::bigint
  from public.orders o join public.products p on p.id = o.product_id
  where p.is_active and o.status::text in ('confirmed', 'completed', 'delivered')
  group by o.product_id
  order by sum(o.quantity) desc
  limit least(greatest(coalesce(p_limit, 6), 1), 24);
$$;

-- ---------- D. Server-side price / coupon verification + order intent ----------
create or replace function public.quote_order(p_product_id text, p_coupon_code text default null, p_quantity int default 1)
returns table (ok boolean, message text, unit_price numeric, discount numeric, final_total numeric, coupon_code text)
language plpgsql security definer set search_path = public as $$
declare
  v_p record; v_c record; v_sub numeric; v_disc numeric := 0; v_code text := nullif(upper(trim(coalesce(p_coupon_code, ''))), '');
begin
  if auth.uid() is null then raise exception 'Please log in first.'; end if;
  if exists (select 1 from public.profiles where id = auth.uid() and is_blocked) then raise exception 'This account is blocked.'; end if;
  if p_quantity is null or p_quantity < 1 or p_quantity > 10 then raise exception 'Invalid quantity.'; end if;

  select * into v_p from public.products where id::text = p_product_id and is_active;
  if not found then return query select false, 'This product is not available.', 0::numeric, 0::numeric, 0::numeric, null::text; return; end if;
  if v_p.availability::text <> 'available' then
    return query select false, 'This product is out of stock.', v_p.price::numeric, 0::numeric, 0::numeric, null::text; return;
  end if;
  v_sub := round(v_p.price::numeric * p_quantity, 2);

  if v_code is not null then
    select * into v_c from public.coupons where upper(code) = v_code;
    if not found or not v_c.is_active then
      return query select false, 'Invalid coupon code.', v_p.price::numeric, 0::numeric, v_sub, null::text; return; end if;
    if v_c.expires_at is not null and v_c.expires_at < now() then
      return query select false, 'This coupon has expired.', v_p.price::numeric, 0::numeric, v_sub, null::text; return; end if;
    if v_c.min_purchase is not null and v_sub < v_c.min_purchase then
      return query select false, 'Minimum purchase for this coupon is ' || v_c.min_purchase::text || '.', v_p.price::numeric, 0::numeric, v_sub, null::text; return; end if;
    if v_c.discount_type::text = 'percent' then
      v_disc := round(v_sub * least(greatest(v_c.discount_value::numeric, 0), 100) / 100, 2);
    else
      v_disc := least(greatest(v_c.discount_value::numeric, 0), v_sub);
    end if;
  end if;

  return query select true, case when v_code is null then 'OK' else 'Coupon applied.' end,
                v_p.price::numeric, v_disc, greatest(0, v_sub - v_disc), case when v_code is null then null else v_c.code::text end;
end $$;

create or replace function public.place_whatsapp_order(p_product_id text, p_contact_id text, p_coupon_code text default null, p_quantity int default 1)
returns table (order_id text, product_name text, unit_price numeric, final_total numeric, coupon_code text, whatsapp_number text, contact_name text)
language plpgsql security definer set search_path = public as $$
declare
  v_q record; v_p record; v_ct record; v_id text;
begin
  select * into v_q from public.quote_order(p_product_id, p_coupon_code, p_quantity);
  if not v_q.ok then raise exception '%', v_q.message; end if;
  select * into v_p from public.products where id::text = p_product_id;
  select c.* into v_ct from public.whatsapp_contacts c left join public.profiles pr on pr.id = c.profile_id
   where c.id::text = p_contact_id and c.is_active and coalesce(pr.is_blocked, false) = false;
  if not found then raise exception 'This WhatsApp contact is not available.'; end if;

  insert into public.orders (customer_id, product_id, selected_contact_id, quantity, unit_price, coupon_code, final_total, status)
  values (auth.uid(), v_p.id, v_ct.id, p_quantity, v_q.unit_price, v_q.coupon_code, v_q.final_total, 'requested')
  returning id::text into v_id;

  return query select v_id, v_p.name::text, v_q.unit_price, v_q.final_total, v_q.coupon_code, v_ct.whatsapp_number::text, v_ct.display_name::text;
end $$;

-- ---------- E. Staff / Owner helpers ----------
create or replace function public.get_profile_directory()
returns table (id text, full_name text, avatar_url text, role text)
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_admin_or_owner() then raise exception 'Not allowed.'; end if;
  return query select p.id::text, p.full_name::text, p.avatar_url::text, p.role::text from public.profiles p;
end $$;

create or replace function public.owner_list_accounts(p_search text default null, p_staff_only boolean default false)
returns table (id text, full_name text, avatar_url text, whatsapp_number text, role text, is_blocked boolean, email text, contact_active boolean)
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_owner() then raise exception 'Owner only.'; end if;
  return query
    select p.id::text, p.full_name::text, p.avatar_url::text, p.whatsapp_number::text, p.role::text, coalesce(p.is_blocked, false),
           pp.email::text, coalesce((select bool_or(c.is_active) from public.whatsapp_contacts c where c.profile_id = p.id), false)
    from public.profiles p left join public.profile_private pp on pp.user_id = p.id
    where (not p_staff_only or p.role::text in ('owner', 'admin'))
      and (p_search is null or trim(p_search) = '' or pp.email ilike '%' || trim(p_search) || '%' or p.full_name ilike '%' || trim(p_search) || '%')
    order by (p.role::text = 'owner') desc, (p.role::text = 'admin') desc, p.created_at desc
    limit 100;
end $$;

create or replace function public.owner_set_role(p_user_id text, p_role text)
returns void language plpgsql security definer set search_path = public as $$
declare v_t record;
begin
  if not public.is_owner() then raise exception 'Owner only.'; end if;
  if p_role not in ('admin', 'customer') then raise exception 'Invalid role.'; end if;
  select * into v_t from public.profiles where id::text = p_user_id;
  if not found then raise exception 'Account not found.'; end if;
  if v_t.role::text = 'owner' or v_t.id = auth.uid() then raise exception 'The Owner role cannot be changed.'; end if;
  if p_role = 'admin' and coalesce(v_t.is_blocked, false) then raise exception 'Unblock this account first.'; end if;

  execute format('update public.profiles set role = %L where id = %L', p_role, v_t.id);

  if p_role = 'admin' then
    if not exists (select 1 from public.whatsapp_contacts where profile_id = v_t.id)
       and nullif(trim(coalesce(v_t.whatsapp_number, '')), '') is not null then
      insert into public.whatsapp_contacts (profile_id, display_name, whatsapp_number, is_owner, is_active, sort_order)
      values (v_t.id, coalesce(nullif(trim(v_t.full_name), ''), 'Admin'), v_t.whatsapp_number, false, true,
              coalesce((select max(sort_order) from public.whatsapp_contacts), 0) + 1);
    else
      update public.whatsapp_contacts set is_active = true where profile_id = v_t.id and not is_owner
        and nullif(trim(coalesce(whatsapp_number, '')), '') is not null;
    end if;
  else
    -- demote: keep profile + product history, just hide from the public contact list
    update public.whatsapp_contacts set is_active = false where profile_id = v_t.id and not is_owner;
  end if;
end $$;

create or replace function public.owner_set_blocked(p_user_id text, p_blocked boolean, p_reason text default null)
returns void language plpgsql security definer set search_path = public as $$
declare v_t record;
begin
  if not public.is_owner() then raise exception 'Owner only.'; end if;
  select * into v_t from public.profiles where id::text = p_user_id;
  if not found then raise exception 'Account not found.'; end if;
  if v_t.role::text = 'owner' or v_t.id = auth.uid() then raise exception 'The Owner cannot be blocked.'; end if;
  update public.profiles set is_blocked = p_blocked where id = v_t.id;
  delete from public.blocked_users where user_id = v_t.id;
  if p_blocked then
    insert into public.blocked_users (user_id, reason, blocked_by) values (v_t.id, left(p_reason, 300), auth.uid());
    update public.whatsapp_contacts set is_active = false where profile_id = v_t.id and not is_owner;
  end if;
end $$;

-- Owner: edit any staff member. Admin: edit ONLY themself. Updates profile + WhatsApp contact.
create or replace function public.staff_save_profile(p_profile_id text, p_full_name text, p_whatsapp_number text,
  p_avatar_url text default null, p_is_active boolean default true, p_sort_order int default null)
returns void language plpgsql security definer set search_path = public as $$
declare v_t record; v_num text := regexp_replace(coalesce(p_whatsapp_number, ''), '[^0-9+]', '', 'g');
begin
  select * into v_t from public.profiles where id::text = p_profile_id;
  if not found then raise exception 'Account not found.'; end if;
  if v_t.role::text not in ('owner', 'admin') then raise exception 'Only staff accounts have a public contact.'; end if;
  if not (public.is_owner() or (public.current_user_role()::text = 'admin' and v_t.id = auth.uid())) then raise exception 'Not allowed.'; end if;
  if coalesce(trim(p_full_name), '') = '' then raise exception 'Name is required.'; end if;
  if v_num !~ '^\+?[0-9]{8,15}$' then raise exception 'Enter a valid WhatsApp number with country code.'; end if;
  if p_avatar_url is not null and p_avatar_url !~ '^https://' then raise exception 'Invalid picture URL.'; end if;

  update public.profiles set full_name = trim(p_full_name), whatsapp_number = v_num,
         avatar_url = coalesce(p_avatar_url, avatar_url) where id = v_t.id;

  if exists (select 1 from public.whatsapp_contacts where profile_id = v_t.id) then
    update public.whatsapp_contacts set display_name = trim(p_full_name), whatsapp_number = v_num,
           is_active = coalesce(p_is_active, true) and not coalesce(v_t.is_blocked, false),
           sort_order = case when public.is_owner() and p_sort_order is not null then p_sort_order else sort_order end
     where profile_id = v_t.id;
  else
    insert into public.whatsapp_contacts (profile_id, display_name, whatsapp_number, is_owner, is_active, sort_order)
    values (v_t.id, trim(p_full_name), v_num, v_t.role::text = 'owner', coalesce(p_is_active, true) and not coalesce(v_t.is_blocked, false),
            case when v_t.role::text = 'owner' then 0 else coalesce(p_sort_order, coalesce((select max(sort_order) from public.whatsapp_contacts), 0) + 1) end);
  end if;
end $$;

-- ---------- Grants (functions are NOT callable by PUBLIC by default) ----------
revoke all on function public.get_public_contacts()                         from public;
revoke all on function public.get_public_reviews(text, int)                 from public;
revoke all on function public.get_product_stats(text)                       from public;
revoke all on function public.get_best_sellers(int)                         from public;
revoke all on function public.quote_order(text, text, int)                  from public;
revoke all on function public.place_whatsapp_order(text, text, text, int)   from public;
revoke all on function public.get_profile_directory()                       from public;
revoke all on function public.owner_list_accounts(text, boolean)            from public;
revoke all on function public.owner_set_role(text, text)                    from public;
revoke all on function public.owner_set_blocked(text, boolean, text)        from public;
revoke all on function public.staff_save_profile(text, text, text, text, boolean, int) from public;

grant execute on function public.get_public_contacts()                       to anon, authenticated;
grant execute on function public.get_public_reviews(text, int)               to anon, authenticated;
grant execute on function public.get_product_stats(text)                     to anon, authenticated;
grant execute on function public.get_best_sellers(int)                       to anon, authenticated;
grant execute on function public.quote_order(text, text, int)                to authenticated;
grant execute on function public.place_whatsapp_order(text, text, text, int) to authenticated;
grant execute on function public.get_profile_directory()                     to authenticated;
grant execute on function public.owner_list_accounts(text, boolean)          to authenticated;
grant execute on function public.owner_set_role(text, text)                  to authenticated;
grant execute on function public.owner_set_blocked(text, boolean, text)      to authenticated;
grant execute on function public.staff_save_profile(text, text, text, text, boolean, int) to authenticated;
-- (Every privileged function re-checks is_owner()/is_admin_or_owner()/auth.uid() INSIDE the function.)

-- ---------- F. OPTIONAL: banner description column ----------
-- Only needed if you want the hero banner's description line. After running,
-- set BANNER_DESC:true in assets/js/store.js (CFG). Skip if you don't want it.
alter table public.banners add column if not exists description text;
