-- İki üyenin ortak kaydı: işaretler ve notlar. Her şey ayrı anahtarda durur, son yazan geçerlidir.
-- Anahtar örnekleri: adim:2026-12-28:G1, not:2026-12-28:<kişi>
create table public.kayit (
  anahtar text primary key check (anahtar ~ '^[a-z]{2,20}:[A-Za-z0-9:_-]{1,100}$'),
  deger jsonb not null check (jsonb_typeof(deger) = 'object' and length(deger::text) <= 20000),
  kullanici uuid not null references public.uyeler (kullanici),
  zaman timestamptz not null
);
create table public.kayit_gecmisi (
  id bigint generated always as identity primary key,
  anahtar text not null,
  deger jsonb not null,
  kullanici uuid not null,
  zaman timestamptz not null
);
create index on public.kayit_gecmisi (anahtar, id desc);

alter table public.kayit enable row level security;
alter table public.kayit_gecmisi enable row level security;
create policy "üyeler okur" on public.kayit for select to authenticated using (ozel.uye_mi());
create policy "üyeler okur" on public.kayit_gecmisi for select to authenticated using (ozel.uye_mi());
revoke all on public.kayit, public.kayit_gecmisi from anon, authenticated;
grant select on public.kayit, public.kayit_gecmisi to authenticated;
grant select on public.kayit, public.kayit_gecmisi to service_role;

-- Cihaz, değişikliğin kaç milisaniye önce yapıldığını bildirir. Böylece internetsizken yapılan eski
-- değişiklik yenisini ezmez, saati yanlış olan cihaz da sırayı bozamaz. Geçerli kalan satır döner.
create function public.kayit_yaz(anahtar text, deger jsonb, once_ms bigint default 0) returns public.kayit
language plpgsql security definer set search_path = ''
as $$
declare
  ben uuid := auth.uid();
  an timestamptz := clock_timestamp() - make_interval(secs => greatest(0, coalesce(once_ms, 0)) / 1000.0);
  eski public.kayit;
  son public.kayit;
begin
  if not ozel.uye_mi() then
    raise exception 'yetkisiz' using errcode = '42501';
  end if;
  if anahtar like 'not:%' and split_part(anahtar, ':', 3) <> ben::text then
    raise exception 'başkasının notu' using errcode = '22023';
  end if;
  perform pg_advisory_xact_lock(hashtextextended(kayit_yaz.anahtar, 0));
  select * into eski from public.kayit k where k.anahtar = kayit_yaz.anahtar;
  if found then
    if eski.zaman > an or eski.deger = kayit_yaz.deger then return eski; end if;
    -- Yazılırken art arda kaydedilen not geçmişi doldurmasın.
    if eski.kullanici <> ben or eski.zaman < an - interval '5 minutes' then
      insert into public.kayit_gecmisi (anahtar, deger, kullanici, zaman) values (eski.anahtar, eski.deger, eski.kullanici, eski.zaman);
    end if;
  end if;
  insert into public.kayit as k values (kayit_yaz.anahtar, kayit_yaz.deger, ben, an)
  on conflict on constraint kayit_pkey do update set deger = excluded.deger, kullanici = excluded.kullanici, zaman = excluded.zaman
  returning * into son;
  return son;
end $$;
revoke all on function public.kayit_yaz(text, jsonb, bigint) from public, anon;
grant execute on function public.kayit_yaz(text, jsonb, bigint) to authenticated;

alter publication supabase_realtime add table public.kayit;
