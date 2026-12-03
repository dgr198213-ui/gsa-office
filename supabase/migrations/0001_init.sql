create extension if not exists vector;

-- Log de consultas (auditoría + fuente de nuevos casos de eval)
create table consultas_log (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users(id),
  creada_en timestamptz not null default now(),
  pregunta text not null,
  respuesta text,
  reglas_citadas text[] default '{}',
  modelo text,
  version_catalogo text
);

-- Texto de normas troceado para búsqueda semántica (PDFs en storage privado, no en git)
create table norma_chunks (
  id uuid primary key default gen_random_uuid(),
  norma text not null,
  apartado text,
  contenido text not null,
  embedding vector(1536)
);

alter table consultas_log enable row level security;
alter table norma_chunks enable row level security;
create policy "ver propias consultas" on consultas_log for select using (auth.uid() = user_id);
create policy "insertar propias consultas" on consultas_log for insert with check (auth.uid() = user_id);
create policy "leer normas autenticados" on norma_chunks for select using (auth.role() = 'authenticated');
