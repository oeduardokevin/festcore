-- Harden public buckets so URLs can keep working without exposing object listing
-- or broad authenticated ALL access through the Storage API.

DROP POLICY IF EXISTS "Allow payment proof uploads" ON storage.objects;

CREATE POLICY "payment_proofs_tenant_members_insert"
ON storage.objects
FOR INSERT
TO authenticated
WITH CHECK (
  bucket_id = 'payment-proofs'
  AND EXISTS (
    SELECT 1
    FROM public.tenant_members tm
    WHERE tm.user_id = auth.uid()
      AND tm.tenant_id::text = (storage.foldername(name))[1]
      AND COALESCE(tm.is_active, true)
  )
);

CREATE POLICY "payment_proofs_tenant_members_select"
ON storage.objects
FOR SELECT
TO authenticated
USING (
  bucket_id = 'payment-proofs'
  AND (
    public.is_platform_admin()
    OR EXISTS (
      SELECT 1
      FROM public.tenant_members tm
      WHERE tm.user_id = auth.uid()
        AND tm.tenant_id::text = (storage.foldername(name))[1]
        AND COALESCE(tm.is_active, true)
    )
  )
);

CREATE POLICY "payment_proofs_platform_admins_delete"
ON storage.objects
FOR DELETE
TO authenticated
USING (
  bucket_id = 'payment-proofs'
  AND public.is_platform_admin()
);

DROP POLICY IF EXISTS "Public can read tenant assets" ON storage.objects;
DROP POLICY IF EXISTS "Public can view tenant assets" ON storage.objects;
DROP POLICY IF EXISTS "Public read tenant assets" ON storage.objects;
DROP POLICY IF EXISTS "Authenticated users can delete tenant assets" ON storage.objects;
DROP POLICY IF EXISTS "Authenticated users can update tenant assets" ON storage.objects;
DROP POLICY IF EXISTS "Authenticated users can upload tenant assets" ON storage.objects;
DROP POLICY IF EXISTS "Tenant owners can delete assets" ON storage.objects;
DROP POLICY IF EXISTS "Tenant owners can update assets" ON storage.objects;
DROP POLICY IF EXISTS "Tenant owners can upload assets" ON storage.objects;

CREATE POLICY "tenant_assets_members_insert"
ON storage.objects
FOR INSERT
TO authenticated
WITH CHECK (
  bucket_id = 'tenant-assets'
  AND EXISTS (
    SELECT 1
    FROM public.tenant_members tm
    WHERE tm.user_id = auth.uid()
      AND tm.tenant_id::text = (storage.foldername(name))[1]
      AND COALESCE(tm.is_active, true)
  )
);

CREATE POLICY "tenant_assets_members_select"
ON storage.objects
FOR SELECT
TO authenticated
USING (
  bucket_id = 'tenant-assets'
  AND EXISTS (
    SELECT 1
    FROM public.tenant_members tm
    WHERE tm.user_id = auth.uid()
      AND tm.tenant_id::text = (storage.foldername(name))[1]
      AND COALESCE(tm.is_active, true)
  )
);

CREATE POLICY "tenant_assets_members_update"
ON storage.objects
FOR UPDATE
TO authenticated
USING (
  bucket_id = 'tenant-assets'
  AND EXISTS (
    SELECT 1
    FROM public.tenant_members tm
    WHERE tm.user_id = auth.uid()
      AND tm.tenant_id::text = (storage.foldername(name))[1]
      AND COALESCE(tm.is_active, true)
  )
)
WITH CHECK (
  bucket_id = 'tenant-assets'
  AND EXISTS (
    SELECT 1
    FROM public.tenant_members tm
    WHERE tm.user_id = auth.uid()
      AND tm.tenant_id::text = (storage.foldername(name))[1]
      AND COALESCE(tm.is_active, true)
  )
);

CREATE POLICY "tenant_assets_members_delete"
ON storage.objects
FOR DELETE
TO authenticated
USING (
  bucket_id = 'tenant-assets'
  AND EXISTS (
    SELECT 1
    FROM public.tenant_members tm
    WHERE tm.user_id = auth.uid()
      AND tm.tenant_id::text = (storage.foldername(name))[1]
      AND COALESCE(tm.is_active, true)
  )
);
