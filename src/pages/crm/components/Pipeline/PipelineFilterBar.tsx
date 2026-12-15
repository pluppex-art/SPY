import { Search, Filter, Briefcase, Zap, MapPin, Layers, Link2, Package, Users } from "lucide-react";
import { PORTES } from "../../../../lib/porteDoLead";
import { DateRangeFilter } from "../../../../components/ui/DateRangeFilter";

interface PipelineFilterBarProps {
  comercialFunis: any[];
  sdrFunis: any[];
  currentPipeline: "sdr" | "comercial";
  setCurrentPipeline: React.Dispatch<React.SetStateAction<"sdr" | "comercial">>;
  selectedFunilId: string;
  setSelectedFunilId: (id: string) => void;
  searchQuery: string;
  setSearchQuery: (q: string) => void;
  companyFilter: string;
  setCompanyFilter: (c: string) => void;
  companiesList: string[];
  productFilter: string;
  setProductFilter: (p: string) => void;
  porteFilter: string;
  setPorteFilter: (p: string) => void;
  productsList: { id: string; name: string }[];
  cityFilter: string;
  setCityFilter: (c: string) => void;
  citiesList: string[];
  clientFilter: string;
  setClientFilter: (c: string) => void;
  clientsList: string[];
  sellerFilter: string;
  setSellerFilter: (s: string) => void;
  sellers: string[];
  dateFrom: string | null;
  setDateFrom: (v: string | null) => void;
  dateTo: string | null;
  setDateTo: (v: string | null) => void;
  stageFilter: string;
  setStageFilter: (v: string) => void;
  stageOptions: { id: string; name: string }[];
  sourceFilter: string;
  setSourceFilter: (v: string) => void;
  sourcesList: string[];
}

