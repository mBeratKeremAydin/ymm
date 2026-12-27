-- Ders içeriği: üyeler yalnız okur, yükleme betiği gizli anahtarla yazar.
create table public.icerik_gun (
  tarih date primary key,
  tur text not null check (tur in ('konu', 'haftasonu', 'kamp', 'tatil')),
  ders text[] not null default '{}',
  veri jsonb not null
);
create table public.icerik_konu (
  kod text primary key,
  ders text not null,
  sira int not null,
  veri jsonb not null
);
create table public.icerik_soru (
  id text primary key,
  ders text not null,
  yil int,
  konular text[] not null,
  veri jsonb not null
);
create index on public.icerik_soru using gin (konular);
create table public.icerik_dosya (
  yol text primary key,
  tarih date references public.icerik_gun (tarih) on delete cascade,
  no int not null,
  ad text not null,
  sayfa int not null,
  boyut int not null,
  ozet text not null,
  -- Dosyanın nerede durduğu: ileride 'yerel' olursa uygulama bilgisayardaki klasörden açar.
  yer text not null default 'bulut' check (yer in ('bulut', 'yerel')),
  unique (tarih, no)
);
create table public.icerik_genel (ad text primary key, veri jsonb not null);

do $$ declare t text; begin
  foreach t in array array['icerik_gun', 'icerik_konu', 'icerik_soru', 'icerik_dosya', 'icerik_genel'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('create policy "üyeler okur" on public.%I for select to authenticated using ((select ozel.uye_mi()))', t);
    execute format('grant select on public.%I to authenticated', t);
    execute format('grant select, insert, update, delete on public.%I to service_role', t);
  end loop;
end $$;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('paketler', 'paketler', false, 52428800, array['application/pdf']);
create policy "üyeler paketleri okur" on storage.objects for select to authenticated
  using (bucket_id = 'paketler' and (select ozel.uye_mi()));
