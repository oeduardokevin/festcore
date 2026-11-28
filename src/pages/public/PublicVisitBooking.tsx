import { useState } from 'react';
import { publicPath } from "@/lib/hosts";
import { useParams } from 'react-router-dom';
import { useTenantPublic } from '@/hooks/useTenantPublic';
import { PublicPageHeader } from '@/components/public/PublicPageHeader';
import { PublicPageFooter } from '@/components/public/PublicPageFooter';
import { PublicNotFound } from '@/components/public/PublicNotFound';
import { supabase } from '@/integrations/supabase/client';
import { Calendar, Clock, User, Phone, Mail, CheckCircle2 } from 'lucide-react';

export default function PublicVisitBooking() {
  const { tenantSlug } = useParams<{ tenantSlug: string }>();
  const { tenant, loading, notFound } = useTenantPublic(tenantSlug);
  const [step, setStep] = useState<'form' | 'success'>('form');
  const [submitting, setSubmitting] = useState(false);
  const [form, setForm] = useState({
    name: '', phone: '', email: '',
    date: '', time: '', notes: '',
  });

  const handleSubmit = async () => {
    if (!tenant || !form.name || !form.phone || !form.date || !form.time) return;
    setSubmitting(true);
    try {
      let clientId: string | null = null;
      const { data: existingClient } = await (supabase as any)
        .from('clients')
        .select('id')
        .eq('phone', form.phone)
        .maybeSingle();

      if (existingClient) {
        clientId = existingClient.id;
      } else {
        const { data: newClient } = await (supabase as any)
          .from('clients')
          .insert({ name: form.name, phone: form.phone, email: form.email, lead_source: 'site' })
          .select('id')
          .single();
        if (newClient) clientId = newClient.id;
      }

      await (supabase as any).from('visits').insert({
        client_id: clientId,
        visit_date: form.date,
        visit_time: form.time,
        notes: form.notes,
        status: 'agendado',
        origin: 'link_publico',
      });

      setStep('success');
    } catch (err) {
      console.error(err);
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) return (
    <div className="min-h-screen flex items-center justify-center" style={{ background: '#F7F8FA' }}>
      <div className="w-8 h-8 border-2 border-t-transparent rounded-full animate-spin"
           style={{ borderColor: '#5B50F0', borderTopColor: 'transparent' }} />
    </div>
  );
  if (notFound || !tenant) return <PublicNotFound />;

  const field = (
    label: string,
    key: keyof typeof form,
    type = 'text',
    placeholder = '',
    Icon?: React.ElementType
  ) => (
    <div className="space-y-1.5">
      <label className="block text-xs font-bold uppercase tracking-wide" style={{ color: '#667085' }}>
        {label}
      </label>
      <div className="relative">
        {Icon && (
          <span className="absolute left-3 top-1/2 -translate-y-1/2">
            <Icon size={15} color="#98A2B3" />
          </span>
        )}
        <input
          type={type}
          value={form[key]}
          onChange={e => setForm(prev => ({ ...prev, [key]: e.target.value }))}
          placeholder={placeholder}
          className="w-full border rounded-xl py-2.5 text-sm font-medium outline-none transition-all"
          style={{ borderColor: '#EAECF0', paddingLeft: Icon ? '2.5rem' : '1rem', paddingRight: '1rem', color: '#0F1117' }}
          onFocus={e => (e.target.style.borderColor = '#5B50F0')}
          onBlur={e => (e.target.style.borderColor = '#EAECF0')}
        />
      </div>
    </div>
  );

  return (
    <div className="min-h-screen" style={{ background: '#F7F8FA' }}>
      <PublicPageHeader
        tenant={tenant}
        title="Agendar Visita"
        subtitle={`Preencha os dados abaixo para agendar sua visita ao ${tenant.name}`}
      />

      <div className="max-w-lg mx-auto px-6 py-8">
        {step === 'success' ? (
          <div className="bg-white rounded-3xl p-8 text-center"
               style={{ boxShadow: '0 4px 24px rgba(0,0,0,0.06)' }}>
            <div className="w-16 h-16 rounded-2xl flex items-center justify-center mx-auto mb-5"
                 style={{ background: '#ECFDF3' }}>
              <CheckCircle2 size={32} color="#16A34A" />
            </div>
            <h2 className="text-xl font-extrabold mb-2" style={{ color: '#0F1117' }}>
              Visita agendada! 🎉
            </h2>
            <p className="text-sm mb-1" style={{ color: '#667085' }}>
              Recebemos sua solicitação para o dia <strong>{form.date}</strong> às <strong>{form.time}</strong>.
            </p>
            <p className="text-sm" style={{ color: '#98A2B3' }}>
              Em breve entraremos em contato para confirmar.
            </p>
            {tenant.phone && (
              <a href={`https://wa.me/55${tenant.phone.replace(/\D/g, '')}`}
                 target="_blank" rel="noopener noreferrer"
                 className="mt-6 inline-flex items-center gap-2 px-5 py-3 rounded-xl text-sm font-semibold text-white transition-all hover:opacity-90"
                 style={{ background: '#25D366' }}>
                Falar pelo WhatsApp
              </a>
            )}
          </div>
        ) : (
          <div className="bg-white rounded-3xl p-6" style={{ boxShadow: '0 4px 24px rgba(0,0,0,0.06)' }}>
            <div className="space-y-4">
              <p className="text-xs font-bold uppercase tracking-widest mb-4" style={{ color: '#98A2B3' }}>
                Seus dados
              </p>

              {field('Nome completo *', 'name', 'text', 'Seu nome', User)}
              <div className="grid grid-cols-2 gap-3">
                {field('Telefone *', 'phone', 'tel', '(31) 99999-9999', Phone)}
                {field('E-mail', 'email', 'email', 'seu@email.com', Mail)}
              </div>

              <div className="pt-2">
                <p className="text-xs font-bold uppercase tracking-widest mb-3" style={{ color: '#98A2B3' }}>
                  Data e horário
                </p>
                <div className="grid grid-cols-2 gap-3">
                  {field('Data *', 'date', 'date', '', Calendar)}
                  {field('Horário *', 'time', 'time', '', Clock)}
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="block text-xs font-bold uppercase tracking-wide" style={{ color: '#667085' }}>
                  Observações
                </label>
                <textarea
                  value={form.notes}
                  onChange={e => setForm(prev => ({ ...prev, notes: e.target.value }))}
                  placeholder="Tipo de evento, número de convidados, etc."
                  rows={3}
                  className="w-full border rounded-xl px-4 py-3 text-sm outline-none resize-none"
                  style={{ borderColor: '#EAECF0', color: '#0F1117' }}
                />
              </div>

              <button
                onClick={handleSubmit}
                disabled={submitting || !form.name || !form.phone || !form.date || !form.time}
                className="w-full py-3.5 rounded-xl text-sm font-bold text-white transition-all hover:opacity-90 disabled:opacity-40 mt-2"
                style={{ background: 'linear-gradient(135deg, #5B50F0, #7A5AF8)' }}>
                {submitting ? 'Agendando...' : '✓ Confirmar agendamento'}
              </button>
              <p className="text-[11px] text-center leading-relaxed" style={{ color: '#98A2B3' }}>
                Ao confirmar, você concorda com a{' '}
                <a href={`${publicPath(tenant.slug)}/privacidade`} target="_blank" rel="noopener noreferrer" className="underline">política de privacidade</a> de {tenant.name}.
              </p>
            </div>
          </div>
        )}
      </div>

      <PublicPageFooter tenant={tenant} showPoweredBy={!tenant.settings?.hide_branding} />
    </div>
  );
}