export function PipelineFilterBar({
  comercialFunis, sdrFunis, currentPipeline, setCurrentPipeline,
  selectedFunilId, setSelectedFunilId, searchQuery, setSearchQuery,
  companyFilter, setCompanyFilter, companiesList,
  productFilter, setProductFilter, productsList,
  porteFilter, setPorteFilter,
  cityFilter, setCityFilter, citiesList,
  clientFilter, setClientFilter, clientsList,
  sellerFilter, setSellerFilter, sellers,
  dateFrom, setDateFrom, dateTo, setDateTo,
  stageFilter, setStageFilter, stageOptions,
  sourceFilter, setSourceFilter, sourcesList,
}: PipelineFilterBarProps) {
  return (
    <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-2 shrink-0 max-[479px]:[&>*]:col-span-2">
      {(comercialFunis.length > 0 || sdrFunis.length > 0) && (
        <div className="col-span-2 sm:col-span-1 flex items-center gap-1.5 bg-[var(--color-surface-elevated)] border border-[var(--color-border-default)] rounded-[var(--radius-control)] px-2 py-1.5 h-[42px] sm:h-[38px] overflow-x-auto scrollbar-none sem-barra w-fit max-w-full justify-self-start lg:flex-none lg:max-w-[300px]">
          {comercialFunis.length === 1 ? (
            <button
              onClick={() => { setCurrentPipeline("comercial"); setSelectedFunilId(comercialFunis[0].id); }}
              className={`flex items-center gap-1.5 px-3 py-1 rounded-lg text-[10px] font-bold transition-all cursor-pointer max-w-[220px] sm:max-w-[180px] ${currentPipeline === "comercial" ? "bg-[var(--color-primary-blue)]/15 text-[var(--color-primary-blue)]" : "text-[var(--color-text-muted)] hover:text-[var(--color-text-primary)]"}`}
            >
              <Briefcase className="w-3 h-3 shrink-0" /> <span className="truncate">{comercialFunis[0].nome}</span>
            </button>
          ) : comercialFunis.length > 1 ? (
            <div className={`flex items-center gap-1 px-2 rounded-lg max-w-[220px] sm:max-w-[180px] ${currentPipeline === "comercial" ? "text-[var(--color-primary-blue)]" : "text-[var(--color-text-muted)]"}`}>
              <Briefcase className="w-3 h-3 shrink-0" />
              <select
                value={selectedFunilId}
                onChange={(e) => { setCurrentPipeline("comercial"); setSelectedFunilId(e.target.value); }}
                className="bg-transparent border-none focus:outline-none text-[10px] font-bold cursor-pointer w-full truncate"
              >
                <option value="__todos__" className="bg-[var(--color-surface-elevated)] text-[var(--color-text-primary)]">Todos os funis</option>
                {comercialFunis.map((f: any) => <option key={f.id} value={f.id} className="bg-[var(--color-surface-elevated)] text-[var(--color-text-primary)]">{f.nome}</option>)}
              </select>
            </div>
          ) : null}

          {comercialFunis.length > 0 && sdrFunis.length > 0 && <div className="w-px h-4 bg-[var(--color-border-default)]" />}

          {sdrFunis.length === 1 ? (
            <button
              onClick={() => { setCurrentPipeline("sdr"); setSelectedFunilId(sdrFunis[0].id); }}
              className={`flex items-center gap-1.5 px-3 py-1 rounded-lg text-[10px] font-bold transition-all cursor-pointer max-w-[220px] sm:max-w-[180px] ${currentPipeline === "sdr" ? "bg-accent/15 text-accent" : "text-[var(--color-text-muted)] hover:text-accent"}`}
            >
              <Zap className="w-3 h-3 shrink-0" /> <span className="truncate">{sdrFunis[0].nome}</span>
            </button>
          ) : sdrFunis.length > 1 ? (
            <div className={`flex items-center gap-1 px-2 rounded-lg max-w-[220px] sm:max-w-[180px] ${currentPipeline === "sdr" ? "text-accent" : "text-[var(--color-text-muted)]"}`}>
              <Zap className="w-3 h-3 shrink-0" />
              <select
                value={selectedFunilId}
                onChange={(e) => { setCurrentPipeline("sdr"); setSelectedFunilId(e.target.value); }}
                className="bg-transparent border-none focus:outline-none text-[10px] font-bold cursor-pointer w-full truncate"
              >
                <option value="__todos__" className="bg-[var(--color-surface-elevated)] text-[var(--color-text-primary)]">Todos os funis</option>
                {sdrFunis.map((f: any) => <option key={f.id} value={f.id} className="bg-[var(--color-surface-elevated)] text-[var(--color-text-primary)]">{f.nome}</option>)}
              </select>
            </div>
          ) : null}
        </div>
      )}

      <div data-mobile-search className="relative col-span-2 sm:col-span-1 sm:flex-1 sm:min-w-[160px] lg:min-w-[130px]">
        <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-[var(--color-text-muted)]" />
        <input
          type="text"
          placeholder="Buscar negócios..."
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          className="bg-[var(--color-surface-elevated)] border border-[var(--color-border-default)] rounded-[var(--radius-control)] pl-9 pr-3 text-xs text-[var(--color-text-primary)] focus:outline-none focus:border-[var(--color-primary-blue)] w-full h-[42px] sm:h-[38px]"
        />
      </div>

      <div className="flex items-center gap-1.5 bg-[var(--color-surface-elevated)] px-3 rounded-[var(--radius-control)] border border-[var(--color-border-default)] h-[42px] sm:h-[38px] min-w-0 sm:max-w-[180px] lg:flex-1 lg:basis-0 lg:min-w-[132px] lg:max-w-[190px]">
        <Package className="w-3 h-3 text-[var(--color-text-muted)] shrink-0" />
        <select
          className="bg-transparent border-none text-[var(--color-text-primary)] focus:outline-none text-xs font-bold cursor-pointer w-full truncate"
          value={productFilter}
          onChange={(e) => setProductFilter(e.target.value)}
        >
          <option value="Todos" className="bg-[var(--color-surface-elevated)]">Todos os produtos</option>
          {productsList.map(p => <option key={p.id} value={p.id} className="bg-[var(--color-surface-elevated)]">{p.name}</option>)}
        </select>
      </div>

      <div className="flex items-center gap-1.5 bg-[var(--color-surface-elevated)] px-3 rounded-[var(--radius-control)] border border-[var(--color-border-default)] h-[42px] sm:h-[38px] min-w-0 sm:max-w-[180px] lg:flex-1 lg:basis-0 lg:min-w-[110px] lg:max-w-[150px]">
        <Users className="w-3 h-3 text-[var(--color-text-muted)] shrink-0" />
        <select
          className="bg-transparent border-none text-[var(--color-text-primary)] focus:outline-none text-xs font-bold cursor-pointer w-full truncate"
          value={porteFilter}
          onChange={(e) => setPorteFilter(e.target.value)}
        >
          <option value="Todos" className="bg-[var(--color-surface-elevated)]">Todos os portes</option>
          {PORTES.map(p => <option key={p} value={p} className="bg-[var(--color-surface-elevated)]">{p}</option>)}
        </select>
      </div>

      <div className="flex items-center gap-1.5 bg-[var(--color-surface-elevated)] px-3 rounded-[var(--radius-control)] border border-[var(--color-border-default)] h-[42px] sm:h-[38px] min-w-0 sm:max-w-[180px] lg:flex-1 lg:basis-0 lg:min-w-[132px] lg:max-w-[190px]">
        <MapPin className="w-3 h-3 text-[var(--color-text-muted)] shrink-0" />
        <select
          className="bg-transparent border-none text-[var(--color-text-primary)] focus:outline-none text-xs font-bold cursor-pointer w-full truncate"
          value={cityFilter}
          onChange={(e) => setCityFilter(e.target.value)}
        >
          {citiesList.map(c => <option key={c} value={c} className="bg-[var(--color-surface-elevated)]">{c === "Todos" ? "Todas as cidades" : c}</option>)}
        </select>
      </div>

      <div className="flex items-center gap-1.5 bg-[var(--color-surface-elevated)] px-3 rounded-[var(--radius-control)] border border-[var(--color-border-default)] h-[42px] sm:h-[38px] min-w-0 sm:max-w-[180px] lg:flex-1 lg:basis-0 lg:min-w-[132px] lg:max-w-[190px]">
        <Filter className="w-3 h-3 text-[var(--color-text-muted)] shrink-0" />
        <select
          className="bg-transparent border-none text-[var(--color-text-primary)] focus:outline-none text-xs font-bold cursor-pointer w-full truncate"
          value={sellerFilter}
          onChange={(e) => setSellerFilter(e.target.value)}
        >
          {sellers.map(s => <option key={s} value={s} className="bg-[var(--color-surface-elevated)]">{s === "Todos" ? "Todos os vendedores" : s}</option>)}
        </select>
      </div>


      <div className="flex items-center gap-1.5 bg-[var(--color-surface-elevated)] px-3 rounded-[var(--radius-control)] border border-[var(--color-border-default)] h-[42px] sm:h-[38px] min-w-0 sm:max-w-[180px] lg:flex-1 lg:basis-0 lg:min-w-[132px] lg:max-w-[190px]">
        <Layers className="w-3 h-3 text-[var(--color-text-muted)] shrink-0" />
        <select
          className="bg-transparent border-none text-[var(--color-text-primary)] focus:outline-none text-xs font-bold cursor-pointer w-full truncate"
          value={stageFilter}
          onChange={(e) => setStageFilter(e.target.value)}
        >
          <option value="Todas" className="bg-[var(--color-surface-elevated)]">Todas as etapas</option>
          {stageOptions.map(s => <option key={s.id} value={s.id} className="bg-[var(--color-surface-elevated)]">{s.name}</option>)}
        </select>
      </div>

      <div className="flex items-center gap-1.5 bg-[var(--color-surface-elevated)] px-3 rounded-[var(--radius-control)] border border-[var(--color-border-default)] h-[42px] sm:h-[38px] min-w-0 sm:max-w-[180px] lg:flex-1 lg:basis-0 lg:min-w-[132px] lg:max-w-[190px]">
        <Link2 className="w-3 h-3 text-[var(--color-text-muted)] shrink-0" />
        <select
          className="bg-transparent border-none text-[var(--color-text-primary)] focus:outline-none text-xs font-bold cursor-pointer w-full truncate"
          value={sourceFilter}
          onChange={(e) => setSourceFilter(e.target.value)}
        >
          {sourcesList.map(s => <option key={s} value={s} className="bg-[var(--color-surface-elevated)]">{s === "Todas" ? "Todas as origens" : s}</option>)}
        </select>
      </div>
      <DateRangeFilter dateFrom={dateFrom} setDateFrom={setDateFrom} dateTo={dateTo} setDateTo={setDateTo} />
    </div>
  );
}
