-- Cargos padrão em toda empresa nova.
--
-- Hoje a empresa nasce SEM cargos, e sem cargo não há restrição de menu: todo usuário vê todos os módulos
-- ligados na empresa (descoberto no teste com a empresa "SPY Teste QA"). Este gatilho cria o catálogo padrão
-- (mesmo de src/lib/cargosPadrao.ts) assim que a empresa é criada, por qualquer caminho (checkout, implantação,
-- painel master ou SQL). Não mexe em empresas que já existem.
--
-- ATENÇÃO: gerado a partir de src/lib/cargosPadrao.ts (tests/servidor/cargosPadraoMigracao.test.ts confere que
-- os dois não divergem). Desfazer: supabase/rollbacks/20270120_cargos_padrao_empresa_nova_desfazer.sql

create or replace function public.provision_tenant_cargos_padrao()
returns trigger
language plpgsql
security definer
set search_path = public
as $fn$
begin
  insert into public.cargos (tenant_id, nome, descricao, nivel, modulos, restringir_aos_proprios_dados)
  select NEW.id, v.nome, v.descricao, v.nivel, v.modulos, v.restringir
  from (values
    ('Sócio', 'Sócio da empresa; acesso a tudo.', 'Estratégico', array['crm', 'financeiro', 'engajamento', 'marketing', 'bi', 'produtividade', 'catalogo', 'dev', 'ia_sdr', 'ia_cs', 'ia_chatbot']::text[], false),
    ('Administrador', 'Administra a empresa e a configuração do sistema.', 'Estratégico', array['crm', 'financeiro', 'engajamento', 'marketing', 'bi', 'produtividade', 'catalogo', 'dev', 'ia_sdr', 'ia_cs', 'ia_chatbot']::text[], false),
    ('Diretor Executivo', 'CEO: define a direção e acompanha todos os resultados.', 'Estratégico', array['crm', 'financeiro', 'engajamento', 'marketing', 'bi', 'produtividade', 'catalogo', 'dev', 'ia_sdr', 'ia_cs', 'ia_chatbot']::text[], false),
    ('Diretor Comercial', 'Responde por vendas, metas e receita.', 'Estratégico', array['crm', 'engajamento', 'marketing', 'bi', 'produtividade', 'catalogo', 'ia_sdr', 'ia_cs', 'ia_chatbot']::text[], false),
    ('Diretor Financeiro', 'Responde por caixa, resultado e governança financeira.', 'Estratégico', array['financeiro', 'bi', 'produtividade', 'catalogo']::text[], false),
    ('Diretor de Operações', 'Responde por processos, entrega e eficiência.', 'Estratégico', array['crm', 'produtividade', 'catalogo', 'bi']::text[], false),
    ('Gerente Comercial', 'Lidera o time de vendas e acompanha metas.', 'Tático', array['crm', 'engajamento', 'marketing', 'bi', 'produtividade', 'catalogo', 'ia_sdr', 'ia_cs']::text[], false),
    ('Líder de SDR', 'Coordena a pré-venda e a qualificação de leads.', 'Tático', array['crm', 'engajamento', 'produtividade', 'catalogo', 'ia_sdr']::text[], false),
    ('Gerente de Customer Success', 'Responde por retenção, sucesso e atendimento de clientes.', 'Tático', array['crm', 'engajamento', 'bi', 'produtividade', 'ia_cs', 'ia_chatbot']::text[], false),
    ('Gerente Financeiro', 'Gere contas a pagar, a receber e fluxo de caixa.', 'Tático', array['financeiro', 'bi', 'produtividade']::text[], false),
    ('Gerente de Marketing', 'Gere campanhas, conteúdo e geração de demanda.', 'Tático', array['marketing', 'engajamento', 'bi', 'produtividade', 'catalogo']::text[], false),
    ('Gerente de Operações', 'Gere processos, projetos e entregas.', 'Tático', array['crm', 'produtividade', 'catalogo', 'bi']::text[], false),
    ('Gerente de RH', 'Gere admissão, desempenho e equipe.', 'Tático', array['produtividade', 'bi']::text[], false),
    ('Líder Técnico', 'Tech lead: orienta o time de desenvolvimento.', 'Tático', array['dev', 'produtividade', 'bi']::text[], false),
    ('SDR', 'Pré-vendas: prospecta e qualifica leads.', 'Operacional', array['crm', 'engajamento', 'produtividade', 'catalogo', 'ia_sdr']::text[], true),
    ('Closer', 'Conduz reuniões e fecha negócios.', 'Operacional', array['crm', 'engajamento', 'produtividade', 'catalogo']::text[], true),
    ('Vendedor', 'Vende e acompanha a própria carteira.', 'Operacional', array['crm', 'engajamento', 'produtividade', 'catalogo']::text[], true),
    ('Executivo de Contas', 'Atende e expande contas de clientes.', 'Operacional', array['crm', 'engajamento', 'produtividade', 'catalogo']::text[], true),
    ('Atendente', 'Atende clientes nos canais de mensagem.', 'Operacional', array['crm', 'engajamento', 'produtividade', 'ia_chatbot']::text[], false),
    ('Analista de Suporte', 'Resolve dúvidas e problemas dos clientes.', 'Operacional', array['crm', 'engajamento', 'produtividade', 'ia_chatbot', 'ia_cs']::text[], false),
    ('Analista de Customer Success', 'Acompanha a saúde, o uso e a implantação dos clientes.', 'Operacional', array['crm', 'engajamento', 'produtividade', 'ia_cs']::text[], false),
    ('Analista de Marketing', 'Executa campanhas e acompanha indicadores.', 'Operacional', array['marketing', 'engajamento', 'produtividade', 'catalogo']::text[], false),
    ('Gestor de Tráfego', 'Gere anúncios pagos e a performance das campanhas.', 'Operacional', array['marketing', 'produtividade', 'bi']::text[], false),
    ('Social Media', 'Gere as redes sociais e a comunidade.', 'Operacional', array['marketing', 'engajamento', 'produtividade']::text[], false),
    ('Designer', 'Cria peças e identidade visual.', 'Operacional', array['marketing', 'produtividade', 'catalogo']::text[], false),
    ('Videomaker', 'Grava e edita vídeos.', 'Operacional', array['marketing', 'engajamento', 'produtividade', 'catalogo']::text[], false),
    ('Criador de Conteúdo', 'Produz conteúdo para os canais da empresa.', 'Operacional', array['marketing', 'engajamento', 'produtividade', 'catalogo']::text[], false),
    ('Analista Financeiro', 'Lançamentos, conciliação, cobrança e relatórios.', 'Operacional', array['financeiro', 'produtividade']::text[], false),
    ('Analista de RH', 'Rotinas de pessoal, recrutamento e acompanhamento da equipe.', 'Operacional', array['produtividade']::text[], false),
    ('Dev', 'Desenvolvedor: constrói e mantém o sistema.', 'Operacional', array['dev', 'produtividade', 'bi']::text[], false),
    ('Analista de Dados', 'Dados, BI e indicadores.', 'Operacional', array['bi', 'dev', 'produtividade']::text[], false),
    ('Assistente Administrativo', 'Apoio às rotinas administrativas e recepção.', 'Operacional', array['crm', 'produtividade', 'catalogo']::text[], false),
    ('Operador de Estoque', 'Estoque, separação e logística.', 'Operacional', array['produtividade', 'catalogo']::text[], false),
    ('Estagiário', 'Apoio ao time, com acesso restrito aos próprios dados.', 'Operacional', array['produtividade', 'crm']::text[], true)
  ) as v(nome, descricao, nivel, modulos, restringir)
  where not exists (
    select 1 from public.cargos c where c.tenant_id = NEW.id and lower(c.nome) = lower(v.nome)
  );
  return NEW;
end;
$fn$;

revoke all on function public.provision_tenant_cargos_padrao() from public, anon, authenticated;

drop trigger if exists trg_provision_tenant_cargos_padrao on public.tenants;
create trigger trg_provision_tenant_cargos_padrao
  after insert on public.tenants
  for each row execute function public.provision_tenant_cargos_padrao();

