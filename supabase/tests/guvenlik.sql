-- Güvenlik kurallarını geçici kayıtlarla dener, sonunda her şeyi geri alır.
-- Çalıştırma: npx supabase db query --remote -f supabase/tests/guvenlik.sql
begin;
insert into auth.users (id, aud, role) values
  ('00000000-0000-4000-8000-000000000001', 'authenticated', 'authenticated'),
  ('00000000-0000-4000-8000-000000000002', 'authenticated', 'authenticated'),
  ('00000000-0000-4000-8000-000000000003', 'authenticated', 'authenticated');
insert into public.uyeler (kullanici, ad, rol) values
  ('00000000-0000-4000-8000-000000000001', 'Deneme A', 'calisan'),
  ('00000000-0000-4000-8000-000000000002', 'Deneme B', 'takipci');
create temp table sonuc (ad text, gecti boolean);
grant all on sonuc to authenticated, anon;

set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-4000-8000-000000000001","role":"authenticated"}';
select public.abone_kaydet('https://deneme.test/1', repeat('a', 87), repeat('b', 22), 'ios');
insert into sonuc select 'üye üyeleri görür', count(*) >= 2 from public.uyeler;
insert into sonuc select 'üye kendi cihazını görür', count(*) = 1 from public.bildirim_aboneligi;
do $$ begin
  insert into public.bildirim_aboneligi values ('https://deneme.test/2', '00000000-0000-4000-8000-000000000002', repeat('a', 87), repeat('b', 22), 'ios');
  insert into sonuc values ('doğrudan abonelik yazılamaz', false);
exception when insufficient_privilege then insert into sonuc values ('doğrudan abonelik yazılamaz', true); end $$;
do $$ begin
  update public.uyeler set rol = 'takipci';
  insert into sonuc values ('üye rol değiştiremez', false);
exception when insufficient_privilege then insert into sonuc values ('üye rol değiştiremez', true); end $$;

insert into sonuc select 'üye işaret yazar', (public.kayit_yaz('adim:2000-01-01:X1', '{"t":true}')).deger = '{"t":true}';
insert into sonuc select 'üye kendi notunu yazar', (public.kayit_yaz('not:2000-01-01:00000000-0000-4000-8000-000000000001', '{"m":"a"}')).deger = '{"m":"a"}';
do $$ begin
  insert into public.kayit values ('adim:2000-01-01:X2', '{}', '00000000-0000-4000-8000-000000000002', now());
  insert into sonuc values ('kayıt doğrudan yazılamaz', false);
exception when insufficient_privilege then insert into sonuc values ('kayıt doğrudan yazılamaz', true); end $$;
do $$ begin
  perform public.kayit_yaz('Bozuk anahtar', '{}');
  insert into sonuc values ('bozuk anahtar yazılamaz', false);
exception when check_violation then insert into sonuc values ('bozuk anahtar yazılamaz', true); end $$;

set local request.jwt.claims = '{"sub":"00000000-0000-4000-8000-000000000002","role":"authenticated"}';
insert into sonuc select 'eski değişiklik yenisini ezmez', (public.kayit_yaz('adim:2000-01-01:X1', '{"t":false}', 60000)).deger = '{"t":true}';
insert into sonuc select 'diğer üye değiştirir', (public.kayit_yaz('adim:2000-01-01:X1', '{"t":false}')).kullanici = '00000000-0000-4000-8000-000000000002';
insert into sonuc select 'eski değer geçmişte durur', count(*) = 1 from public.kayit_gecmisi where anahtar = 'adim:2000-01-01:X1' and deger = '{"t":true}';
insert into sonuc select 'diğerinin notu okunur', count(*) = 1 from public.kayit where anahtar like 'not:2000-01-01:%';
do $$ begin
  perform public.kayit_yaz('not:2000-01-01:00000000-0000-4000-8000-000000000001', '{"m":"b"}');
  insert into sonuc values ('başkasının notu değişmez', false);
