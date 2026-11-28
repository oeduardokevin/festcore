-- FestCore — Fotos e vídeos do espaço para o site público (tela "Site de reservas").
-- Bucket público para leitura; só membros da empresa enviam/apagam, sempre na pasta <tenant_id>/.

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES ('site-media', 'site-media', true, 52428800,
        ARRAY['image/jpeg','image/png','image/webp','image/gif','video/mp4','video/quicktime','video/webm'])
ON CONFLICT (id) DO UPDATE SET public = true, file_size_limit = EXCLUDED.file_size_limit, allowed_mime_types = EXCLUDED.allowed_mime_types;

DROP POLICY IF EXISTS "site_media_read" ON storage.objects;
CREATE POLICY "site_media_read" ON storage.objects FOR SELECT
  USING (bucket_id = 'site-media');

DROP POLICY IF EXISTS "site_media_insert" ON storage.objects;
CREATE POLICY "site_media_insert" ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'site-media' AND (storage.foldername(name))[1] IN (SELECT t::text FROM public.current_tenant_ids() t));

DROP POLICY IF EXISTS "site_media_update" ON storage.objects;
CREATE POLICY "site_media_update" ON storage.objects FOR UPDATE TO authenticated
  USING (bucket_id = 'site-media' AND (storage.foldername(name))[1] IN (SELECT t::text FROM public.current_tenant_ids() t));

DROP POLICY IF EXISTS "site_media_delete" ON storage.objects;
CREATE POLICY "site_media_delete" ON storage.objects FOR DELETE TO authenticated
  USING (bucket_id = 'site-media' AND (storage.foldername(name))[1] IN (SELECT t::text FROM public.current_tenant_ids() t));
