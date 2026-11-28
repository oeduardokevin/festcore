import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { isLabSlug } from '@/lib/testLab';

vi.mock('@/integrations/supabase/client', () => ({
  supabase: { channel: () => ({ on: () => ({ subscribe: () => ({}) }) }), removeChannel: () => undefined, from: () => ({ select: () => ({ order: () => ({ limit: async () => ({ data: [] }) }) }) }), functions: { invoke: async () => ({}) } },
}));
vi.mock('@/data/store', () => ({ addClient: vi.fn(), updateClient: vi.fn() }));

import { AdminSupportBell } from '@/components/support/AdminSupport';
import ClientFormSheet from '@/components/clients/ClientFormSheet';

const ticket = (o: object) => ({ id: 't1', tenant_id: 'x', status: 'open', unread_admin: 3, last_sender: 'tenant', last_preview: 'Oi, preciso de ajuda', last_message_at: new Date().toISOString(), waiting_since: new Date().toISOString(), tenants: { name: 'Espaço Teste', plan_status: 'trial' }, ...o }) as never;

describe('painel admin', () => {
  it('reconhece o espaço de testes pelo endereço', () => {
    expect(isLabSlug('laboratorio-festcore-teste')).toBe(true);
    expect(isLabSlug('laboratorio-festcore-teste-2')).toBe(true);
    expect(isLabSlug('espaco-lamonie')).toBe(false);
    expect(isLabSlug(undefined)).toBe(false);
  });

  it('sino de suporte mostra o número e abre a lista', () => {
    const onOpen = vi.fn();
    render(<AdminSupportBell data={{ tickets: [ticket({})], loading: false, unread: 3, reload: async () => undefined }} onOpen={onOpen} />);
    expect(screen.getByText('3')).toBeTruthy();
    fireEvent.click(screen.getByLabelText(/Suporte: 3 mensagens novas/));
    fireEvent.click(screen.getByText('Espaço Teste'));
    expect(onOpen).toHaveBeenCalledTimes(1);
  });

  it('formulário de cliente exige o nome e esconde o endereço até pedir', () => {
    render(<ClientFormSheet open onClose={() => undefined} editing={null} clients={[]} onSaved={() => undefined} onOpenOther={() => undefined} />);
    expect(screen.getByText('Novo cliente')).toBeTruthy();
    expect(screen.queryByPlaceholderText('00000-000')).toBeNull();
    fireEvent.click(screen.getByText('Adicionar endereço'));
    expect(screen.getByPlaceholderText('00000-000')).toBeTruthy();
    fireEvent.click(screen.getByText('Cadastrar cliente'));
    expect(screen.getByText('Escreva o nome do cliente')).toBeTruthy();
  });
});
