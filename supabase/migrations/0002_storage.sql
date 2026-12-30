-- ===========================================================================
-- Invoices Master — private PDF storage
-- ===========================================================================

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('invoice-pdfs', 'invoice-pdfs', false, 20971520, array['application/pdf'])
on conflict (id) do update
  set public = false,
      file_size_limit = 20971520,
      allowed_mime_types = array['application/pdf'];

-- Objects live under <user_id>/<invoice_id>/<file>.pdf
drop policy if exists "invoice_pdfs_owner_select" on storage.objects;
create policy "invoice_pdfs_owner_select" on storage.objects
  for select to authenticated
  using (
    bucket_id = 'invoice-pdfs'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

drop policy if exists "invoice_pdfs_owner_insert" on storage.objects;
create policy "invoice_pdfs_owner_insert" on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'invoice-pdfs'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

drop policy if exists "invoice_pdfs_owner_update" on storage.objects;
create policy "invoice_pdfs_owner_update" on storage.objects
  for update to authenticated
  using (
    bucket_id = 'invoice-pdfs'
    and (storage.foldername(name))[1] = auth.uid()::text
  )
  with check (
    bucket_id = 'invoice-pdfs'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

drop policy if exists "invoice_pdfs_owner_delete" on storage.objects;
create policy "invoice_pdfs_owner_delete" on storage.objects
  for delete to authenticated
  using (
    bucket_id = 'invoice-pdfs'
    and (storage.foldername(name))[1] = auth.uid()::text
  );
