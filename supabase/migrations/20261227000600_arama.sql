-- Genel arama: soru metinleri ve ders dosyalarının sayfaları. araclar/arama.mjs doldurur.
create table public.arama (
  id text primary key,
  tur text not null check (tur in ('soru', 'sayfa')),
  ders text not null,
  konular text[] not null default '{}',
  yil int,
  baslik text not null,
  metin text not null,
  -- Türkçe harfleri sadeleşmiş metin, asıl metinle aynı uzunlukta
  sade text not null check (length(sade) = length(metin)),
  hedef jsonb,
  ozet text not null,
  ts tsvector generated always as (to_tsvector('simple', sade)) stored
);
create index on public.arama using gin (ts);
alter table public.arama enable row level security;
create policy "üyeler okur" on public.arama for select to authenticated using ((select ozel.uye_mi()));
revoke all on public.arama from anon, authenticated;
grant select on public.arama to authenticated;
grant select, insert, update, delete on public.arama to service_role;

create function public.ara(sorgu text, ilk text, tur_ text, ders_ text default null, yil_ int default null, sinir int default 30)
returns table (id text, ders text, konular text[], yil int, baslik text, parca text, hedef jsonb)
language sql stable security invoker set search_path = ''
as $$
  select a.id, a.ders, a.konular, a.yil, a.baslik,
    substr(a.metin, greatest(1, strpos(' ' || a.sade, ' ' || ilk) - 60), 240), a.hedef
  from (
    select b.id, ts_rank_cd(b.ts, to_tsquery('simple', sorgu), 1) puan
    from public.arama b
    where b.ts @@ to_tsquery('simple', sorgu) and b.tur = tur_
      and (ders_ is null or b.ders = ders_) and (yil_ is null or b.yil = yil_)
    order by puan desc, b.yil desc nulls last, b.id
    limit least(greatest(sinir, 1), 100)
  ) s join public.arama a on a.id = s.id
  order by s.puan desc, a.yil desc nulls last, a.id
$$;
revoke all on function public.ara(text, text, text, text, int, int) from public, anon;
grant execute on function public.ara(text, text, text, text, int, int) to authenticated;

-- Soru kimliklerinde "#", "." gibi işaretler var: soru:G2026-1#2
alter table public.kayit drop constraint kayit_anahtar_check;
alter table public.kayit add constraint kayit_anahtar_check
  check (anahtar ~ '^[a-z]{2,20}:[A-Za-z0-9:_-]{1,100}$' or anahtar ~ '^soru:[^[:cntrl:]]{1,60}$');
