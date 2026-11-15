import { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { Clock, MessageCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useTenantPublic } from "@/hooks/useTenantPublic";
import { tenantWhatsapp } from "@/lib/publicSite";


export default function PaymentPending() {
  const [params] = useSearchParams();
  const [contractUrl, setContractUrl] = useState<string | null>(null);
  const [tenantSlug, setTenantSlug] = useState<string | undefined>(undefined);
  const { tenant } = useTenantPublic(tenantSlug);
  const WHATSAPP_NUMBER = tenantWhatsapp(tenant);

  const externalRef = params.get("external_reference") || params.get("collection_id");

  useEffect(() => {
    console.log("[PaymentPending] URL params:", Object.fromEntries(params.entries()));
  }, []);

  useEffect(() => {
    if (!externalRef) return;
    const fetchToken = async () => {
      try {
        const url = `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/contract-public-access?action=get-token&external_reference=${externalRef}`;
        const res = await fetch(url, {
          headers: { Authorization: `Bearer ${import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY}` },
        });
        const data = await res.json();
        if (data.tenantSlug) setTenantSlug(data.tenantSlug);
        if (data.slug) setContractUrl(`/contrato/${data.slug}`);
        else if (data.token) setContractUrl(`/contrato/acesso?token=${data.token}`);
      } catch (err) {
        console.error("[PaymentPending] Error fetching contract:", err);
      }
    };
    fetchToken();
  }, [externalRef]);

  return (
    <div className="min-h-screen bg-gradient-to-b from-amber-50 to-white dark:from-amber-950/20 dark:to-background flex items-center justify-center p-4">
      <div className="w-full max-w-md">
        <div className="bg-card rounded-3xl border border-border shadow-xl p-8 text-center space-y-6">
          <div className="bg-amber-500/15 rounded-full h-20 w-20 flex items-center justify-center mx-auto">
            <Clock className="h-10 w-10 text-amber-600" />
          </div>

          <div>
            <h1 className="text-2xl font-bold text-foreground">Pagamento pendente</h1>
            <p className="text-muted-foreground mt-2">
              Seu pagamento está sendo processado. Assim que for confirmado, seu contrato será atualizado automaticamente.
            </p>
          </div>

          <div className="space-y-3">
            {contractUrl && (
              <Button asChild className="w-full h-12 rounded-xl text-base font-semibold">
                <a href={contractUrl}>Acessar meu contrato</a>
              </Button>
            )}
            {!contractUrl && (
              <p className="text-sm text-muted-foreground">
                Pagamento concluído. Estamos verificando seu status.
              </p>
            )}
            {WHATSAPP_NUMBER && (
            <Button
              variant="outline"
              className="w-full h-11 rounded-xl gap-2"
              onClick={() => window.open(`https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent("Olá! Meu pagamento está pendente, podem verificar?")}`, "_blank")}
            >
              <MessageCircle size={16} />
              Falar no WhatsApp
            </Button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
