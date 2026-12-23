-- Existing installations only. Run as the table owner in Supabase SQL Editor.
begin;
grant usage on schema public to service_role;
grant select on public.admins to service_role;
grant select, insert, update, delete on public.companies to service_role;
grant select, insert, update on public.profiles to service_role;
grant select, insert on public.audit_log to service_role;
commit;

select current_user as editor_role,
  pg_get_userbyid(relowner) as table_owner,
  has_table_privilege(current_user, oid, 'INSERT') as editor_can_insert,
  has_table_privilege('service_role', oid, 'SELECT') as server_can_read,
  relrowsecurity as rls_enabled
from pg_class where oid = 'public.admins'::regclass;
