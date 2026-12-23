// Atendimento com IA na apresentação do FestCore (landing e páginas de conteúdo).
// Mesma estrutura do chat dos sites dos espaços (SiteChat), falando com a função festcore-chat:
// tira dúvidas sobre o FestCore e sobre como usar o sistema; quando não sabe, mostra o WhatsApp do FestCore.
// Botão redondo fixo no canto inferior direito. Tudo é desenhado direto no <body> (portal), para não ficar
// preso dentro do topo da página (o desfoque do topo "prende" o que é fixo e o chat subia junto com ele).
import { useEffect, useState, type CSSProperties } from "react";
import { createPortal } from "react-dom";
import { useNavigate } from "react-router-dom";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { CreditCard, LogIn, MessageCircleQuestion, Rocket } from "lucide-react";
import { SiteChat, Action } from "@/components/site/SiteChat";
import { PLATFORM } from "@/lib/legal";
import { trackLead } from "@/lib/tracking";

const VARS = { "--sp": "#5B50F0", "--sp-on": "#ffffff", "--sfont": "inherit" } as CSSProperties;
const SUGGESTIONS = ["Como funciona o teste grátis?", "Quanto custa?", "O que o FestCore faz?", "Como funciona a reserva pelo site?"];

export function FestCoreChat({ where = "landing" }: { where?: string }) {
  const [open, setOpen] = useState(false);
  const [mounted, setMounted] = useState(false);
  const navigate = useNavigate();
  const reduce = useReducedMotion();
  useEffect(() => setMounted(true), []);
  if (!mounted) return null;

  return createPortal(
    <div style={VARS}>
      <AnimatePresence>
        {!open && (
          <motion.button
            key="fab" type="button" onClick={() => setOpen(true)} aria-haspopup="dialog" aria-label="Tire suas dúvidas com o atendimento automático"
            initial={reduce ? { opacity: 0 } : { opacity: 0, scale: 0.6 }} animate={{ opacity: 1, scale: 1 }} exit={reduce ? { opacity: 0 } : { opacity: 0, scale: 0.6 }}
            transition={{ type: "spring", stiffness: 420, damping: 28 }}
            className="group fixed bottom-[calc(env(safe-area-inset-bottom)+88px)] right-4 z-[55] grid h-14 w-14 place-items-center rounded-full text-white shadow-[0_14px_34px_-10px_rgba(91,80,240,0.75)] md:bottom-6 md:right-6"
            style={{ background: "linear-gradient(135deg, #5B50F0, #7A5AF8)" }}>
            <MessageCircleQuestion size={26} />
            <span className="pointer-events-none absolute right-[calc(100%+10px)] hidden whitespace-nowrap rounded-xl bg-[#101828] px-3 py-1.5 text-[13px] font-semibold text-white opacity-0 transition-opacity group-hover:opacity-100 md:block">Tire suas dúvidas</span>
          </motion.button>
        )}
      </AnimatePresence>
      <SiteChat
        open={open} onClose={() => setOpen(false)}
        slug="festcore" name="FestCore" logo="/brand/festcore-mark-160.png" whatsapp={PLATFORM.whatsapp.replace(/\D/g, "")}
        endpoint="festcore-chat"
        greeting={<>Oi! Eu sou o atendimento automático do <b>FestCore</b>. Posso tirar dúvidas sobre os planos, o teste grátis, o site de reservas e como usar o sistema.</>}
        suggestions={SUGGESTIONS}
        note="Respostas automáticas com IA, a partir das informações do FestCore."
        waText="Olá! Estava tirando dúvidas no site do FestCore e queria falar com vocês."
        unsureText="Para essa dúvida, o melhor é falar direto com a nossa equipe."
        renderAction={(go, close) => {
          if (go === "cadastro") return <Action icon={Rocket} label="Testar grátis por 30 dias" onClick={() => { close(); trackLead(`chat-${where}`); navigate("/cadastro"); }} />;
          if (go === "planos") return <Action icon={CreditCard} label="Ver planos e preços" onClick={() => { close(); navigate("/planos"); }} />;
          if (go === "entrar") return <Action icon={LogIn} label="Entrar na minha conta" onClick={() => { close(); navigate("/auth"); }} />;
          return null;
        }}
      />
    </div>,
    document.body,
  );
}
