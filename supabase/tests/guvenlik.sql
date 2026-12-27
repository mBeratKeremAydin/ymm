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

set local request.jwt.claims = '{"sub":"00000000-0000-4000-8000-000000000002","role":"authenticated"}';
insert into sonuc select 'başkasının cihazı görünmez', count(*) = 0 from public.bildirim_aboneligi;
select public.abone_kaydet('https://deneme.test/1', repeat('a', 87), repeat('b', 22), 'ios');
insert into sonuc select 'cihaz yeni hesaba geçer', count(*) = 1 from public.bildirim_aboneligi;

insert into sonuc select 'üye içeriği okur', (select count(*) from public.icerik_gun) = 85 and (select count(*) from public.icerik_konu) = 101 and (select count(*) from public.icerik_soru) = 1995;
insert into sonuc select 'üye paketleri görür', count(*) = 337 from storage.objects where bucket_id = 'paketler';
do $$ begin
  update public.icerik_konu set ders = 'X';
  insert into sonuc values ('üye içeriği değiştiremez', false);
exception when insufficient_privilege then insert into sonuc values ('üye içeriği değiştiremez', true); end $$;
do $$ begin
  insert into storage.objects (bucket_id, name) values ('paketler', 'x/1.pdf');
  insert into sonuc values ('üye pakete dosya koyamaz', false);
exception when insufficient_privilege then insert into sonuc values ('üye pakete dosya koyamaz', true); end $$;

set local request.jwt.claims = '{"sub":"00000000-0000-4000-8000-000000000003","role":"authenticated"}';
insert into sonuc select 'üye olmayan hesap üyeleri göremez', count(*) = 0 from public.uyeler;
insert into sonuc select 'üye olmayan hesap cihaz göremez', count(*) = 0 from public.bildirim_aboneligi;
do $$ begin
  perform public.abone_kaydet('https://deneme.test/3', repeat('a', 87), repeat('b', 22), 'ios');
  insert into sonuc values ('üye olmayan abone olamaz', false);
exception when insufficient_privilege then insert into sonuc values ('üye olmayan abone olamaz', true); end $$;

insert into sonuc select 'üye olmayan hesap içerik göremez', (select count(*) from public.icerik_gun) + (select count(*) from public.icerik_konu) + (select count(*) from public.icerik_soru) + (select count(*) from public.icerik_dosya) + (select count(*) from public.icerik_genel) = 0;
insert into sonuc select 'üye olmayan hesap paket göremez', count(*) = 0 from storage.objects where bucket_id = 'paketler';

set local role anon;
set local request.jwt.claims = '{"role":"anon"}';
do $$ begin
  perform count(*) from public.uyeler;
  insert into sonuc values ('girişsiz okunamaz', false);
exception when insufficient_privilege then insert into sonuc values ('girişsiz okunamaz', true); end $$;
insert into sonuc select 'girişsiz paket görülmez', count(*) = 0 from storage.objects where bucket_id = 'paketler';
reset role;
select ad, gecti from sonuc;
rollback;
