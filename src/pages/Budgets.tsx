import { useState, useEffect, useMemo } from "react";
import { Plus, Search, Eye, Edit2, Copy, FileDown, Trash2, Filter } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useIsMobile } from "@/hooks/use-mobile";
import { FcTable, FcThead, FcTh, FcTr, FcTd, StatusBadge } from "@/components/ui/fc-components";
import { toast } from "sonner";
import {
  getBudgets, deleteBudget, duplicateBudget,
  Budget, BudgetStatus, BUDGET_STATUS_LABELS, BUDGET_STATUS_COLORS,
} from "@/data/budgetStore";
import BudgetFormModal from "@/components/BudgetFormModal";
import BudgetDetailModal from "@/components/BudgetDetailModal";
import { generateBudgetPdf } from "@/lib/budgetPdf";
import { getBudgetItems } from "@/data/budgetStore";
import { FeatureGate } from "@/components/FeatureGate";
import { TableSkeleton } from "@/components/TableSkeleton";
import { useTenant } from "@/contexts/TenantContext";
import { useSearchParams } from "react-router-dom";

const fmt = (v: number) => v.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const fmtDate = (d: string | null) => d ? new Date(d + "T12:00:00").toLocaleDateString("pt-BR") : "—";

export default function Budgets() {
  const isMobile = useIsMobile();
  const { tenant } = useTenant();
  const [searchParams, setSearchParams] = useSearchParams();
  const [budgets, setBudgets] = useState<Budget[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [formOpen, setFormOpen] = useState(false);
  const [editId, setEditId] = useState<string | null>(null);
  const [detailId, setDetailId] = useState<string | null>(null);

  const load = async () => {
    setLoading(true);
    try { setBudgets(await getBudgets()); } catch (e: any) { toast.error(e.message); }
    setLoading(false);
  };

  useEffect(() => { load(); }, []);

  useEffect(() => {
    if (searchParams.get("new") === "1") {
      setEditId(null);
      setFormOpen(true);
      const next = new URLSearchParams(searchParams);
      next.delete("new");
      setSearchParams(next, { replace: true });
    }
  }, [searchParams, setSearchParams]);

  const filtered = useMemo(() => {
    let list = budgets;
    if (statusFilter !== "all") list = list.filter(b => b.status === statusFilter);
    if (search.trim()) {
      const q = search.toLowerCase();
      list = list.filter(b => b.clientName.toLowerCase().includes(q));
    }
    return list;
  }, [budgets, statusFilter, search]);

  const handleDelete = async (id: string) => {
    if (!confirm("Excluir este orçamento?")) return;
    try { await deleteBudget(id); toast.success("Excluído"); load(); } catch (e: any) { toast.error(e.message); }
  };

  const handleDuplicate = async (id: string) => {
    try { await duplicateBudget(id); toast.success("Orçamento duplicado"); load(); } catch (e: any) { toast.error(e.message); }
  };

  const handlePdf = async (b: Budget) => {
    try {
      const items = await getBudgetItems(b.id);
      generateBudgetPdf(b, items, tenant?.name);
      toast.success("PDF gerado");
    } catch (e: any) { toast.error(e.message); }
  };

  return (
    <FeatureGate feature="tab_budgets">
    <div className="space-y-6">
      {/* Header */}
      <div className="fc-reveal flex items-start justify-between">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight" style={{ color: 'var(--fc-text-900)' }}>Orçamentos</h1>
          <p className="text-sm mt-0.5" style={{ color: 'var(--fc-text-500)' }}>Gerencie seus orçamentos e propostas comerciais</p>
        </div>
        {!isMobile && (
        <button onClick={() => { setEditId(null); setFormOpen(true); }}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-semibold text-white bg-[#5B50F0] hover:bg-[#4F46E5] shadow-sm transition-colors">
          <Plus size={15} /> Novo orçamento
        </button>
        )}
      </div>

      {/* Filters */}
      <div className="flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
          <Input placeholder="Buscar por cliente..." value={search} onChange={e => setSearch(e.target.value)} className="pl-9" />
        </div>
        <Select value={statusFilter} onValueChange={setStatusFilter}>
          <SelectTrigger className="w-full sm:w-[200px]">
            <Filter size={14} className="mr-2" />
            <SelectValue placeholder="Filtrar status" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Todos os status</SelectItem>
            {(Object.keys(BUDGET_STATUS_LABELS) as BudgetStatus[]).map(s => (
              <SelectItem key={s} value={s}>{BUDGET_STATUS_LABELS[s]}</SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      {/* List */}
      {loading ? (
        <TableSkeleton rows={6} cols={5} />
      ) : filtered.length === 0 ? (
        <Card className="flex flex-col items-center justify-center py-16 text-center">
          <p className="text-muted-foreground">Nenhum orçamento encontrado</p>
          <Button variant="outline" className="mt-4" onClick={() => { setEditId(null); setFormOpen(true); }}>
            <Plus size={16} className="mr-2" /> Criar primeiro orçamento
          </Button>
        </Card>
      ) : isMobile ? (
        <div className="space-y-3">
          {filtered.map(b => (
            <Card key={b.id} className="p-4 space-y-3">
              <div className="flex items-start justify-between">
                <div>
                  <p className="font-semibold text-sm">{b.clientName}</p>
                  <p className="text-xs text-muted-foreground">{b.eventType} • {fmtDate(b.eventDate)}</p>
                </div>
                <Badge variant="outline" className={`text-[10px] ${BUDGET_STATUS_COLORS[b.status]}`}>
                  {BUDGET_STATUS_LABELS[b.status]}
                </Badge>
              </div>
              <div className="flex items-center justify-between">
                <p className="text-lg font-bold text-primary">{fmt(b.finalTotal)}</p>
                <p className="text-[10px] text-muted-foreground">{b.guestCount} pessoas</p>
              </div>
              <div className="flex gap-2">
                <Button size="sm" variant="outline" className="flex-1 text-xs" onClick={() => setDetailId(b.id)}>
                  <Eye size={14} className="mr-1" /> Ver
                </Button>
                <Button size="sm" variant="outline" className="flex-1 text-xs" onClick={() => { setEditId(b.id); setFormOpen(true); }}>
                  <Edit2 size={14} className="mr-1" /> Editar
                </Button>
                <Button size="sm" variant="outline" className="text-xs" onClick={() => handlePdf(b)}>
                  <FileDown size={14} />
                </Button>
                <Button size="sm" variant="ghost" className="text-xs text-destructive" onClick={() => handleDelete(b.id)}>
                  <Trash2 size={14} />
                </Button>
              </div>
            </Card>
          ))}
        </div>
      ) : (
        <div className="overflow-x-auto">
          <FcTable>
            <FcThead>
              <FcTh>Cliente</FcTh>
              <FcTh>Evento</FcTh>
              <FcTh>Data</FcTh>
              <FcTh className="text-right">Total</FcTh>
              <FcTh className="text-center">Status</FcTh>
              <FcTh className="text-center">Ações</FcTh>
            </FcThead>
            <tbody>
              {filtered.map(b => (
                <FcTr key={b.id}>
                  <FcTd><span className="font-semibold" style={{ color: 'var(--fc-text-900)' }}>{b.clientName}</span></FcTd>
                  <FcTd>{b.eventType || "—"}</FcTd>
                  <FcTd>{fmtDate(b.eventDate)}</FcTd>
                  <FcTd className="text-right font-bold" style={{ color: '#5B50F0' }}>{fmt(b.finalTotal)}</FcTd>
                  <FcTd className="text-center">
                    <StatusBadge status={b.status} />
                  </FcTd>
                  <FcTd>
                    <div className="flex items-center justify-center gap-1">
                      {[
                        { title: "Ver", icon: Eye, onClick: () => setDetailId(b.id) },
                        { title: "Editar", icon: Edit2, onClick: () => { setEditId(b.id); setFormOpen(true); } },
                        { title: "Duplicar", icon: Copy, onClick: () => handleDuplicate(b.id) },
                        { title: "PDF", icon: FileDown, onClick: () => handlePdf(b) },
                      ].map(({ title, icon: Icon, onClick }) => (
                        <button key={title} onClick={onClick} title={title}
                                className="h-8 w-8 rounded-lg flex items-center justify-center transition-colors"
                                style={{ color: 'var(--fc-text-500)' }}>
                          <Icon size={15} />
                        </button>
                      ))}
                      <button onClick={() => handleDelete(b.id)} title="Excluir"
                              className="h-8 w-8 rounded-lg flex items-center justify-center hover:bg-[#FFF1F3] transition-colors"
                              style={{ color: '#C01048' }}>
                        <Trash2 size={15} />
                      </button>
                    </div>
                  </FcTd>
                </FcTr>
              ))}
            </tbody>
          </FcTable>
        </div>
      )}

      {/* Modals */}
      {formOpen && (
        <BudgetFormModal
          budgetId={editId}
          open={formOpen}
          onClose={() => { setFormOpen(false); setEditId(null); }}
          onSaved={() => { setFormOpen(false); setEditId(null); load(); }}
        />
      )}
      {detailId && (
        <BudgetDetailModal
          budgetId={detailId}
          open={!!detailId}
          onClose={() => setDetailId(null)}
          onUpdated={load}
        />
      )}
    </div>
    </FeatureGate>
  );
}
