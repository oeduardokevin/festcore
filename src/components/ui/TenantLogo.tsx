// Logo do espaço ao lado do nome (menu, topo do celular, cabeçalho).
// Com logo: mostra a imagem sem caixa colorida atrás (fundo transparente). Sem logo: inicial com a cor da marca.
export function TenantLogo({ logo, name, color = '#5B50F0', size = 40, rounded = 14 }: {
  logo?: string | null; name?: string | null; color?: string; size?: number; rounded?: number;
}) {
  if (logo) {
    return (
      <div className="grid shrink-0 place-items-center overflow-hidden" style={{ width: size, height: size, borderRadius: rounded }}>
        <img src={logo} alt="" className="h-full w-full object-contain" />
      </div>
    );
  }
  return (
    <div className="grid shrink-0 place-items-center font-extrabold text-white"
          style={{ width: size, height: size, borderRadius: rounded, fontSize: Math.round(size * 0.4), background: `linear-gradient(135deg, ${color}, ${color}CC)`, boxShadow: `0 4px 14px -6px ${color}88` }}>
      {((name || 'F').trim()[0] || 'F').toUpperCase()}
    </div>
  );
}
