// Novo cliente / Editar cliente: folha com dados da pessoa, origem e endereço (CEP preenche o resto).
import { useEffect, useMemo, useState } from 'react';
import { Copy, Loader2, MapPin, UserPlus, Users } from 'lucide-react';
import { toast } from 'sonner';
import { Sheet } from '@/components/kit/Sheet';
import { Block, Chips, Field, FooterButtons, INPUT, inputStyle } from '@/components/form/FormKit';
import { CityCombobox, StateSelect } from '@/components/form/RegionFields';
import { addClient, updateClient } from '@/data/store';
import { cpfMask, phoneMask } from '@/lib/masks';
import { cepMask, lookupCep, onlyDigits } from '@/lib/brazilLocations';
import type { Client } from '@/types';

const ORIGINS = [{ value: 'Orgânico', label: 'Orgânico' }, { value: 'Tráfego Pago', label: 'Anúncios' }];

const EMPTY = { name: '', cpf: '', phone: '', origin: '', zip: '', street: '', number: '', complement: '', neighborhood: '', city: '', state: '', notes: '' };
type Form = typeof EMPTY;

const fromClient = (c: Client): Form => ({
  name: c.name, cpf: c.cpf, phone: c.phone, origin: c.utmSource || '', zip: c.addressZip, street: c.addressStreet, number: c.addressNumber,
  complement: c.addressComplement, neighborhood: c.addressNeighborhood, city: c.addressCity, state: c.addressState, notes: c.notes,
});

