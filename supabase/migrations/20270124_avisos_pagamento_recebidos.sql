-- Registro de cada aviso de pagamento que chega ao SPY (HeroSpark da empresa e webhook de cada landing page):
-- o que chegou, de qual página, e o que o SPY fez com ele (moveu o lead, ignorou por falta de regra, chave inválida...).
-- Antes, aviso ignorado não deixava rastro e ninguém sabia dizer se a plataforma tinha chamado.
-- Só guarda e-mail mascarado e o tipo do evento; nada de senha, corpo bruto ou documento.
-- Aditiva: tabela nova. Escrita só pelo servidor (service role); leitura pelos membros da empresa.

create table if not exists public.avisos_pagamento (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null,
  origem text not null check (origem in ('herospark', 'pagina')),
  pagina_id uuid,
  evento text,
  resultado text not null,
  detalhe text,
  contato text,
  created_at timestamptz not null default now()
);

create index if not exists avisos_pagamento_tenant_data on public.avisos_pagamento (tenant_id, created_at desc);
create index if not exists avisos_pagamento_pagina on public.avisos_pagamento (pagina_id, created_at desc) where pagina_id is not null;

alter table public.avisos_pagamento enable row level security;

drop policy if exists avisos_pagamento_leitura on public.avisos_pagamento;
create policy avisos_pagamento_leitura on public.avisos_pagamento
  for select to authenticated
  using (public.has_tenant_access(tenant_id));
