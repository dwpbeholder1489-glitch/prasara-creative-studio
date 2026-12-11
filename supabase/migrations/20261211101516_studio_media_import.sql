begin;

alter table public.assets
  drop constraint assets_mime_type_check,
  drop constraint assets_size_bytes_check,
  add constraint assets_mime_type_check check (mime_type in (
    'image/jpeg','image/png','image/webp','image/gif','image/avif',
    'video/mp4','video/webm','video/quicktime','audio/mpeg','audio/wav','audio/mp4','audio/ogg','audio/webm',
    'application/pdf','text/plain')),
  add constraint assets_size_bytes_check check (size_bytes between 1 and 50000000);

update storage.buckets set file_size_limit = 50000000, allowed_mime_types = array[
  'image/jpeg','image/png','image/webp','image/gif','image/avif',
  'video/mp4','video/webm','video/quicktime','audio/mpeg','audio/wav','audio/mp4','audio/ogg','audio/webm',
  'application/pdf','text/plain']
where id = 'studio-assets';

commit;
