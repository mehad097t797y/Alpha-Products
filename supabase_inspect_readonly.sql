-- READ-ONLY inspection queries (change nothing). Run in SQL Editor and compare with what this frontend expects.
select table_name, column_name, data_type, is_nullable from information_schema.columns
 where table_schema='public' and table_name in ('profiles','products','product_images','similar_products','wishlist','product_likes','reviews','orders','whatsapp_contacts','coupons','banners','social_links','blocked_users')
 order by table_name, ordinal_position;
select tablename, policyname, cmd, roles, qual, with_check from pg_policies where schemaname in ('public','storage') order by schemaname, tablename, policyname;
select conrelid::regclass as tbl, conname, pg_get_constraintdef(oid) from pg_constraint where connamespace='public'::regnamespace and contype in ('c','f','u') order by 1,2;
select p.proname, pg_get_function_identity_arguments(p.oid) from pg_proc p where pronamespace='public'::regnamespace order by 1;
