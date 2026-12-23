// Atendimento com IA na apresentação do FestCore (landing e páginas de conteúdo).
// Mesma estrutura do chat dos sites dos espaços (SiteChat), falando com a função festcore-chat:
// tira dúvidas sobre o FestCore e sobre como usar o sistema; quando não sabe, mostra o WhatsApp do FestCore.
import { useState, type CSSProperties } from "react";
import { useNavigate } from "react-router-dom";
import { CreditCard, LogIn, Rocket, Sparkles } from "lucide-react";
import { SiteChat, Action } from "@/components/site/SiteChat";
import { PLATFORM } from "@/lib/legal";
import { trackLead } from "@/lib/tracking";

const VARS = { "--sp": "#5B50F0", "--sp-on": "#ffffff", "--sfont": "inherit" } as CSSProperties;
const SUGGESTIONS = ["Como funciona o teste grátis?", "Quanto custa?", "O que o FestCore faz?", "Como funciona a reserva pelo site?"];

export function FestCoreChat({ where = "landing", compact = false }: { where?: string; compact?: boolean }) {
  const [open, setOpen] = useState(false);
  const navigate = useNavigate();
  return (
    <div style={VARS}>
      <button type="button" onClick={() => setOpen(true)} aria-haspopup="dialog" aria-label="Tire suas dúvidas com o atendimento automático"
              className="flex h-10 shrink-0 items-center gap-1.5 rounded-xl px-2.5 text-[14px] font-bold transition-colors hover:bg-[#F4F3FF] sm:px-3"
              style={{ color: "#5B50F0", border: "1px solid rgba(91,80,240,0.25)", background: "rgba(255,255,255,0.85)" }}>
        <Sparkles size={16} /> <span className="hidden sm:inline">Tire suas dúvidas</span>{!compact && <span className="sm:hidden">Dúvidas</span>}
      </button>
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
    </div>
  );
}
