import { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { Plus, Search, Pencil, Trash2, Loader2, Phone, Users, UserPlus, Megaphone, Filter } from "lucide-react";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useIsMobile } from "@/hooks/use-mobile";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "sonner";
import { getSafeErrorMessage } from "@/lib/errorSanitizer";
import { addClient, updateClient, deleteClient, getContractsByClient } from "@/data/store";
import { TableSkeleton } from "@/components/TableSkeleton";
import { formatFullAddress } from "@/types";
import type { Client } from "@/types";
import { supabase } from "@/integrations/supabase/client";
import { useTenant } from "@/contexts/TenantContext";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { FcTable, FcThead, FcTh, FcTr, FcTd } from "@/components/ui/fc-components";
import { cpfMask, phoneMask, cepMask } from "@/lib/masks";
import { formatCompactNumber } from "@/lib/formatCompactNumber";

const ORIGIN_OPTIONS = ["Orgânico", "Tráfego Pago"];

const emptyForm = {
  name: "", cpf: "", phone: "",
  addressStreet: "", addressNumber: "", addressComplement: "",
  addressNeighborhood: "", addressCity: "", addressState: "", addressZip: "",
  notes: "", utmSource: "",
};



export default function Clients() {
  const isMobile = useIsMobile();
  const { tenant } = useTenant();
  const [clients, setClients] = useState<Client[]>([]);
  const [search, setSearch] = useState("");
  const [originFilter, setOriginFilter] = useState("all");
  const [periodFilter, setPeriodFilter] = useState("all");
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<Client | null>(null);
  const [form, setForm] = useState(emptyForm);
  const [loading, setLoading] = useState(false);
  const [pageLoading, setPageLoading] = useState(true);
  const [touched, setTouched] = useState<Record<string, boolean>>({});
  const [loadingCep, setLoadingCep] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<Client | null>(null);

  const [searchParams, setSearchParams] = useSearchParams();

  const getFieldError = (field: string): string | null => {
    if (!touched[field]) return null;
    if (field === 'name' && !form.name?.trim()) return 'Nome é obrigatório';
    if (field === 'phone' && form.phone && !/^\(\d{2}\)\s?\d{4,5}-\d{4}$/.test(form.phone)) return 'Telefone inválido';
    return null;
  };

  const load = async () => {
    if (!tenant?.id) {
      console.warn('[Clients] tenant não disponível');
      setPageLoading(false);
      return;
    }
    setPageLoading(true);

    // 8s hard timeout — prevents infinite loading on cold Supabase start
    const controller = new AbortController();
    const timeoutId = setTimeout(() => {
      controller.abort();
      console.warn('[Clients] query timeout — abortando');
      setPageLoading(false);
    }, 8000);

    try {
      const { data, error } = await (supabase
        .from('clients')
        .select('*')
        .eq('tenant_id', tenant.id)
        .order('created_at', { ascending: false }) as any)
        .abortSignal(controller.signal);

      clearTimeout(timeoutId);

      if (error) {
        if (error.name !== 'AbortError') console.error('[Clients] Erro:', error);
        return;
      }

      setClients((data ?? []).map((row: any) => ({
        id: row.id,
        name: row.name,
        cpf: row.cpf || "",
        phone: row.phone || "",
        email: row.email || "",
        address: row.address || "",
        addressStreet: row.address_street || "",
        addressNumber: row.address_number || "",
        addressComplement: row.address_complement || "",
        addressNeighborhood: row.address_neighborhood || "",
        addressCity: row.address_city || "",
        addressState: row.address_state || "",
        addressZip: row.address_zip || "",
        notes: row.notes || "",
        createdAt: row.created_at,
        utmSource: row.utm_source || "",
      })));
    } catch (err: any) {
      if (err?.name !== 'AbortError') console.error('[Clients] exception:', err);
    } finally {
      clearTimeout(timeoutId);
      setPageLoading(false);
    }
  };
  useEffect(() => { load(); }, [tenant?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  // Open create modal when arriving via QuickActions ?new=1 OR tour mode ?tour=clients
  useEffect(() => {
    const isNew = searchParams.get("new") === "1";
    const isTour = searchParams.get("tour") === "clients";
    if (isNew || isTour) {
      setEditing(null);
      setForm(emptyForm);
      setOpen(true);
      if (isNew) {
        const next = new URLSearchParams(searchParams);
        next.delete("new");
        setSearchParams(next, { replace: true });
      }
    }
  }, [searchParams, setSearchParams]);

  const saoPauloDay = useMemo(() => new Intl.DateTimeFormat("sv-SE", {
    timeZone: "America/Sao_Paulo",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }), []);

  const todayKey = saoPauloDay.format(new Date());

  const filtered = clients.filter((c) => {
    const query = search.trim().toLowerCase();
    const matchesSearch =
      !query ||
      c.name.toLowerCase().includes(query) ||
      c.cpf.includes(query) ||
      c.phone.includes(query);

    const matchesOrigin =
      originFilter === "all" ||
      (originFilter === "empty" ? !c.utmSource : c.utmSource === originFilter);

    const matchesPeriod =
      periodFilter === "all" ||
      (periodFilter === "today" && c.createdAt && saoPauloDay.format(new Date(c.createdAt)) === todayKey);

    return matchesSearch && matchesOrigin && matchesPeriod;
  });

  const openNew = () => { setEditing(null); setForm(emptyForm); setTouched({}); setOpen(true); };
  const openEdit = (c: Client) => {
    setEditing(c);
    setForm({
      name: c.name, cpf: c.cpf, phone: c.phone,
      addressStreet: c.addressStreet, addressNumber: c.addressNumber,
      addressComplement: c.addressComplement, addressNeighborhood: c.addressNeighborhood,
      addressCity: c.addressCity, addressState: c.addressState, addressZip: c.addressZip,
      notes: c.notes, utmSource: c.utmSource || "",
    });
    setOpen(true);
  };

  const handleCepLookup = async (cepValue: string) => {
    const digits = cepValue.replace(/\D/g, "");
    if (digits.length !== 8) return;
    setLoadingCep(true);
    try {
      const res = await fetch(`https://viacep.com.br/ws/${digits}/json/`);
      const data = await res.json();
      if (data.erro) { toast.error("CEP não encontrado"); return; }
      setForm((p) => ({
        ...p,
        addressStreet: data.logradouro || "",
        addressNeighborhood: data.bairro || "",
        addressCity: data.localidade || "",
        addressState: data.uf || "",
        addressZip: data.cep || p.addressZip,
      }));
      toast.success("Endereço preenchido automaticamente");
    } catch { toast.error("Erro ao buscar CEP"); }
    finally { setLoadingCep(false); }
  };

  const handleSave = async () => {
    if (!form.name.trim()) { toast.error("Preencha o nome do cliente"); return; }
    const cpfDigits = form.cpf.replace(/\D/g, "");
    if (cpfDigits.length > 0 && cpfDigits.length !== 11) { toast.error("CPF deve ter 11 dígitos"); return; }
    const phoneDigits = form.phone.replace(/\D/g, "");
    if (phoneDigits.length > 0 && phoneDigits.length < 10) { toast.error("Telefone deve ter pelo menos 10 dígitos"); return; }

    setLoading(true);
    try {
      const payload = {
        name: form.name, cpf: form.cpf || '', phone: form.phone || '', email: '',
        notes: form.notes || '',
        address_street: form.addressStreet || '', address_number: form.addressNumber || '',
        address_complement: form.addressComplement || '', address_neighborhood: form.addressNeighborhood || '',
        address_city: form.addressCity || '', address_state: form.addressState || '', address_zip: form.addressZip || '',
        utm_source: form.utmSource || '',
      };
      if (editing) { await updateClient(editing.id, payload); toast.success("Cliente salvo com sucesso"); }
      else { await addClient(payload as any); toast.success("Cliente cadastrado com sucesso!"); }
      setOpen(false); await load();
    } catch (e: any) {
      console.error('[Clients] handleSave error:', e);
      toast.error(e.message || 'Erro ao cadastrar cliente. Tente novamente.');
    } finally {
      setLoading(false);
    }
  };

  const handleDeleteRequest = async (c: Client) => {
    try {
      const contracts = await getContractsByClient(c.id);
      if (contracts.length > 0) {
        toast.error(`Este cliente possui ${contracts.length} contrato(s). Exclua os contratos primeiro.`);
        return;
      }
      setDeleteTarget(c);
    } catch (e: any) { toast.error(getSafeErrorMessage(e)); }
  };

  const handleDeleteConfirm = async () => {
    if (!deleteTarget) return;
    try { await deleteClient(deleteTarget.id); toast.success("Cliente removido"); setDeleteTarget(null); await load(); }
    catch (e: any) { toast.error(getSafeErrorMessage(e)); }
  };

  const set = (field: string, value: string) => setForm((p) => ({ ...p, [field]: value }));

  const getDisplayAddress = (c: Client) => {
    if (c.addressStreet) {
      return formatFullAddress(c).replace(/\n/g, ", ");
    }
    return c.address || "—";
  };

  const clientStats = useMemo(() => {
    const spDayMonth = new Intl.DateTimeFormat("pt-BR", {
      timeZone: "America/Sao_Paulo",
      day: "2-digit",
      month: "2-digit",
    }).format(new Date());

    return {
      total: clients.length,
      createdToday: clients.filter((client) => {
        if (!client.createdAt) return false;
        return saoPauloDay.format(new Date(client.createdAt)) === todayKey;
      }).length,
      spDayMonth,
    };
  }, [clients, saoPauloDay, todayKey]);

  return (
    <div className="animate-fade-in space-y-6">
      {!isMobile && (
        <div className="fc-reveal flex items-start justify-between">
          <div>
            <h1 className="text-2xl font-extrabold tracking-tight" style={{ color: 'var(--fc-text-900)' }}>Clientes</h1>
            <p className="text-sm mt-0.5" style={{ color: 'var(--fc-text-500)' }}>
              {clients.length} cliente{clients.length !== 1 ? "s" : ""} cadastrado{clients.length !== 1 ? "s" : ""}
            </p>
          </div>
          <button onClick={openNew}
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-semibold text-white bg-[#5B50F0] hover:bg-[#4F46E5] shadow-sm transition-colors">
            <Plus size={15} /> Novo cliente
          </button>
        </div>
      )}

      <div className="fc-stagger grid grid-cols-2 lg:grid-cols-4 gap-3">
        {[
          {
            key: "total",
            label: "Clientes cadastrados",
            value: clientStats.total,
            icon: Users,
            iconBg: "var(--fc-green-bg)",
            iconColor: "var(--fc-green)",
          },
          {
            key: "today",
            label: `Novos ${clientStats.spDayMonth}`,
            value: clientStats.createdToday,
            icon: UserPlus,
            iconBg: "var(--fc-blue-bg)",
            iconColor: "var(--fc-blue)",
          },
        ].map(({ key, label, value, icon: Icon, iconBg, iconColor }) => {
          const isActive = periodFilter === key || (key === "total" && periodFilter === "all");
          return (
          <button
            key={key}
            type="button"
            onClick={() => setPeriodFilter(key === "total" ? "all" : key)}
            className="bg-white rounded-2xl border p-4 transition-all text-left hover:-translate-y-0.5 hover:shadow-sm"
            style={{
              borderColor: isActive ? "#5B50F0" : "#EAECF0",
              boxShadow: isActive ? "0 0 0 3px rgba(91,80,240,0.08)" : undefined,
            }}
          >
            <div className="flex items-center gap-2 mb-2">
              <div className="w-7 h-7 rounded-lg flex items-center justify-center shrink-0" style={{ background: iconBg }}>
                <Icon size={13} style={{ color: iconColor }} />
              </div>
              <span className="text-xs font-medium truncate" style={{ color: "var(--fc-text-500)" }}>{label}</span>
            </div>
            <p className="text-2xl font-bold tabular-nums" style={{ color: "var(--fc-text-900)" }}>{formatCompactNumber(value)}</p>
          </button>
        )})}
      </div>

      <div className={isMobile ? "flex items-center gap-3" : "grid grid-cols-1 gap-3 sm:grid-cols-[minmax(260px,1fr)_180px_180px]"}>
        <div className={isMobile ? "relative min-w-0 flex-1" : "relative"}>
          <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2" style={{ color: 'var(--fc-text-300)' }} />
          <Input placeholder="Buscar por nome, CPF ou telefone"
                 className={isMobile ? "pl-9 h-9 text-sm rounded-lg border-[#EAECF0] bg-white focus:border-[#5B50F0]" : "pl-9 h-10 text-sm rounded-xl border-[#EAECF0] bg-white focus:border-[#5B50F0]"}
                 value={search} onChange={(e) => setSearch(e.target.value)} />
        </div>
        {isMobile && <Filter size={13} className="shrink-0 text-muted-foreground" />}
        <Select value={originFilter} onValueChange={setOriginFilter}>
          <SelectTrigger className={isMobile ? "h-9 w-40 rounded-lg border-[#EAECF0] bg-white text-xs" : "h-10 rounded-xl border-[#EAECF0] bg-white text-sm"}>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">{isMobile ? "Todos" : "Todas as origens"}</SelectItem>
            {ORIGIN_OPTIONS.map((origin) => (
              <SelectItem key={origin} value={origin}>{origin}</SelectItem>
            ))}
            <SelectItem value="empty">Sem origem</SelectItem>
          </SelectContent>
        </Select>
        {!isMobile && (
          <Select value={periodFilter} onValueChange={setPeriodFilter}>
            <SelectTrigger className="h-10 rounded-xl border-[#EAECF0] bg-white text-sm">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Todos os clientes</SelectItem>
              <SelectItem value="today">Clientes de hoje</SelectItem>
            </SelectContent>
          </Select>
        )}
      </div>

      {pageLoading ? (
        <TableSkeleton rows={6} cols={isMobile ? 2 : 5} />
      ) : isMobile ? (
        <div className="space-y-3 stagger-fade-in">
          {filtered.length === 0 ? (
            <div className="text-center text-muted-foreground py-16 text-sm">
              <Users size={40} className="mx-auto mb-3 text-muted-foreground/30" />
              <p>Nenhum cliente encontrado</p>
            </div>
          ) : (
            filtered.map((c) => (
              <div key={c.id} className="rounded-2xl border bg-card shadow-sm overflow-hidden transition-all duration-200">
                <div className="p-4">
                  <div className="flex items-start justify-between mb-2">
                     <div className="flex-1 min-w-0">
                       <p className="font-display font-semibold text-base truncate">{c.name}</p>
                       {c.cpf && <p className="text-xs text-muted-foreground tabular-nums mt-0.5">CPF: {cpfMask(c.cpf)}</p>}
                     </div>
                     {c.utmSource && (
                       <span className={`inline-flex items-center gap-1 text-[10px] font-semibold px-2 py-0.5 rounded-full ${c.utmSource === "Tráfego Pago" ? "bg-primary/15 text-primary" : "bg-success/15 text-success"}`}>
                         <Megaphone size={10} /> {c.utmSource}
                       </span>
                     )}
                   </div>
                   {c.phone && (
                     <a href={`tel:${c.phone.replace(/\D/g, "")}`} className="text-sm text-primary flex items-center gap-1.5 mb-2">
                       <Phone size={14} /> {phoneMask(c.phone)}
                     </a>
                   )}
                   {(c.addressStreet || c.address) && (
                     <p className="text-xs text-muted-foreground line-clamp-1">{getDisplayAddress(c)}</p>
                   )}
                </div>
                <div className="flex border-t border-border">
                  <button
                    className="flex-1 flex items-center justify-center gap-1.5 py-3 text-sm font-medium text-muted-foreground hover:bg-muted/50 transition-colors"
                    onClick={() => openEdit(c)}
                  >
                    <Pencil size={15} /> Editar
                  </button>
                  <button
                    className="flex items-center justify-center gap-1.5 px-4 py-3 text-sm font-medium text-destructive hover:bg-destructive/5 transition-colors border-l border-border"
                    onClick={() => handleDeleteRequest(c)}
                  >
                    <Trash2 size={15} />
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      ) : (
        <div className="overflow-x-auto">
          <FcTable>
            <FcThead>
              <FcTh>Nome</FcTh>
              <FcTh className="hidden sm:table-cell">CPF</FcTh>
              <FcTh className="hidden md:table-cell">Telefone</FcTh>
              <FcTh className="hidden lg:table-cell">Origem</FcTh>
              <FcTh className="hidden xl:table-cell">Endereço</FcTh>
              <FcTh className="text-right">Ações</FcTh>
            </FcThead>
            <tbody>
              {filtered.length === 0 ? (
                <FcTr>
                  <FcTd className="py-12 text-center" colSpan={6 as any}>
                    Nenhum cliente encontrado
                  </FcTd>
                </FcTr>
              ) : (
                filtered.map((c) => (
                  <FcTr key={c.id}>
                    <FcTd><span className="font-semibold" style={{ color: 'var(--fc-text-900)' }}>{c.name}</span></FcTd>
                    <FcTd className="hidden sm:table-cell tabular-nums">{c.cpf ? cpfMask(c.cpf) : "—"}</FcTd>
                    <FcTd className="hidden md:table-cell">{c.phone ? phoneMask(c.phone) : "—"}</FcTd>
                    <FcTd className="hidden lg:table-cell">
                      {c.utmSource ? (
                        <span className="inline-flex items-center gap-1 text-[11px] font-semibold px-2.5 py-0.5 rounded-full"
                              style={c.utmSource === "Tráfego Pago"
                                ? { background: 'var(--fc-blue-bg)', color: 'var(--fc-blue-dk)' }
                                : { background: 'var(--fc-green-bg)', color: 'var(--fc-green-dk)' }}>
                          {c.utmSource}
                        </span>
                      ) : (
                        <span className="text-xs" style={{ color: 'var(--fc-text-300)' }}>Não definido</span>
                      )}
                    </FcTd>
                    <FcTd className="hidden xl:table-cell max-w-[250px] truncate">{getDisplayAddress(c)}</FcTd>
                    <FcTd className="text-right">
                      <div className="flex items-center justify-end gap-1">
                        <button onClick={() => openEdit(c)}
                                className="h-8 w-8 rounded-lg flex items-center justify-center transition-colors"
                                style={{ color: 'var(--fc-text-500)' }}>
                          <Pencil size={14} />
                        </button>
                        <button onClick={() => handleDeleteRequest(c)}
                                className="h-8 w-8 rounded-lg flex items-center justify-center hover:bg-[#FFF1F3] transition-colors"
                                style={{ color: '#C01048' }}>
                          <Trash2 size={14} />
                        </button>
                      </div>
                    </FcTd>
                  </FcTr>
                ))
              )}
            </tbody>
          </FcTable>
        </div>
      )}

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent hideClose={isMobile} className={isMobile ? "max-w-[100vw] w-full h-[100dvh] max-h-[100dvh] rounded-none border-0 flex flex-col p-0" : "max-w-lg max-h-[90vh] overflow-y-auto"}>
          {isMobile && (
            <div className="shrink-0 flex items-center justify-between border-b border-border px-4" style={{ paddingTop: "calc(env(safe-area-inset-top, 0px) + 12px)", paddingBottom: "12px" }}>
              <div>
                <h2 className="text-[17px] font-bold" style={{ color: 'var(--fc-text-900)' }}>{editing ? "Editar cliente" : "Novo cliente"}</h2>
                <p className="text-xs text-muted-foreground mt-0.5">{editing ? "Atualize as informações" : "Preencha os dados"}</p>
              </div>
              <button onClick={() => setOpen(false)} className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl hover:bg-muted" aria-label="Fechar">
                <Plus size={20} className="rotate-45" />
              </button>
            </div>
          )}
          {!isMobile && (
            <DialogHeader>
              <DialogTitle className="text-[17px] font-bold" style={{ color: 'var(--fc-text-900)' }}>{editing ? "Editar cliente" : "Novo cliente"}</DialogTitle>
              <p className="text-xs text-muted-foreground mt-1">{editing ? "Atualize as informações do cliente" : "Preencha os dados para cadastrar um novo cliente"}</p>
            </DialogHeader>
          )}
          <div className={isMobile ? "flex-1 overflow-y-auto px-4 py-5" : ""}>
          <div className="grid gap-5 py-3">
            {/* Personal info */}
            <div className="space-y-4">
              <p className="text-[11px] font-semibold text-muted-foreground uppercase tracking-widest">Dados pessoais</p>
              <div className="grid gap-1.5">
                <Label className="text-xs font-medium text-muted-foreground">Nome completo *</Label>
                <Input
                  value={form.name}
                  onChange={(e) => set("name", e.target.value)}
                  onBlur={() => setTouched(p => ({ ...p, name: true }))}
                  className="rounded-lg"
                  style={{ borderColor: getFieldError('name') ? '#F63D68' : undefined }}
                />
                {getFieldError('name') && (
                  <p className="text-xs" style={{ color: '#F63D68' }}>{getFieldError('name')}</p>
                )}
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div className="grid gap-1.5">
                  <Label className="text-xs font-medium text-muted-foreground">CPF</Label>
                  <Input value={form.cpf} onChange={(e) => set("cpf", cpfMask(e.target.value))} placeholder="000.000.000-00" maxLength={14} className="rounded-lg tabular-nums" />
                </div>
                <div className="grid gap-1.5">
                  <Label className="text-xs font-medium text-muted-foreground">Telefone</Label>
                  <Input value={form.phone} onChange={(e) => set("phone", phoneMask(e.target.value))} placeholder="(00) 00000-0000" maxLength={15} className="rounded-lg tabular-nums" />
                </div>
              </div>
              <div className="grid gap-1.5">
                <Label className="text-xs font-medium text-muted-foreground">Origem do lead</Label>
                <Select value={form.utmSource} onValueChange={(v) => set("utmSource", v)}>
                  <SelectTrigger className="rounded-lg">
                    <SelectValue placeholder="Selecione a origem" />
                  </SelectTrigger>
                  <SelectContent>
                    {ORIGIN_OPTIONS.map((o) => (
                      <SelectItem key={o} value={o}>{o}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            {/* Address section */}
            <div className="space-y-4 rounded-xl border border-border bg-secondary/30 p-4">
              <p className="text-[11px] font-semibold text-muted-foreground uppercase tracking-widest">Endereço</p>

              <div className="grid grid-cols-[140px_1fr] gap-3">
                <div className="grid gap-1.5">
                  <Label className="text-xs font-medium text-muted-foreground">CEP</Label>
                  <div className="flex gap-1.5 items-center">
                    <Input
                      value={form.addressZip}
                      onChange={(e) => {
                        const formatted = cepMask(e.target.value);
                        set("addressZip", formatted);
                        if (formatted.replace(/\D/g, "").length === 8) handleCepLookup(formatted);
                      }}
                      placeholder="00000-000"
                      maxLength={9}
                      className="rounded-lg tabular-nums"
                    />
                    {loadingCep && <Loader2 size={14} className="animate-spin text-muted-foreground shrink-0" />}
                  </div>
                </div>
                <div className="grid gap-1.5">
                  <Label className="text-xs font-medium text-muted-foreground">Logradouro</Label>
                  <Input value={form.addressStreet} onChange={(e) => set("addressStreet", e.target.value)} placeholder="Rua, Avenida..." className="rounded-lg" />
                </div>
              </div>

              <div className="grid grid-cols-[100px_1fr] gap-3">
                <div className="grid gap-1.5">
                  <Label className="text-xs font-medium text-muted-foreground">Número</Label>
                  <Input value={form.addressNumber} onChange={(e) => set("addressNumber", e.target.value)} placeholder="Nº" className="rounded-lg" />
                </div>
                <div className="grid gap-1.5">
                  <Label className="text-xs font-medium text-muted-foreground">Complemento</Label>
                  <Input value={form.addressComplement} onChange={(e) => set("addressComplement", e.target.value)} placeholder="Apto, bloco... (opcional)" className="rounded-lg" />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div className="grid gap-1.5">
                  <Label className="text-xs font-medium text-muted-foreground">Bairro</Label>
                  <Input value={form.addressNeighborhood} onChange={(e) => set("addressNeighborhood", e.target.value)} className="rounded-lg" />
                </div>
                <div className="grid gap-1.5">
                  <Label className="text-xs font-medium text-muted-foreground">Cidade</Label>
                  <Input value={form.addressCity} onChange={(e) => set("addressCity", e.target.value)} className="rounded-lg" />
                </div>
                <div className="grid gap-1.5">
                  <Label className="text-xs font-medium text-muted-foreground">Estado</Label>
                  <Input value={form.addressState} onChange={(e) => set("addressState", e.target.value)} placeholder="UF" maxLength={2} className="rounded-lg" />
                </div>
              </div>
            </div>

            <div className="grid gap-1.5">
              <Label className="text-xs font-medium text-muted-foreground">Observações</Label>
              <Textarea value={form.notes} onChange={(e) => set("notes", e.target.value)} rows={3} className="rounded-lg" placeholder="Informações adicionais sobre o cliente (opcional)" />
            </div>
            {isMobile ? null : <Button onClick={handleSave} disabled={loading} className="mt-1 rounded-lg h-10">{loading ? (editing ? "Salvando..." : "Cadastrando...") : (editing ? "Salvar cliente" : "Cadastrar cliente")}</Button>}
          </div>
          </div>
          {isMobile && (
            <div className="shrink-0 flex flex-col gap-2 px-4 pt-3 border-t border-border bg-background" style={{ paddingBottom: "calc(env(safe-area-inset-bottom, 0px) + 16px)" }}>
              <Button onClick={handleSave} disabled={loading} className="h-12 w-full font-semibold rounded-lg">{loading ? (editing ? "Salvando..." : "Cadastrando...") : (editing ? "Salvar cliente" : "Cadastrar cliente")}</Button>
              <Button variant="outline" className="h-12 w-full rounded-lg" onClick={() => setOpen(false)}>Cancelar</Button>
            </div>
          )}
        </DialogContent>
      </Dialog>

      <AlertDialog open={!!deleteTarget} onOpenChange={(open) => !open && setDeleteTarget(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle className="font-display">Excluir cliente</AlertDialogTitle>
            <AlertDialogDescription>
              Tem certeza que deseja excluir <strong>{deleteTarget?.name}</strong>? Esta ação é irreversível.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction className="bg-destructive text-destructive-foreground hover:bg-destructive/90" onClick={handleDeleteConfirm}>
              Excluir cliente
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
