import { PageContainer } from "../../../components/PageContainer";
import { ShieldCheck, HardDrive, ExternalLink } from "lucide-react";
import { Card } from "../../../components/ui/card";
import { useAuth } from "../../../contexts/AuthContext";
import { ConfigSistemaAuroraAgentes } from "./SettingsSistemaAuroraAgentes";

import { HelpTip } from "../../../components/ui/help-tip";
// Esta tela mostrava um painel inteiro de "backup" que não fazia nada:
// destino de storage (S3/GCS/SFTP), botão "Criar Snapshot Agora" e um card
// com data/tamanho/checksum SHA-512 fixos — nenhum backup nunca foi
// disparado por nenhum desses controles. O armazenamento real deste sistema
// é o Postgres gerenciado pelo Supabase, que já faz backup automático (e
// Point-in-Time Recovery nos planos pagos) na infraestrutura deles — não faz
// sentido fingir um sistema de backup próprio por cima disso. Esta versão
// só descreve a realidade e aponta pra onde o backup de fato é gerenciado.
export function ConfigSistemaBackups() {
  return (
    <div className="max-w-4xl space-y-6 animate-in fade-in duration-300 pb-12">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-[var(--color-text-primary)] flex items-center gap-2">
          Backups & Segurança do Banco de Dados <ShieldCheck className="w-5 h-5 text-[var(--color-primary-blue)]" />
         <HelpTip label="Sobre Backups & Segurança do Banco de Dados">O banco de dados do sistema roda no Supabase, que cuida dos backups e da recuperação na própria infraestrutura dele.</HelpTip></h1>
      </div>

      <Card className="p-6 bg-[var(--color-surface-elevated)] border border-[var(--color-border-default)] space-y-4 shadow-sm">
        <h3 className="font-bold text-sm text-[var(--color-text-primary)] flex items-center gap-2">
          <HardDrive className="w-4 h-4 text-[var(--color-primary-blue)]" /> Onde o backup é gerenciado
         <HelpTip label="Sobre Onde o backup é gerenciado">O Supabase faz backups automáticos de acordo com o plano contratado do projeto: diários e, em planos superiores, com recuperação a qualquer ponto do tempo (Point-in-Time Recovery). Este painel do SPY não controla nem substitui isso. Para configurar ou restaurar um backup, use o painel do próprio Supabase.</HelpTip></h3>
        <a
          href="https://supabase.com/docs/guides/platform/backups"
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1.5 text-xs font-bold text-[var(--color-primary-blue)] hover:underline"
        >
          Ver documentação de backups do Supabase <ExternalLink className="w-3.5 h-3.5" />
        </a>
      </Card>
    </div>
  );
}

/**
 * Configurações → Inteligência Artificial → Agentes. Só os agentes: quem está ligado e o que cada um faz.
 * O consumo fica em "Consumo de IA" (ConfigConsumoIA) e o treinamento em "Treinamento dos agentes".
 */
export function ConfigSistemaAuroraUso() {
  const { activeTenantName } = useAuth();
  return (
    <PageContainer title="Agentes" description={`Os agentes de ${activeTenantName ?? "sua empresa"}: o que cada um faz e quais estão ligados.`}>
      <div className="pb-12">
        <ConfigSistemaAuroraAgentes />
      </div>
    </PageContainer>
  );
}
