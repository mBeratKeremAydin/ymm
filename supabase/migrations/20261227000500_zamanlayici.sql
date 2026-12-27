-- Bildirim zamanlayıcısı: beş dakikada bir ve rapor kaydedilince bildirim işlevini çağırır.
create extension if not exists pg_cron;
create extension if not exists pg_net;

-- Gönderilen her bildirim burada durur, aynısı iki kez gitmez.
create table public.bildirim_kaydi (
  anahtar text not null,
  kullanici uuid not null references public.uyeler (kullanici) on delete cascade,
  zaman timestamptz not null default now(),
  primary key (anahtar, kullanici)
);
alter table public.bildirim_kaydi enable row level security;
revoke all on public.bildirim_kaydi from anon, authenticated;
grant select, insert, update, delete on public.bildirim_kaydi to service_role;

-- İşlevi yalnız zamanlayıcının çağırabilmesi için anahtar. Burada üretilir, hiçbir yere yazılmaz.
select vault.create_secret(encode(extensions.gen_random_bytes(32), 'hex'), 'bildirim_anahtari');

create function public.zamanlayici_mi(anahtar text) returns boolean
language sql stable security definer set search_path = ''
as $$ select exists (select 1 from vault.decrypted_secrets where name = 'bildirim_anahtari' and decrypted_secret = anahtar) $$;
revoke all on function public.zamanlayici_mi(text) from public, anon, authenticated;
grant execute on function public.zamanlayici_mi(text) to service_role;

-- İşlevin adresi 'bildirim_adresi' adıyla saklanır; araclar/bildirim-yayinla.mjs yazar.
create function ozel.bildirim_cagir() returns void
language plpgsql security definer set search_path = ''
as $$
declare
  adres text := (select decrypted_secret from vault.decrypted_secrets where name = 'bildirim_adresi');
begin
  if adres is null then return; end if;
  perform net.http_post(
    url := adres,
    body := '{}'::jsonb,
    headers := jsonb_build_object('content-type', 'application/json', 'x-zamanlayici',
      (select decrypted_secret from vault.decrypted_secrets where name = 'bildirim_anahtari')),
    timeout_milliseconds := 20000);
end $$;
revoke all on function ozel.bildirim_cagir() from public, anon, authenticated;

create function ozel.rapor_haberi() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  perform ozel.bildirim_cagir();
  return null;
exception when others then
  -- Haber gidemese de rapor kaydı bozulmaz; zamanlayıcı sonraki turda gönderir.
  return null;
end $$;
revoke all on function ozel.rapor_haberi() from public, anon, authenticated;
create trigger rapor_haberi after insert on public.kayit
  for each row when (new.anahtar like 'rapor:%') execute function ozel.rapor_haberi();

select cron.schedule('bildirim', '*/5 * * * *', 'select ozel.bildirim_cagir()');
select cron.schedule('bildirim-temizlik', '17 0 * * *', $$delete from cron.job_run_details where end_time < now() - interval '3 days'$$);
