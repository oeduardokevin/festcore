// Sync log — runs immediately at module parse time (imports are hoisted but this runs after them)
console.log('[MAIN] módulo carregado — v' + Date.now());

import React from "react";
import { createRoot } from "react-dom/client";
import { setupPWA, hideSplash } from "@/lib/pwa";
import { captureAttribution } from "@/lib/attribution";
import "./index.css";
import { ErrorBoundary } from "./components/ErrorBoundary";

console.log('[MAIN] imports concluídos');

const rootElement = document.getElementById("root");
console.log('[MAIN] rootElement:', rootElement);

if (!rootElement) {
  document.body.innerHTML = '<div style="padding:20px;color:red;font-family:monospace"><h1>Erro: #root não encontrado</h1></div>';
  throw new Error("Elemento #root não encontrado");
}

// Página de apresentação (festcore.com.br/): começa a baixar junto com o app, sem esperar (abre mais rápido)
if (location.pathname === '/' && location.hostname !== 'app.festcore.com.br') {
  import('./pages/landing/Landing').catch(() => undefined);
}

// Depois de uma atualização do site, quem estava com a página aberta pode pedir um arquivo antigo que já não existe.
// Em vez de mostrar erro, recarrega uma vez para pegar a versão nova (o guarda evita repetir sem parar).
function reloadForNewVersion() {
  try {
    const k = 'fc-reload-new-version';
    const last = Number(sessionStorage.getItem(k) || 0);
    if (Date.now() - last < 60_000) return false;
    sessionStorage.setItem(k, String(Date.now()));
  } catch { /* sem sessionStorage: recarrega mesmo assim */ }
  window.location.reload();
  return true;
}
(window as any).__fcReloadForNewVersion = reloadForNewVersion;
window.addEventListener('vite:preloadError', (e) => { if (reloadForNewVersion()) e.preventDefault(); });

const root = createRoot(rootElement);
console.log('[MAIN] createRoot OK');

const config = {
  url: import.meta.env.VITE_SUPABASE_URL,
  key: import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY,
};

const missingConfig = Object.entries(config)
  .filter(([, value]) => !value)
  .map(([name]) => name);

console.log('[MAIN] config — missing:', missingConfig);

function BootstrapError({ title, description }: { title: string; description: string }) {
  return (
    <div className="flex min-h-screen items-center justify-center bg-background p-6 text-foreground">
      <div className="w-full max-w-md rounded-2xl border border-border bg-card p-6 shadow-sm">
        <h1 className="text-xl font-semibold">{title}</h1>
        <p className="mt-2 text-sm text-muted-foreground">{description}</p>
        <button
          onClick={() => window.location.reload()}
          className="mt-4 inline-flex h-11 w-full items-center justify-center rounded-xl bg-primary px-4 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90"
        >
          Recarregar
        </button>
      </div>
    </div>
  );
}

async function bootstrap() {
  console.log('[MAIN] bootstrap iniciado');

  if (missingConfig.length > 0) {
    console.error("[MAIN] Variáveis ausentes:", missingConfig);
    hideSplash();
    root.render(
      <React.StrictMode>
        <BootstrapError
          title="Configuração incompleta"
          description="Não foi possível iniciar o sistema porque faltam variáveis de ambiente obrigatórias."
        />
      </React.StrictMode>
    );
    return;
  }

  try {
    console.log('[MAIN] importando App...');
    const { default: App } = await import("./App.tsx");
    console.log('[MAIN] App importado, chamando render...');

    root.render(
      <React.StrictMode>
        <ErrorBoundary>
          <App />
        </ErrorBoundary>
      </React.StrictMode>
    );
    console.log('[MAIN] render chamado com sucesso');
    // Some com a abertura quando a primeira tela de verdade aparecer (sem o carregador)
    const started = Date.now();
    const check = () => {
      const ready = rootElement.childElementCount > 0 && !rootElement.querySelector('[data-fc-loader]');
      if (ready || Date.now() - started > 8000) { hideSplash(); return true; }
      return false;
    };
    if (!check()) {
      const mo = new MutationObserver(() => { if (check()) mo.disconnect(); });
      mo.observe(rootElement, { childList: true, subtree: true });
      window.setTimeout(() => { mo.disconnect(); hideSplash(); }, 8000);
    }
  } catch (error) {
    console.error("[MAIN] Falha ao carregar:", error);
    hideSplash();
    try {
      root.render(
        <React.StrictMode>
          <BootstrapError
            title="Ocorreu um erro ao carregar a aplicação"
            description={error instanceof Error ? error.message : String(error)}
          />
        </React.StrictMode>
      );
    } catch (renderError) {
      console.error('[MAIN] Falha até no render do erro:', renderError);
      rootElement.innerHTML = `
        <div style="padding:24px;color:#c00;font-family:monospace;background:#fff;min-height:100vh">
          <h2 style="margin:0 0 12px">Erro fatal ao carregar</h2>
          <pre style="white-space:pre-wrap;font-size:13px">${error instanceof Error ? error.stack || error.message : String(error)}</pre>
          <button onclick="location.reload()" style="margin-top:16px;padding:8px 16px;cursor:pointer">Recarregar</button>
        </div>
      `;
    }
  }
}

void bootstrap();

// App instalável: service worker, convite de instalação e aviso de nova versão
setupPWA();
// Guarda a origem do visitante (UTM do anúncio) até ele criar a conta
captureAttribution();
