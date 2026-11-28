import { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { Plus, Search, Pencil, Trash2, Loader2, Phone, Users, UserPlus, Megaphone, Filter, X, Copy, GitMerge } from "lucide-react";
import MergeClientsSheet from "@/components/clients/MergeClientsSheet";
import ClientFormSheet from "@/components/clients/ClientFormSheet";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useIsMobile } from "@/hooks/use-mobile";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "sonner";
import { getSafeErrorMessage } from "@/lib/errorSanitizer";
import { deleteClient, getContractsByClient } from "@/data/store";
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

export default function Clients() {
  const isMobile = useIsMobile();
  const { tenant } = useTenant();
  const [clients, setClients] = useState<Client[]>([]);
  const [search, setSearch] = useState("");
  const [originFilter, setOriginFilter] = useState("all");
  const [periodFilter, setPeriodFilter] = useState("all");
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<Client | null>(null);
  const [mergeOpen, setMergeOpen] = useState(false);
  const [dupCount, setDupCount] = useState(0);
  const [pageLoading, setPageLoading] = useState(true);
  const [deleteTarget, setDeleteTarget] = useState<Client | null>(null);

  const [searchParams, setSearchParams] = useSearchParams();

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

  const norm = (t: string) => (t || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
  const monthKey = todayKey.slice(0, 7);
  const filtered = clients.filter((c) => {
    const raw = search.trim();
    const query = norm(raw);
    const digits = raw.replace(/\D/g, "");
    const matchesSearch =
      !query ||
      norm(c.name).includes(query) ||
      norm(c.email || "").includes(query) ||
      (digits.length >= 2 && ((c.cpf || "").replace(/\D/g, "").includes(digits) || (c.phone || "").replace(/\D/g, "").includes(digits)));

    const matchesOrigin =
      originFilter === "all" ||
      (originFilter === "empty" ? !c.utmSource : c.utmSource === originFilter);

    const created = c.createdAt ? saoPauloDay.format(new Date(c.createdAt)) : "";
    const matchesPeriod =
      periodFilter === "all" ||
      (periodFilter === "today" && created === todayKey) ||
      (periodFilter === "month" && created.startsWith(monthKey));

    return matchesSearch && matchesOrigin && matchesPeriod;
  });

  useEffect(() => {
    if (!tenant?.id || !clients.length) { setDupCount(0); return; }
    (supabase as any).rpc("client_duplicates", { p_tenant: tenant.id }).then(({ data }: any) => setDupCount(Array.isArray(data) ? data.length : 0));
  }, [tenant?.id, clients.length]);
  const openNew = () => { setEditing(null); setOpen(true); };
  const openEdit = (c: Client) => { setEditing(c); setOpen(true); };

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

  const getDisplayAddress = (c: Client) => {
    if (c.addressStreet) {
      return formatFullAddress(c).replace(/\n/g, ", ");
    }
    return c.address || "—";
  };

  const clientStats = useMemo(() => ({
    total: clients.length,
    createdToday: clients.filter((c) => c.createdAt && saoPauloDay.format(new Date(c.createdAt)) === todayKey).length,
    createdMonth: clients.filter((c) => c.createdAt && saoPauloDay.format(new Date(c.createdAt)).startsWith(todayKey.slice(0, 7))).length,
    fromAds: clients.filter((c) => c.utmSource === "Tráfego Pago").length,
  }), [clients, saoPauloDay, todayKey]);

  const AVATAR = ["#5B50F0", "#12B76A", "#F79009", "#EC4899", "#2E90FA", "#7A5AF8", "#0BA5EC", "#EF6820"];
  const avatarColor = (name: string) => AVATAR[[...name].reduce((s, ch) => s + ch.charCodeAt(0), 0) % AVATAR.length];
  const initials = (name: string) => name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join("").toUpperCase() || "?";
  const originChips = [
    { value: "all", label: "Todos" },
    ...ORIGIN_OPTIONS.map((o) => ({ value: o, label: o === "Tráfego Pago" ? "Anúncios" : o })),
    { value: "empty", label: "Sem origem" },
  ];
  const periodTiles = [
    { key: "all", label: "Cadastrados", short: "Total", value: clientStats.total, icon: Users, tone: "var(--fc-primary)" },
    { key: "month", label: "Novos este mês", short: "Este mês", value: clientStats.createdMonth, icon: UserPlus, tone: "var(--fc-income)" },
    { key: "today", label: "Novos hoje", short: "Hoje", value: clientStats.createdToday, icon: UserPlus, tone: "var(--fc-receivable)" },
  ];

  return (
    <div className="space-y-4">
      {/* Topo */}
      <div className="flex items-end justify-between gap-3">
        <div>
          <h1 className="text-[26px] font-extrabold tracking-tight" style={{ color: "var(--fc-text-900)" }}>Clientes</h1>
          <p className="text-[13.5px]" style={{ color: "var(--fc-text-500)" }}>
            {clients.length} cliente{clients.length !== 1 ? "s" : ""} cadastrado{clients.length !== 1 ? "s" : ""}
            {clientStats.fromAds > 0 && <> · {clientStats.fromAds} vieram de anúncios</>}
          </p>
        </div>
        <button onClick={openNew} className="inline-flex h-11 items-center gap-2 rounded-full px-4 text-[14px] font-bold text-white shadow-sm transition active:scale-[0.97]"
                style={{ background: "var(--fc-primary)", boxShadow: "0 10px 24px -12px var(--fc-primary)" }}>
          <Plus size={17} /> <span className="hidden sm:inline">Novo cliente</span><span className="sm:hidden">Novo</span>
        </button>
      </div>

      {dupCount > 0 && (
        <button type="button" onClick={() => setMergeOpen(true)} className="flex w-full items-center gap-3 rounded-[20px] border p-3 text-left transition hover:-translate-y-0.5"
                style={{ borderColor: "color-mix(in oklab, var(--fc-receivable) 35%, transparent)", background: "color-mix(in oklab, var(--fc-receivable) 8%, transparent)" }}>
          <span className="grid h-10 w-10 shrink-0 place-items-center rounded-2xl" style={{ background: "var(--fc-surface)", color: "var(--fc-receivable)" }}><GitMerge size={18} /></span>
          <span className="min-w-0 flex-1">
            <span className="block text-[14px] font-bold" style={{ color: "var(--fc-text-900)" }}>{dupCount === 1 ? "1 cliente parece estar repetido" : `${dupCount} clientes parecem estar repetidos`}</span>
            <span className="block text-[12.5px]" style={{ color: "var(--fc-text-500)" }}>Mesmo nome em mais de um cadastro. Toque para conferir e juntar.</span>
          </span>
          <span className="shrink-0 text-[13px] font-bold" style={{ color: "var(--fc-primary)" }}>Conferir</span>
        </button>
      )}

      <MergeClientsSheet open={mergeOpen} onClose={() => setMergeOpen(false)} onMerged={load} />
      {/* Resumo (toca para filtrar) */}
      <div className="grid grid-cols-3 gap-2 sm:gap-3">
        {periodTiles.map((t, i) => {
          const on = periodFilter === t.key;
          return (
            <button key={t.key} type="button" onClick={() => setPeriodFilter(t.key)} aria-pressed={on}
                    className="fc-tile fc-tile-link fc-rise !p-3 sm:!p-4" style={{ ["--i" as string]: i, ...(on ? { borderColor: t.tone, boxShadow: `0 0 0 3px color-mix(in oklab, ${t.tone} 14%, transparent)` } : {}) }}>
              <span className="flex items-center gap-1.5 text-[12px] font-semibold sm:text-[13px]" style={{ color: "var(--fc-text-500)" }}>
                <t.icon size={14} style={{ color: t.tone }} /> <span className="truncate sm:hidden">{t.short}</span><span className="hidden truncate sm:inline">{t.label}</span>
              </span>
              <span className="mt-1 block text-[24px] font-extrabold leading-none fc-num sm:text-[28px]" style={{ color: "var(--fc-text-900)" }}>{formatCompactNumber(t.value)}</span>
            </button>
          );
        })}
      </div>

      {/* Busca e origem */}
      <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center">
        <label className="relative block sm:max-w-sm sm:flex-1">
          <Search size={17} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2" style={{ color: "var(--fc-text-300)" }} />
          <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Buscar por nome, telefone ou CPF" aria-label="Buscar clientes"
                 className="h-11 w-full rounded-full border bg-white pl-10 pr-10 text-[15px] outline-none transition focus:border-[#5B50F0] focus:ring-4 focus:ring-[#5B50F0]/10 dark:bg-white/5"
                 style={{ borderColor: "var(--fc-line)", color: "var(--fc-text-900)" }} />
          {search && (
            <button type="button" onClick={() => setSearch("")} aria-label="Limpar busca" className="absolute right-1 top-1/2 grid h-9 w-9 -translate-y-1/2 place-items-center rounded-full hover:bg-black/[0.05]" style={{ color: "var(--fc-text-500)" }}>
              <X size={16} />
            </button>
          )}
        </label>
        <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-0.5 sm:mx-0 sm:px-0" style={{ scrollbarWidth: "none" }} role="group" aria-label="Filtrar por origem">
          {originChips.map((o) => (
            <button key={o.value} type="button" aria-pressed={originFilter === o.value} onClick={() => setOriginFilter(o.value)} className="fc-chip-btn">
              {o.value !== "all" && o.value !== "empty" && <Megaphone size={14} />} {o.label}
            </button>
          ))}
        </div>
      </div>

      {/* Lista */}
      {pageLoading ? (
        <TableSkeleton rows={6} cols={isMobile ? 2 : 5} />
      ) : filtered.length === 0 ? (
        <div className="fc-tile py-14 text-center">
          <span className="mx-auto grid h-14 w-14 place-items-center rounded-2xl" style={{ background: "var(--fc-primary-lt)", color: "var(--fc-primary)" }}><Users size={24} /></span>
          <p className="mt-3 text-[16px] font-extrabold" style={{ color: "var(--fc-text-900)" }}>
            {clients.length ? "Nenhum cliente encontrado" : "Nenhum cliente ainda"}
          </p>
          <p className="mx-auto mt-1 max-w-sm text-[13.5px]" style={{ color: "var(--fc-text-500)" }}>
            {clients.length ? "Tente outro nome, telefone ou tire os filtros." : "Cadastre o primeiro ou receba uma reserva pelo seu site — o cliente entra aqui sozinho."}
          </p>
          {clients.length ? (
            <button type="button" onClick={() => { setSearch(""); setOriginFilter("all"); setPeriodFilter("all"); }} className="mt-4 text-[14px] font-bold" style={{ color: "var(--fc-primary)" }}>Limpar filtros</button>
          ) : (
            <button type="button" onClick={openNew} className="mt-4 inline-flex h-11 items-center gap-2 rounded-full px-5 text-[14px] font-bold text-white" style={{ background: "var(--fc-primary)" }}><Plus size={16} /> Novo cliente</button>
          )}
        </div>
      ) : (
        <ul className="grid gap-2.5 md:grid-cols-2 xl:grid-cols-3" aria-label="Lista de clientes">
          {filtered.map((c, i) => {
            const phone = (c.phone || "").replace(/\D/g, "");
            const color = avatarColor(c.name || "?");
            return (
              <li key={c.id} className="fc-tile fc-rise flex flex-col !p-0" style={{ ["--i" as string]: Math.min(i, 12) }}>
                <button type="button" onClick={() => openEdit(c)} className="flex items-start gap-3 p-4 text-left">
                  <span className="grid h-11 w-11 shrink-0 place-items-center rounded-full text-[14px] font-extrabold text-white" style={{ background: color }}>{initials(c.name || "")}</span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[15.5px] font-extrabold" style={{ color: "var(--fc-text-900)" }}>{c.name}</span>
                    <span className="block text-[13px] fc-num" style={{ color: "var(--fc-text-500)" }}>{c.phone ? phoneMask(c.phone) : "Sem telefone"}{c.cpf ? ` · CPF ${cpfMask(c.cpf)}` : ""}</span>
                    {(c.addressStreet || c.address) && <span className="mt-0.5 block truncate text-[12px]" style={{ color: "var(--fc-text-300)" }}>{getDisplayAddress(c)}</span>}
                  </span>
                  {c.utmSource && (
                    <span className="shrink-0 rounded-full px-2 py-0.5 text-[11px] font-bold"
                          style={c.utmSource === "Tráfego Pago" ? { background: "color-mix(in oklab, var(--fc-receivable) 12%, transparent)", color: "var(--fc-receivable)" } : { background: "color-mix(in oklab, var(--fc-income) 12%, transparent)", color: "var(--fc-income)" }}>
                      {c.utmSource === "Tráfego Pago" ? "Anúncio" : c.utmSource}
                    </span>
                  )}
                </button>
                <div className="mt-auto flex border-t" style={{ borderColor: "var(--fc-line)" }}>
                  {phone ? (
                    <a href={`https://wa.me/55${phone}`} target="_blank" rel="noopener noreferrer" className="flex h-11 flex-1 items-center justify-center gap-1.5 text-[13.5px] font-bold transition hover:bg-black/[0.03]" style={{ color: "#16A34A" }}>
                      <Phone size={15} /> WhatsApp
                    </a>
                  ) : <span className="flex-1" />}
                  <button type="button" onClick={() => openEdit(c)} className="flex h-11 flex-1 items-center justify-center gap-1.5 border-l text-[13.5px] font-semibold transition hover:bg-black/[0.03]" style={{ borderColor: "var(--fc-line)", color: "var(--fc-text-700)" }}>
                    <Pencil size={15} /> Editar
                  </button>
                  <button type="button" onClick={() => handleDeleteRequest(c)} aria-label={`Excluir ${c.name}`} className="flex h-11 w-12 items-center justify-center border-l transition hover:bg-[#FFF1F3]" style={{ borderColor: "var(--fc-line)", color: "#C01048" }}>
                    <Trash2 size={15} />
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
      )}

      <ClientFormSheet open={open} onClose={() => setOpen(false)} editing={editing} clients={clients} onSaved={load} onOpenOther={openEdit} />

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