exception when invalid_parameter_value then insert into sonuc values ('başkasının notu değişmez', true); end $$;
insert into sonuc select 'başkasının cihazı görünmez', count(*) = 0 from public.bildirim_aboneligi;
select public.abone_kaydet('https://deneme.test/1', repeat('a', 87), repeat('b', 22), 'ios');
insert into sonuc select 'cihaz yeni hesaba geçer', count(*) = 1 from public.bildirim_aboneligi;

insert into sonuc select 'üye içeriği okur', (select count(*) from public.icerik_gun) = 85 and (select count(*) from public.icerik_konu) = 101 and (select count(*) from public.icerik_soru) = 1995;
insert into sonuc select 'üye arama yapar', count(*) between 1 and 5 from public.ara('kanun:*', 'kanun', 'sayfa', null, null, 5);
insert into sonuc select 'arama süzgeci çalışır', count(*) > 0 and bool_and(ders = 'V' and yil = 2024) from public.ara('vergi:*', 'vergi', 'soru', 'V', 2024, 100);
do $$ begin
  delete from public.arama;
  insert into sonuc values ('üye arama verisini silemez', false);
exception when insufficient_privilege then insert into sonuc values ('üye arama verisini silemez', true); end $$;
insert into sonuc select 'üye soru işaretler', (public.kayit_yaz('soru:G2026-1#1.B-1 / a+ı', '{"d":"yaptim"}')).deger = '{"d":"yaptim"}' and (public.kayit_yaz('soru:G2026-1#1.B-1 / a+ı', '{"d":null}')).deger = '{"d":null}';
do $$ begin
  perform public.kayit_yaz('soru:' || repeat('a#', 31), '{}');
  insert into sonuc values ('uzun soru anahtarı yazılamaz', false);
exception when check_violation then insert into sonuc values ('uzun soru anahtarı yazılamaz', true); end $$;
do $$ begin
  perform public.kayit_yaz('adim:G2026#1', '{}');
  insert into sonuc values ('başka türde işaretli anahtar yazılamaz', false);
exception when check_violation then insert into sonuc values ('başka türde işaretli anahtar yazılamaz', true); end $$;
insert into sonuc select 'üye paketleri görür', count(*) = 337 from storage.objects where bucket_id = 'paketler';
do $$ begin
  update public.icerik_konu set ders = 'X';
  insert into sonuc values ('üye içeriği değiştiremez', false);
exception when insufficient_privilege then insert into sonuc values ('üye içeriği değiştiremez', true); end $$;
do $$ begin
  insert into storage.objects (bucket_id, name) values ('paketler', 'x/1.pdf');
  insert into sonuc values ('üye pakete dosya koyamaz', false);
exception when insufficient_privilege then insert into sonuc values ('üye pakete dosya koyamaz', true); end $$;

do $$ begin
  insert into storage.objects (bucket_id, name) values ('raporlar', '2000-01-01/0123456789abcdef.pdf');
  insert into sonuc values ('üye rapor ekler', true);
exception when insufficient_privilege then insert into sonuc values ('üye rapor ekler', false); end $$;
do $$ begin
  insert into storage.objects (bucket_id, name) values ('raporlar', 'baska/ad.pdf');
  insert into sonuc values ('rapor başka adla eklenemez', false);
exception when insufficient_privilege then insert into sonuc values ('rapor başka adla eklenemez', true); end $$;
with d as (update storage.objects set name = '2000-01-01/ffffffffffffffff.pdf' where bucket_id = 'raporlar' and name like '2000-%' returning 1)
insert into sonuc select 'rapor değiştirilemez', count(*) = 0 from d;
insert into sonuc select 'üye raporu görür', count(*) = 1 from storage.objects where bucket_id = 'raporlar' and name like '2000-%';

do $$ begin
  perform 1 from public.bildirim_kaydi;
  insert into sonuc values ('üye bildirim defterine erişemez', false);
exception when insufficient_privilege then insert into sonuc values ('üye bildirim defterine erişemez', true); end $$;
do $$ begin
  perform public.zamanlayici_mi('x');
  insert into sonuc values ('üye zamanlayıcı anahtarını deneyemez', false);
