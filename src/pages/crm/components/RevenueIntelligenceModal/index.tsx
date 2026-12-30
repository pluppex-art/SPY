import { useState } from 'react';
import { Brain } from 'lucide-react';
import { Modal } from '../../../../components/ui/modal';
import { analyzeCall, type RevenueAnalysis, type PromptData } from '../../../../lib/revenueIntelligence';
import { toast } from 'sonner';
import { useData } from '../../../../contexts/DataContext';
import { InputForm } from './InputForm';
import { ResultsView } from './ResultsView';

interface Props {
  lead: any;
  stageName: string;
  pipelineName: string;
  onClose: () => void;
  embedded?: boolean;
}

export function RevenueIntelligenceModal({ lead, stageName, pipelineName, onClose, embedded = false }: Props) {
  const { addTask } = useData();

  const [transcript, setTranscript] = useState('');
  const [productName, setProductName] = useState('');
  const [officialPrice, setOfficialPrice] = useState('');
  const [enrollmentFee, setEnrollmentFee] = useState('');
  const [installments, setInstallments] = useState('');
  const [commercialRules, setCommercialRules] = useState('');
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<RevenueAnalysis | null>(null);

  async function handleAnalyze() {
    if (!transcript.trim()) { toast.error('Cole a transcrição da ligação antes de analisar.'); return; }
    setLoading(true);
    try {
      const data: PromptData = {
        today: new Date().toLocaleDateString('pt-BR'),
        tenantName: lead.tenantName ?? 'SPY',
        clientName: lead.tenantName ?? 'SPY',
        pipelineName, stageName,
        leadName: lead.name, companyName: lead.company,
        sellerName: lead.seller ?? 'Não atribuído',
        productName: productName || 'Não informado',
        officialPrice: officialPrice || lead.value || 'Não informado',
        enrollmentFee: enrollmentFee || 'Não informado',
        installments: installments || 'Não informado',
        commercialRules: commercialRules || 'Nenhuma regra específica',
        crmNotes: lead.iaSummary ?? 'Sem notas',
        history: 'Veja histórico em Vendas',
        transcript,
      };
      setResult(await analyzeCall(data));
    } catch (err: any) {
      toast.error(err.message ?? 'Erro ao analisar. Tente novamente.');
    } finally {
      setLoading(false);
    }
  }

  function handleCreateTask() {
    if (!result?.task) return;
    const combinedDate = `${result.task.date} ${result.task.time}`.trim();
    const parsed = new Date(combinedDate);
    addTask({
      title: result.task.title,
      description: result.task.description,
      priority: 'Alta',
      due_date: isNaN(parsed.getTime()) ? undefined : parsed.toISOString(),
      lead_id: lead.id,
      status: 'Em Aberto',
    });
    toast.success('Tarefa criada com sucesso!');
  }

  const body = (
    <div className={embedded ? undefined : 'flex-1 overflow-y-auto'}>
      {!result ? (
        <InputForm
          lead={lead}
          transcript={transcript} onTranscriptChange={setTranscript}
          productName={productName} onProductNameChange={setProductName}
          officialPrice={officialPrice} onOfficialPriceChange={setOfficialPrice}
          enrollmentFee={enrollmentFee} onEnrollmentFeeChange={setEnrollmentFee}
          installments={installments} onInstallmentsChange={setInstallments}
          commercialRules={commercialRules} onCommercialRulesChange={setCommercialRules}
          loading={loading} onAnalyze={handleAnalyze}
        />
      ) : (
        <ResultsView result={result} onCreateTask={handleCreateTask} onReset={() => setResult(null)} />
      )}
    </div>
  );

  if (embedded) return body;

  return (
    <Modal isOpen onClose={onClose} maxWidth="max-w-4xl" noPadding title={
      <div className="flex items-center gap-3">
        <div className="w-8 h-8 rounded-xl bg-blue-600/20 border border-blue-500/30 flex items-center justify-center">
          <Brain className="w-4 h-4 text-blue-400" />
        </div>
        <div>
          <h2 className="text-sm font-black text-white uppercase tracking-wider">Inteligência de Receita</h2>
          <p className="text-[10px] text-slate-500">{lead.name} · {lead.company}</p>
        </div>
      </div>
    }>
      {body}
    </Modal>
  );
}
