-- Fixes for multi-tenant onboarding and public tenant lookup.

-- A signed-in user must be able to create their first tenant during registration.
DROP POLICY IF EXISTS "Authenticated users can create tenants" ON public.tenants;
CREATE POLICY "Authenticated users can create tenants"
  ON public.tenants FOR INSERT
  TO authenticated
  WITH CHECK (auth.uid() IS NOT NULL);

CREATE OR REPLACE FUNCTION public.tenant_has_no_members(p_tenant_id uuid)
RETURNS boolean
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT NOT EXISTS (
    SELECT 1
    FROM public.tenant_members tm
    WHERE tm.tenant_id = p_tenant_id
  );
$$;

-- Allow the newly registered user to create the first membership for the tenant
-- they just inserted. Existing tenants still require the regular member/admin flow.
DROP POLICY IF EXISTS "Users can create first own membership" ON public.tenant_members;
CREATE POLICY "Users can create first own membership"
  ON public.tenant_members FOR INSERT
  TO authenticated
  WITH CHECK (
    user_id = auth.uid()
    AND role = 'owner'
    AND public.tenant_has_no_members(tenant_id)
  );

CREATE OR REPLACE FUNCTION public.get_public_tenant_by_slug(p_slug text)
RETURNS TABLE (
  id uuid,
  name text,
  slug text,
  logo_url text,
  phone text,
  email text,
  city text,
  state text
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT
    t.id,
    t.name,
    t.slug,
    t.logo_url,
    t.phone,
    t.email,
    t.city,
    t.state
  FROM public.tenants t
  WHERE t.slug = p_slug
    AND t.is_active = true
  LIMIT 1;
$$;

GRANT EXECUTE ON FUNCTION public.get_public_tenant_by_slug(text) TO anon, authenticated;
