-- Yükleme aracının da aramayı deneyebilmesi için.
grant execute on function public.ara(text, text, text, text, int, int) to service_role;
