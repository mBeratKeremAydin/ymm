-- Gün sonu raporları. Üyeler okur ve ekler; dosya değiştirilemez ve silinemez, kaldırılan rapor yalnız listeden çıkar.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('raporlar', 'raporlar', false, 20971520, array['application/pdf']);

create policy "üyeler raporları okur" on storage.objects for select to authenticated
  using (bucket_id = 'raporlar' and ozel.uye_mi());
create policy "üyeler rapor ekler" on storage.objects for insert to authenticated
  with check (bucket_id = 'raporlar' and ozel.uye_mi() and name ~ '^\d{4}-\d{2}-\d{2}/[0-9a-f]{16}\.pdf$');
