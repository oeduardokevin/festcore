-- Allow platform admins to load the global admin dashboard.
-- Normal tenant users still only see their own tenant through the existing member policy.

DROP POLICY IF EXISTS "tenants_select_platform_admins" ON public.tenants;
DROP POLICY IF EXISTS "tenant_members_select_platform_admins" ON public.tenant_members;

CREATE POLICY "tenants_select_platform_admins"
  ON public.tenants
  FOR SELECT
  TO authenticated
  USING (public.is_platform_admin());

CREATE POLICY "tenant_members_select_platform_admins"
  ON public.tenant_members
  FOR SELECT
  TO authenticated
  USING (public.is_platform_admin());
