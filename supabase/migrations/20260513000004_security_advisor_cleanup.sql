-- Clean up remaining Supabase Advisor findings that are not part of public token flows.

ALTER VIEW public.tenants_trial_status SET (security_invoker = true);

DROP POLICY IF EXISTS "Tenant owners can update their tenant" ON public.tenants;
CREATE POLICY "Tenant owners can update their tenant"
ON public.tenants
FOR UPDATE
TO authenticated
USING (
  id IN (
    SELECT tm.tenant_id
    FROM public.tenant_members tm
    WHERE tm.user_id = auth.uid()
      AND tm.role = ANY (ARRAY['owner'::text, 'admin'::text])
      AND tm.is_active = true
  )
)
WITH CHECK (
  id IN (
    SELECT tm.tenant_id
    FROM public.tenant_members tm
    WHERE tm.user_id = auth.uid()
      AND tm.role = ANY (ARRAY['owner'::text, 'admin'::text])
      AND tm.is_active = true
  )
);

ALTER FUNCTION public.tenant_has_feature(uuid, text) SET search_path = public, pg_temp;
ALTER FUNCTION public.slugify_public(text) SET search_path = public, pg_temp;

REVOKE EXECUTE ON FUNCTION public.add_platform_admin_by_email(text) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.tenant_has_feature(uuid, text) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.slugify_public(text) FROM PUBLIC, anon, authenticated;

GRANT EXECUTE ON FUNCTION public.add_platform_admin_by_email(text) TO service_role;
GRANT EXECUTE ON FUNCTION public.tenant_has_feature(uuid, text) TO service_role;
GRANT EXECUTE ON FUNCTION public.slugify_public(text) TO service_role;
