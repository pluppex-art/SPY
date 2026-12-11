-- Vídeos das landing pages (botão "Enviar" no editor). Público para o visitante assistir; cada empresa só grava na própria pasta.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('paginas', 'paginas', true, 209715200, array['video/mp4','video/webm'])
on conflict (id) do nothing;

create policy "paginas_bucket_write" on storage.objects for insert to authenticated
  with check (bucket_id = 'paginas' and ((storage.foldername(name))[1] = (current_tenant_id())::text or is_super_admin()));

create policy "paginas_bucket_delete" on storage.objects for delete to authenticated
  using (bucket_id = 'paginas' and ((storage.foldername(name))[1] = (current_tenant_id())::text or is_super_admin()));
