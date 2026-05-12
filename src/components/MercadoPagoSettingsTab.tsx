import { useEffect, useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Loader2, Save, CheckCircle2, XCircle, CreditCard, ExternalLink, ShieldCheck, Copy, ChevronDown } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useToast } from "@/hooks/use-toast";

interface MpSettings {
  access_token: string;
  public_key: string;
  client_id: string;
  client_secret: string;
  webhook_secret: string;
  success_url: string;
  failure_url: string;
  pending_url: string;
  webhook_url: string;
  is_active: boolean;
}

const defaultMpSettings: MpSettings = {
  access_token: "",
  public_key: "",
  client_id: "",
  client_secret: "",
  webhook_secret: "",
  success_url: "",
  failure_url: "",
  pending_url: "",
  webhook_url: "",
  is_active: false,
};

function getAppUrl() {
  if (typeof window !== "undefined") return window.location.origin;
  return "https://festcore.vercel.app";
}

export default function MercadoPagoSettingsTab() {
  const [settings, setSettings] = useState<MpSettings>(defaultMpSettings);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);
  const [advancedOpen, setAdvancedOpen] = useState(false);
  const [testResult, setTestResult] = useState<"success" | "error" | null>(null);
  const [accountLabel, setAccountLabel] = useState("");
  const { toast } = useToast();

  const generatedUrls = useMemo(() => {
    const appUrl = getAppUrl();
    return {
      success_url: `${appUrl}/pagamento/sucesso`,
      failure_url: `${appUrl}/pagamento/falha`,
      pending_url: `${appUrl}/pagamento/pendente`,
      webhook_url: `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/mp-webhook`,
    };
  }, []);

  useEffect(() => {
    loadSettings();
  }, []);

  const loadSettings = async () => {
    setLoading(true);
    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return;

      const { data } = await supabase
        .from("mercado_pago_settings" as any)
        .select("*")
        .eq("user_id", user.id)
        .maybeSingle();

      if (data) {
        setSettings({
          access_token: (data as any).access_token || "",
          public_key: (data as any).public_key || "",
          client_id: (data as any).client_id || "",
          client_secret: (data as any).client_secret || "",
          webhook_secret: (data as any).webhook_secret || "",
          success_url: (data as any).success_url || generatedUrls.success_url,
          failure_url: (data as any).failure_url || generatedUrls.failure_url,
          pending_url: (data as any).pending_url || generatedUrls.pending_url,
          webhook_url: (data as any).webhook_url || generatedUrls.webhook_url,
          is_active: (data as any).is_active || false,
        });
      } else {
        setSettings(prev => ({ ...prev, ...generatedUrls }));
      }
    } catch (e) {
      console.error("Error loading MP settings:", e);
    } finally {
      setLoading(false);
    }
  };

  const update = (field: keyof MpSettings, value: string | boolean) => {
    setSettings(prev => ({ ...prev, [field]: value }));
    if (field === "access_token") {
      setTestResult(null);
      setAccountLabel("");
    }
  };

  const buildPayload = () => ({
    ...settings,
    access_token: settings.access_token.trim(),
    public_key: settings.public_key.trim(),
    client_id: settings.client_id.trim(),
    client_secret: settings.client_secret.trim(),
    webhook_secret: settings.webhook_secret.trim(),
    success_url: settings.success_url.trim() || generatedUrls.success_url,
    failure_url: settings.failure_url.trim() || generatedUrls.failure_url,
    pending_url: settings.pending_url.trim() || generatedUrls.pending_url,
    webhook_url: settings.webhook_url.trim() || generatedUrls.webhook_url,
    updated_at: new Date().toISOString(),
  });

  const handleTest = async () => {
    setTesting(true);
    setTestResult(null);
    setAccountLabel("");
    try {
      const token = settings.access_token.trim();
      if (!token) throw new Error("Cole o Access Token de produção antes de testar.");
      if (!token.startsWith("APP_USR-")) {
        throw new Error("Use o Access Token de produção, que normalmente começa com APP_USR-.");
      }

      const { data, error } = await supabase.functions.invoke("mp-test-connection", {
        body: { access_token: token },
      });

      if (error) throw error;
      if (!data?.success) throw new Error(data?.error || "Não foi possível validar o token.");

      setTestResult("success");
      setAccountLabel(data.account_name || data.email || "");
      toast({
        title: "Mercado Pago conectado",
        description: data.account_name ? `Conta validada: ${data.account_name}` : "Token validado com sucesso.",
      });
      return true;
    } catch (e: any) {
      setTestResult("error");
      toast({
        title: "Não foi possível conectar",
        description: e.message || "Confira o Access Token e tente novamente.",
        variant: "destructive",
      });
      return false;
    } finally {
      setTesting(false);
    }
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) throw new Error("Não autenticado");
      if (!settings.access_token.trim()) throw new Error("Informe o Access Token de produção.");

      if (settings.is_active && testResult !== "success") {
        const ok = await handleTest();
        if (!ok) {
          setSaving(false);
          return;
        }
      }

      const { data: existing } = await supabase
        .from("mercado_pago_settings" as any)
        .select("id")
        .eq("user_id", user.id)
        .maybeSingle();

      const payload = buildPayload() as any;

      if (existing) {
        const { error } = await supabase
          .from("mercado_pago_settings" as any)
          .update(payload)
          .eq("id", (existing as any).id);
        if (error) throw error;
      } else {
        const { error } = await supabase
          .from("mercado_pago_settings" as any)
          .insert({ user_id: user.id, ...payload });
        if (error) throw error;
      }

      toast({ title: "Mercado Pago salvo", description: "A empresa já pode receber pagamentos por cartão nos contratos." });
      setSettings(prev => ({ ...prev, ...payload }));
    } catch (e: any) {
      toast({ title: "Erro ao salvar", description: e.message, variant: "destructive" });
    } finally {
      setSaving(false);
    }
  };

  const copyWebhook = async () => {
    await navigator.clipboard.writeText(settings.webhook_url || generatedUrls.webhook_url);
    toast({ title: "URL do webhook copiada" });
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center py-12">
        <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <Card className="card-premium">
        <CardHeader className="pb-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-500/10">
              <CreditCard size={20} className="text-blue-600" />
            </div>
            <div className="flex-1">
              <CardTitle className="text-base font-display">Mercado Pago</CardTitle>
              <CardDescription className="text-xs mt-0.5">
                Receba o sinal dos contratos por cartão de crédito.
              </CardDescription>
            </div>
            <Badge variant={settings.is_active ? "default" : "secondary"} className={settings.is_active ? "bg-emerald-500/15 text-emerald-600 border-emerald-500/30" : ""}>
              {settings.is_active ? "Ativo" : "Inativo"}
            </Badge>
          </div>
        </CardHeader>

        <CardContent className="space-y-5">
          <div className="rounded-2xl border bg-blue-50/60 border-blue-100 p-4">
            <div className="flex gap-3">
              <ShieldCheck className="h-5 w-5 text-blue-600 mt-0.5" />
              <div className="space-y-1">
                <p className="text-sm font-semibold text-foreground">Configuração simples</p>
                <p className="text-xs text-muted-foreground leading-relaxed">
                  Para o checkout funcionar, basta colar o Access Token de produção da conta Mercado Pago da empresa.
                  O CRM gera as URLs de retorno e webhook automaticamente.
                </p>
                <a
                  href="https://www.mercadopago.com.br/developers/panel/app"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-xs font-semibold text-blue-700 hover:underline"
                >
                  Abrir credenciais do Mercado Pago <ExternalLink size={12} />
                </a>
              </div>
            </div>
          </div>

          <div className="flex items-center justify-between p-3 rounded-xl bg-secondary border">
            <div>
              <p className="text-sm font-medium">Ativar integração</p>
              <p className="text-xs text-muted-foreground">Mostrar cartão de crédito no link de assinatura.</p>
            </div>
            <Switch checked={settings.is_active} onCheckedChange={(v) => update("is_active", v)} />
          </div>

          <div className="space-y-2">
            <Label className="text-xs">Access Token de produção *</Label>
            <Input
              type="password"
              value={settings.access_token}
              onChange={(e) => update("access_token", e.target.value)}
              placeholder="APP_USR-..."
              className="font-mono text-xs"
            />
            <p className="text-[11px] text-muted-foreground">
              Mercado Pago → Desenvolvedores → Suas integrações → Credenciais de produção → Access Token.
            </p>
            {testResult === "success" && (
              <p className="flex items-center gap-1.5 text-xs text-emerald-600">
                <CheckCircle2 size={14} /> Token validado{accountLabel ? `: ${accountLabel}` : ""}.
              </p>
            )}
            {testResult === "error" && (
              <p className="flex items-center gap-1.5 text-xs text-red-600">
                <XCircle size={14} /> Token não validado.
              </p>
            )}
          </div>

          <button
            type="button"
            onClick={() => setAdvancedOpen(open => !open)}
            className="flex w-full items-center justify-between rounded-xl border px-3 py-2.5 text-left text-sm font-semibold text-muted-foreground hover:bg-secondary/70"
          >
            Configurações avançadas
            <ChevronDown size={16} className={`transition-transform ${advancedOpen ? "rotate-180" : ""}`} />
          </button>

          {advancedOpen && (
            <div className="space-y-4 rounded-2xl border bg-secondary/30 p-4">
              <div>
                <Label className="text-xs">Public Key</Label>
                <Input
                  value={settings.public_key}
                  onChange={(e) => update("public_key", e.target.value)}
                  placeholder="Opcional"
                  className="mt-1 font-mono text-xs"
                />
              </div>

              <div>
                <Label className="text-xs">Webhook Secret</Label>
                <Input
                  type="password"
                  value={settings.webhook_secret}
                  onChange={(e) => update("webhook_secret", e.target.value)}
                  placeholder="Opcional, para validar assinatura do webhook"
                  className="mt-1 font-mono text-xs"
                />
              </div>

              <div>
                <Label className="text-xs">URL do Webhook</Label>
                <div className="mt-1 flex gap-2">
                  <Input
                    value={settings.webhook_url || generatedUrls.webhook_url}
                    onChange={(e) => update("webhook_url", e.target.value)}
                    className="font-mono text-xs"
                  />
                  <Button type="button" variant="outline" size="icon" onClick={copyWebhook}>
                    <Copy size={15} />
                  </Button>
                </div>
                <p className="text-[11px] text-muted-foreground mt-1">
                  Configure esta URL no Mercado Pago para atualizações automáticas de pagamento.
                </p>
              </div>
            </div>
          )}

          <div className="flex flex-col sm:flex-row gap-3 pt-2">
            <Button onClick={handleTest} variant="outline" disabled={testing || !settings.access_token.trim()} className="gap-2">
              {testing ? <Loader2 size={15} className="animate-spin" /> : testResult === "success" ? <CheckCircle2 size={15} className="text-emerald-600" /> : testResult === "error" ? <XCircle size={15} className="text-red-500" /> : <ExternalLink size={15} />}
              Testar token
            </Button>
            <Button onClick={handleSave} disabled={saving || !settings.access_token.trim()} className="gap-2">
              {saving ? <Loader2 size={15} className="animate-spin" /> : <Save size={15} />}
              {saving ? "Salvando..." : "Salvar e ativar"}
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
