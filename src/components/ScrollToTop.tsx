import { useEffect, useLayoutEffect } from 'react';
import { useLocation, useNavigationType } from 'react-router-dom';

/**
 * Ao entrar em outra tela, começa do topo.
 * Ao voltar (botão voltar do celular/navegador), o navegador devolve a posição anterior.
 */
export default function ScrollToTop() {
  const { pathname } = useLocation();
  const navType = useNavigationType();

  useEffect(() => {
    if ('scrollRestoration' in window.history) window.history.scrollRestoration = 'auto';
  }, []);

  useLayoutEffect(() => {
    if (navType === 'POP') return;
    window.scrollTo({ top: 0, left: 0, behavior: 'instant' as ScrollBehavior });
    // Algumas telas carregam conteúdo depois; garante o topo no próximo quadro também
    const id = requestAnimationFrame(() => window.scrollTo({ top: 0, left: 0, behavior: 'instant' as ScrollBehavior }));
    return () => cancelAnimationFrame(id);
  }, [pathname, navType]);

  return null;
}
