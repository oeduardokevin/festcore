// festcore.com.br/seguranca: como os dados dos espaços e dos clientes são protegidos (só o que o sistema faz de verdade).
import { useEffect } from 'react';
import { Link } from 'react-router-dom';
import { DatabaseBackup, KeyRound, Lock, ShieldCheck, Users, Wallet } from 'lucide-react';
import { CTA, Eyebrow, Reveal, SimpleHeader, SiteFooter } from './shared';
import { PLATFORM } from '@/lib/legal';

const ITEMS = [
  { icon: Lock, title: 'Conexão criptografada', text: 'Tudo o que vai e volta entre o seu celular ou computador e o FestCore passa por conexão segura (HTTPS).' },
  { icon: Users, title: 'Cada espaço separado', text: 'Os dados de cada empresa ficam isolados no banco de dados: um espaço nunca vê clientes, contratos ou valores de outro.' },
  { icon: KeyRound, title: 'Equipe com permissões', text: 'O dono escolhe o que cada pessoa da equipe pode ver. Sem a permissão de financeiro, os valores ficam escondidos e o próprio servidor bloqueia.' },
  { icon: DatabaseBackup, title: 'Cópia automática todo dia', text: 'Todo dia é feita uma cópia dos dados do seu espaço, guardada por 30 dias, e você pode baixar em planilha quando quiser.' },
  { icon: Wallet, title: 'O dinheiro vai direto para você', text: 'O Pix e os pagamentos dos seus clientes caem na sua conta. O FestCore não segura valores, e os acessos ao Mercado Pago ficam só no servidor.' },
  { icon: ShieldCheck, title: 'LGPD', text: 'Usamos os dados só para o funcionamento do sistema, com Termos de Uso e Política de Privacidade claros. Você pode pedir a exclusão dos seus dados pelo e-mail de contato.' },
];

export default function SecurityPage() {
  useEffect(() => {
    document.title = 'Segurança dos dados | FestCore';
    document.querySelector('meta[name="description"]')?.setAttribute('content', 'Como o FestCore protege os dados dos espaços de festas e dos clientes: criptografia, separação por empresa, permissões, backup diário e LGPD.');
    window.scrollTo({ top: 0 });
  }, []);
  return (
    <div className="relative overflow-x-clip" style={{ background: '#FBFAFF', color: '#101828' }}>
      <SimpleHeader />
      <section className="px-5 pb-10 pt-28 sm:pt-32">
        <Reveal className="mx-auto max-w-3xl text-center">
          <Eyebrow>Segurança</Eyebrow>
          <h1 className="mt-3 text-[34px] font-extrabold leading-tight tracking-tight sm:text-[46px]">Os dados do seu espaço bem guardados</h1>
          <p className="mx-auto mt-4 max-w-2xl text-[17px] leading-relaxed" style={{ color: '#475467' }}>Clientes, contratos e valores são o coração do seu negócio. Veja como o FestCore cuida deles.</p>
        </Reveal>
      </section>
      <section className="px-5 pb-16">
        <div className="mx-auto grid max-w-5xl gap-3 sm:grid-cols-2">
          {ITEMS.map((it, i) => (
            <Reveal key={it.title} delay={i * 0.04}>
              <div className="flex h-full gap-4 rounded-3xl bg-white p-6" style={{ border: '1px solid #EAECF0' }}>
                <span className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl" style={{ background: '#F4F3FF', color: '#5B50F0' }}><it.icon size={20} /></span>
                <span><span className="block text-[17px] font-extrabold">{it.title}</span><span className="mt-1.5 block text-[14.5px] leading-relaxed" style={{ color: '#667085' }}>{it.text}</span></span>
              </div>
            </Reveal>
          ))}
        </div>
        <p className="mx-auto mt-8 max-w-3xl text-center text-[14px]" style={{ color: '#667085' }}>
          Dúvidas sobre os seus dados? Escreva para <a href={`mailto:${PLATFORM.email}`} className="font-bold" style={{ color: '#5B50F0' }}>{PLATFORM.email}</a>. Leia também os <Link to="/termos" className="font-bold" style={{ color: '#5B50F0' }}>Termos de Uso</Link> e a <Link to="/privacidade" className="font-bold" style={{ color: '#5B50F0' }}>Política de Privacidade</Link>.
        </p>
        <div className="mt-8 flex justify-center"><CTA where="seguranca" /></div>
      </section>
      <SiteFooter />
    </div>
  );
}