export default function ClientFormSheet({ open, onClose, editing, clients, onSaved, onOpenOther }: {
  open: boolean; onClose: () => void; editing: Client | null; clients: Client[]; onSaved: () => void; onOpenOther: (c: Client) => void;
}) {
  const [f, setF] = useState<Form>(EMPTY);
  const [saving, setSaving] = useState(false);
  const [cepBusy, setCepBusy] = useState(false);
  const [showAddress, setShowAddress] = useState(false);
  const [touched, setTouched] = useState(false);

  useEffect(() => {
    if (!open) return;
    const next = editing ? fromClient(editing) : EMPTY;
    setF(next); setTouched(false);
    setShowAddress(!!(next.zip || next.street || next.city));
  }, [open, editing]);

  const set = <K extends keyof Form>(k: K, v: Form[K]) => setF((p) => ({ ...p, [k]: v }));

  const dup = useMemo(() => {
    const cpf = onlyDigits(f.cpf), ph = onlyDigits(f.phone).slice(-11);
    if (cpf.length !== 11 && ph.length < 10) return null;
    const hit = clients.find((c) => c.id !== editing?.id && ((cpf.length === 11 && onlyDigits(c.cpf) === cpf) || (ph.length >= 10 && onlyDigits(c.phone).slice(-11) === ph)));
    return hit ? { client: hit, by: cpf.length === 11 && onlyDigits(hit.cpf) === cpf ? 'CPF' : 'WhatsApp' } : null;
  }, [f.cpf, f.phone, clients, editing?.id]);

  const onCep = async (raw: string) => {
    const masked = cepMask(raw);
    set('zip', masked);
    if (onlyDigits(masked).length !== 8) return;
    setCepBusy(true);
    const info = await lookupCep(masked);
    setCepBusy(false);
    if (!info) { toast.error('CEP não encontrado. Preencha o endereço à mão.'); return; }
    setF((p) => ({ ...p, street: info.street || p.street, neighborhood: info.neighborhood || p.neighborhood, city: info.city || p.city, state: info.state || p.state }));
  };

  const nameError = touched && !f.name.trim() ? 'Escreva o nome do cliente' : undefined;
  const phoneDigits = onlyDigits(f.phone);
  const phoneError = touched && phoneDigits.length > 0 && phoneDigits.length < 10 ? 'Telefone incompleto' : undefined;
  const cpfDigits = onlyDigits(f.cpf);
  const cpfError = touched && cpfDigits.length > 0 && cpfDigits.length !== 11 ? 'O CPF tem 11 números' : undefined;

  const save = async () => {
    setTouched(true);
    if (!f.name.trim() || phoneError || cpfError) return;
    if (dup) { toast.error(`Já existe um cliente com esse ${dup.by}: ${dup.client.name}.`); return; }
    setSaving(true);
    try {
      const payload = {
        name: f.name.trim(), cpf: f.cpf, phone: f.phone, email: '', notes: f.notes,
        address_street: f.street, address_number: f.number, address_complement: f.complement, address_neighborhood: f.neighborhood,
        address_city: f.city, address_state: f.state, address_zip: f.zip, utm_source: f.origin,
      };
      if (editing) { await updateClient(editing.id, payload); toast.success('Cliente salvo'); }
      else { await addClient(payload); toast.success('Cliente cadastrado!'); }
      onClose(); onSaved();
    } catch (e) {
      toast.error(e instanceof Error && e.message ? e.message : 'Não foi possível salvar. Tente de novo.');
    } finally { setSaving(false); }
  };

  return (
    <Sheet open={open} onClose={onClose} wide icon={editing ? <Users size={22} /> : <UserPlus size={22} />}
           title={editing ? 'Editar cliente' : 'Novo cliente'} subtitle={editing ? 'Atualize os dados de contato' : 'Só o nome é obrigatório; o resto você completa depois'}
           footer={<FooterButtons onCancel={onClose} onSave={save} saving={saving} saveLabel={editing ? 'Salvar cliente' : 'Cadastrar cliente'} />}>
      <div className="space-y-5 pb-2">
        <Block title="Contato">
          <Field label="Nome completo" required error={nameError}>
            <input className={INPUT} style={inputStyle} value={f.name} onChange={(e) => set('name', e.target.value)} placeholder="Como o cliente se chama" autoComplete="off" autoFocus />
          </Field>
          <div className="grid gap-3.5 sm:grid-cols-2">
            <Field label="WhatsApp" error={phoneError}>
              <input className={`${INPUT} tabular-nums`} style={inputStyle} inputMode="tel" value={f.phone} onChange={(e) => set('phone', phoneMask(e.target.value))} placeholder="(00) 00000-0000" maxLength={15} />
            </Field>
            <Field label="CPF" error={cpfError}>
              <input className={`${INPUT} tabular-nums`} style={inputStyle} inputMode="numeric" value={f.cpf} onChange={(e) => set('cpf', cpfMask(e.target.value))} placeholder="000.000.000-00" maxLength={14} />
            </Field>
          </div>
          {dup && (
            <div role="alert" className="flex flex-wrap items-center gap-2 rounded-2xl border p-3 text-[13px]" style={{ borderColor: 'color-mix(in oklab, var(--fc-receivable) 35%, transparent)', background: 'color-mix(in oklab, var(--fc-receivable) 8%, transparent)', color: 'var(--fc-text-900)' }}>
              <Copy size={15} style={{ color: 'var(--fc-receivable)' }} />
              <span className="min-w-0 flex-1">Já existe um cliente com esse {dup.by}: <b>{dup.client.name}</b>.</span>
              <button type="button" onClick={() => onOpenOther(dup.client)} className="rounded-full bg-white px-3 py-1.5 text-[12.5px] font-bold" style={{ color: 'var(--fc-primary)' }}>Abrir cadastro</button>
            </div>
          )}
          <Field label="Como chegou até você?">
            <Chips value={f.origin} onChange={(v) => set('origin', v)} options={ORIGINS} />
          </Field>
        </Block>

        <Block title="Endereço" hint="Digite o CEP e o resto se preenche sozinho.">
          {!showAddress ? (
            <button type="button" onClick={() => setShowAddress(true)} className="inline-flex h-11 items-center gap-2 rounded-2xl border border-dashed px-4 text-[14px] font-semibold" style={{ borderColor: 'var(--fc-border, #E4E7EC)', color: 'var(--fc-primary)' }}>
              <MapPin size={16} /> Adicionar endereço
            </button>
          ) : (
            <div className="space-y-3.5">
              <div className="grid gap-3.5 sm:grid-cols-[160px_1fr]">
                <Field label="CEP">
                  <div className="relative">
                    <input className={`${INPUT} tabular-nums`} style={inputStyle} inputMode="numeric" value={f.zip} onChange={(e) => onCep(e.target.value)} placeholder="00000-000" maxLength={9} />
                    {cepBusy && <Loader2 size={16} className="absolute right-3 top-1/2 -translate-y-1/2 animate-spin" style={{ color: 'var(--fc-text-300)' }} />}
                  </div>
                </Field>
                <Field label="Rua">
                  <input className={INPUT} style={inputStyle} value={f.street} onChange={(e) => set('street', e.target.value)} placeholder="Rua, avenida…" />
                </Field>
              </div>
              <div className="grid grid-cols-[110px_1fr] gap-3.5">
                <Field label="Número"><input className={INPUT} style={inputStyle} value={f.number} onChange={(e) => set('number', e.target.value)} placeholder="Nº" /></Field>
                <Field label="Complemento"><input className={INPUT} style={inputStyle} value={f.complement} onChange={(e) => set('complement', e.target.value)} placeholder="Apto, bloco… (opcional)" /></Field>
              </div>
              <Field label="Bairro"><input className={INPUT} style={inputStyle} value={f.neighborhood} onChange={(e) => set('neighborhood', e.target.value)} /></Field>
              <div className="grid grid-cols-[104px_1fr] gap-3.5">
                <StateSelect tone="app" value={f.state} onChange={(v) => setF((p) => ({ ...p, state: v, city: '' }))} />
                <CityCombobox tone="app" uf={f.state} value={f.city} onChange={(v) => set('city', v)} />
              </div>
            </div>
          )}
        </Block>

        <Block title="Observações">
          <textarea rows={3} value={f.notes} onChange={(e) => set('notes', e.target.value)} placeholder="Algo que vale lembrar sobre esse cliente (opcional)"
                    className="w-full rounded-2xl border bg-white px-3.5 py-3 text-[15px] outline-none transition-all placeholder:text-[#98A2B3] focus:border-[#5B50F0] focus:ring-4 focus:ring-[rgb(91_80_240/0.12)]" style={inputStyle} />
        </Block>
      </div>
    </Sheet>
  );
}
