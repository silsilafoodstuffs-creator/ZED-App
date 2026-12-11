alter table public.erp_items
  add column if not exists image_source_url text,
  add column if not exists image_attribution text;

comment on column public.erp_items.image_source_url is
  'Source image URL selected by a company user for the current item image.';
comment on column public.erp_items.image_attribution is
  'Source and rights-attribution note captured when a company user imports an item image.';