exception when insufficient_privilege then insert into sonuc values ('üye zamanlayıcı anahtarını deneyemez', true); end $$;
do $$ begin
  perform ozel.bildirim_cagir();
  insert into sonuc values ('üye zamanlayıcıyı çağıramaz', false);
exception when insufficient_privilege then insert into sonuc values ('üye zamanlayıcıyı çağıramaz', true); end $$;
do $$ begin
  perform 1 from vault.decrypted_secrets;
  insert into sonuc values ('üye gizli anahtarları göremez', false);
exception when insufficient_privilege then insert into sonuc values ('üye gizli anahtarları göremez', true); end $$;

set local request.jwt.claims = '{"sub":"00000000-0000-4000-8000-000000000003","role":"authenticated"}';
insert into sonuc select 'üye olmayan rapor göremez', count(*) = 0 from storage.objects where bucket_id = 'raporlar';
do $$ begin
  insert into storage.objects (bucket_id, name) values ('raporlar', '2000-01-02/0123456789abcdef.pdf');
  insert into sonuc values ('üye olmayan rapor ekleyemez', false);
exception when insufficient_privilege then insert into sonuc values ('üye olmayan rapor ekleyemez', true); end $$;
insert into sonuc select 'üye olmayan hesap üyeleri göremez', count(*) = 0 from public.uyeler;
insert into sonuc select 'üye olmayan hesap cihaz göremez', count(*) = 0 from public.bildirim_aboneligi;
do $$ begin
  perform public.abone_kaydet('https://deneme.test/3', repeat('a', 87), repeat('b', 22), 'ios');
  insert into sonuc values ('üye olmayan abone olamaz', false);
exception when insufficient_privilege then insert into sonuc values ('üye olmayan abone olamaz', true); end $$;

insert into sonuc select 'üye olmayan hesap içerik göremez', (select count(*) from public.icerik_gun) + (select count(*) from public.icerik_konu) + (select count(*) from public.icerik_soru) + (select count(*) from public.icerik_dosya) + (select count(*) from public.icerik_genel) = 0;
insert into sonuc select 'üye olmayan hesap arama sonucu alamaz', (select count(*) from public.arama) + (select count(*) from public.ara('kanun:*', 'kanun', 'sayfa')) = 0;
insert into sonuc select 'üye olmayan hesap kayıt göremez', (select count(*) from public.kayit) + (select count(*) from public.kayit_gecmisi) = 0;
do $$ begin
  perform public.kayit_yaz('adim:2000-01-01:X1', '{}');
  insert into sonuc values ('üye olmayan yazamaz', false);
exception when insufficient_privilege then insert into sonuc values ('üye olmayan yazamaz', true); end $$;
insert into sonuc select 'üye olmayan hesap paket göremez', count(*) = 0 from storage.objects where bucket_id = 'paketler';

set local role anon;
set local request.jwt.claims = '{"role":"anon"}';
do $$ begin
  perform count(*) from public.uyeler;
  insert into sonuc values ('girişsiz okunamaz', false);
exception when insufficient_privilege then insert into sonuc values ('girişsiz okunamaz', true); end $$;
do $$ begin
  perform public.kayit_yaz('adim:2000-01-01:X1', '{}');
  insert into sonuc values ('girişsiz yazılamaz', false);
exception when insufficient_privilege then insert into sonuc values ('girişsiz yazılamaz', true); end $$;
do $$ begin
  perform count(*) from public.kayit;
  insert into sonuc values ('girişsiz kayıt okunamaz', false);
exception when insufficient_privilege then insert into sonuc values ('girişsiz kayıt okunamaz', true); end $$;
do $$ begin
  perform count(*) from public.ara('kanun:*', 'kanun', 'sayfa');
  insert into sonuc values ('girişsiz arama yapılamaz', false);
exception when insufficient_privilege then insert into sonuc values ('girişsiz arama yapılamaz', true); end $$;
insert into sonuc select 'girişsiz paket görülmez', count(*) = 0 from storage.objects where bucket_id = 'paketler';
insert into sonuc select 'girişsiz rapor görülmez', count(*) = 0 from storage.objects where bucket_id = 'raporlar';
reset role;
select ad, gecti from sonuc;
rollback;
