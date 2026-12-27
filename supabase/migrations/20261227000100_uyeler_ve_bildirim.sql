-- Üyeler: hesap açılmış olması yetmez, bu tabloda satırı olmayan hiçbir şeye erişemez.
create schema if not exists ozel;
revoke all on schema ozel from public, anon, authenticated;

create table public.uyeler (
  kullanici uuid primary key references auth.users (id) on delete cascade,
  ad text not null check (length(ad) between 1 and 60),
  rol text not null check (rol in ('calisan', 'takipci')),
  olusma timestamptz not null default now()
);

create function ozel.uye_mi() returns boolean
language sql stable security definer set search_path = ''
as $$ select exists (select 1 from public.uyeler where kullanici = (select auth.uid())) $$;
revoke all on function ozel.uye_mi() from public;
grant usage on schema ozel to authenticated;
grant execute on function ozel.uye_mi() to authenticated;

alter table public.uyeler enable row level security;
create policy "üyeler birbirini görür" on public.uyeler for select to authenticated using (ozel.uye_mi());
grant select on public.uyeler to authenticated;
grant select on public.uyeler to service_role;

create table public.bildirim_aboneligi (
  uc text primary key check (uc ~ '^https://' and length(uc) < 2000),
  kullanici uuid not null references public.uyeler (kullanici) on delete cascade,
  p256dh text not null check (length(p256dh) between 80 and 100),
  gizli text not null check (length(gizli) between 16 and 40),
  cihaz text not null check (cihaz in ('ios', 'android', 'mac', 'windows', 'diger')),
  olusma timestamptz not null default now(),
  son_basari timestamptz
);
create index on public.bildirim_aboneligi (kullanici);

alter table public.bildirim_aboneligi enable row level security;
create policy "kendi cihazları görünür" on public.bildirim_aboneligi for select to authenticated
  using (kullanici = (select auth.uid()) and ozel.uye_mi());
create policy "kendi cihazı silinir" on public.bildirim_aboneligi for delete to authenticated
  using (kullanici = (select auth.uid()) and ozel.uye_mi());
grant select, delete on public.bildirim_aboneligi to authenticated;
grant select, update, delete on public.bildirim_aboneligi to service_role;

-- Aynı cihazda hesap değişirse abonelik yeni hesaba geçer, eski hesabın bildirimi oraya gitmez.
create function public.abone_kaydet(uc text, p256dh text, gizli text, cihaz text) returns void
language plpgsql security definer set search_path = ''
as $$
begin
  if not ozel.uye_mi() then
    raise exception 'yetkisiz' using errcode = '42501';
  end if;
  insert into public.bildirim_aboneligi as b (uc, kullanici, p256dh, gizli, cihaz)
  values (abone_kaydet.uc, auth.uid(), abone_kaydet.p256dh, abone_kaydet.gizli, abone_kaydet.cihaz)
  on conflict on constraint bildirim_aboneligi_pkey do update
    set kullanici = excluded.kullanici, p256dh = excluded.p256dh, gizli = excluded.gizli, cihaz = excluded.cihaz;
end $$;
revoke all on function public.abone_kaydet(text, text, text, text) from public, anon;
grant execute on function public.abone_kaydet(text, text, text, text) to authenticated;
