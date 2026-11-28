import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";

export default function Payments() {

  const [payments, setPayments] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  async function loadPayments() {

    setLoading(true);

    const { data, error } = await supabase
      .from("payment_proofs")
      .select(`
        *,
        tenants(name),
        plans(display_name)
      `)
      .order("created_at", {
        ascending: false,
      });

    if (!error && data) {
      setPayments(data);
    }

    setLoading(false);

  }

  async function approvePayment(payment: any) {
    const now = new Date().toISOString();

    await supabase
      .from("tenants")
      .update({
        plan_id: payment.plan_id,
        plan_status: "active",
        access_blocked: false,
        plan_expires_at: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString(),
      })
      .eq("id", payment.tenant_id);

    const { data: onboarding } = await (supabase as any)
      .from("tenant_onboarding")
      .select("id, completed_steps")
      .eq("tenant_id", payment.tenant_id)
      .maybeSingle();

    if (onboarding?.id) {
      await (supabase as any)
        .from("tenant_onboarding")
        .update({
          plan_upgraded_at: now,
          upgrade_onboarding_shown: false,
          updated_at: now,
        })
        .eq("id", onboarding.id);
    } else {
      await (supabase as any)
        .from("tenant_onboarding")
        .insert({
          tenant_id: payment.tenant_id,
          completed: false,
          completed_steps: [],
          plan_upgraded_at: now,
          upgrade_onboarding_shown: false,
        });
    }

    await supabase
      .from("payment_proofs")
      .update({
        status: "approved",
      })
      .eq("id", payment.id);

    alert("Pagamento aprovado");

    loadPayments();

  }

  async function rejectPayment(payment: any) {

    await supabase
      .from("payment_proofs")
      .update({
        status: "rejected",
      })
      .eq("id", payment.id);

    alert("Pagamento rejeitado");

    loadPayments();

  }

  useEffect(() => {

    loadPayments();

  }, []);

  return (

    <div className="p-8">

      <div className="mb-8">

        <h1 className="text-3xl font-bold">
          Pagamentos
        </h1>

        <p className="text-muted-foreground">
          Gerencie comprovantes enviados.
        </p>

      </div>

      {loading ? (

        <div>
          Carregando pagamentos...
        </div>

      ) : (

        <div className="space-y-4">

          {payments.length === 0 && (
            <div className="rounded-3xl border p-8 text-center text-muted-foreground">
              Nenhum comprovante enviado ainda.
            </div>
          )}

          {payments.map((payment) => (

            <div
              key={payment.id}
              className="border rounded-3xl p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
            >

              <div className="space-y-1">

                <h2 className="font-bold text-lg">

                  {payment.tenants?.name}

                </h2>

                <p className="text-sm text-muted-foreground">

                  Plano:
                  {" "}
                  {payment.plans?.display_name}

                </p>

                <p className="text-sm">

                  R$
                  {" "}
                  {Number(payment.amount || 0).toLocaleString("pt-BR", {
                    style: "currency",
                    currency: "BRL",
                  })}

                </p>

                <p
                  className="
                    text-xs
                    font-semibold
                    uppercase
                  "
                >

                  {payment.status}

                </p>

                <p className="text-xs text-muted-foreground">

                  {new Date(
                    payment.created_at
                  ).toLocaleString()}

                </p>

              </div>

              <div className="flex flex-wrap gap-3">

                <a
                  href={payment.proof_url}
                  target="_blank"
                  className="
                    border
                    rounded-2xl
                    px-4
                    py-2
                  "
                >
                  Ver comprovante
                </a>

                <button
                  onClick={() =>
                    approvePayment(payment)
                  }
                  disabled={payment.status === "approved"}
                  className="
                    bg-green-600
                    text-white
                    rounded-2xl
                    px-4
                    py-2
                    disabled:opacity-50
                  "
                >
                  Aprovar
                </button>

                <button
                  onClick={() =>
                    rejectPayment(payment)
                  }
                  disabled={payment.status === "rejected"}
                  className="
                    bg-red-600
                    text-white
                    rounded-2xl
                    px-4
                    py-2
                    disabled:opacity-50
                  "
                >
                  Rejeitar
                </button>

              </div>

            </div>

          ))}

        </div>

      )}

    </div>

  );

}
