import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";

export default function Payments() {

  const [payments, setPayments] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  const FREE_PLAN_ID =
    "5e2d0f41-a4aa-47e8-9f4c-78b712babdcb";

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

    await supabase
      .from("tenants")
      .update({
        plan_id: payment.plan_id,
        plan_status: "active",
        access_blocked: false,
      })
      .eq("id", payment.tenant_id);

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
      .from("tenants")
      .update({
        plan_id: FREE_PLAN_ID,
        plan_status: "trial",
      })
      .eq("id", payment.tenant_id);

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

          {payments.map((payment) => (

            <div
              key={payment.id}
              className="
                border
                rounded-3xl
                p-5
                flex
                items-center
                justify-between
                gap-4
              "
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
                  {payment.amount}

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

              <div className="flex gap-3">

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
                  className="
                    bg-green-600
                    text-white
                    rounded-2xl
                    px-4
                    py-2
                  "
                >
                  Aprovar
                </button>

                <button
                  onClick={() =>
                    rejectPayment(payment)
                  }
                  className="
                    bg-red-600
                    text-white
                    rounded-2xl
                    px-4
                    py-2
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
