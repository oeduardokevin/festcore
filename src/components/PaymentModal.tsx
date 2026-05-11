import { useState } from "react";
import { supabase } from "@/integrations/supabase/client";

interface Props {
  open: boolean;
  onClose: () => void;
  plan: any;
  tenant: any;
}

export default function PaymentModal({
  open,
  onClose,
  plan,
  tenant,
}: Props) {

  const [file, setFile] = useState<File | null>(null);

  const [loading, setLoading] =
    useState(false);

  const PIX_KEYS = {

    essencial:
      "00020101021126460014br.gov.bcb.pix0111020560666020209Essencial520400005303986540569.005802BR5920EDUARDO K DE S GOMES6013RIBEIRAO DAS 62070503***6304AD02",

    impulso:
      "00020101021126440014br.gov.bcb.pix0111020560666020207Impulso5204000053039865406129.005802BR5920EDUARDO K DE S GOMES6013RIBEIRAO DAS 62070503***6304D343",

    elite:
      "00020101021126420014br.gov.bcb.pix0111020560666020205Elite5204000053039865406249.005802BR5920EDUARDO K DE S GOMES6013RIBEIRAO DAS 62070503***6304682B",

  };

  if (!open || !plan) return null;

  const handleUpload = async () => {

    if (!file) return;

    try {

      setLoading(true);

      const filePath =
        `${tenant?.id || "public"}/${Date.now()}-${file.name}`;

      const upload =
        await supabase.storage
          .from("payment-proofs")
          .upload(filePath, file);

      if (upload.error) {
        throw upload.error;
      }

      const { data } =
        supabase.storage
          .from("payment-proofs")
          .getPublicUrl(filePath);

      await supabase
        .from("payment_proofs")
        .insert({

          tenant_id:
            tenant?.id || null,

          plan_id: plan.id,

          amount: plan.price_monthly,

          proof_url: data.publicUrl,

          status: "pending",

        });

      if (tenant?.id) {

        await supabase
          .from("tenants")
          .update({

            plan_id: plan.id,

          })
          .eq("id", tenant.id);

      }

      alert("Plano liberado com sucesso!");

      window.location.reload();

    } catch (err: any) {

      console.error(err);

      alert(
        err?.message ||
        "Erro ao enviar comprovante"
      );

    } finally {

      setLoading(false);

    }

  };

  return (

    <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">

      <div className="bg-white rounded-3xl p-6 w-full max-w-md">

        <h2 className="text-2xl font-bold mb-2">
          Assinar {plan.display_name}
        </h2>

        <p className="text-muted-foreground mb-6">
          Faça o pagamento via PIX e envie o comprovante.
        </p>

        {/* QR CODE */}

        <img

          src={

            plan.name === "essencial"
              ? "/pix-essencial.png"

              : plan.name === "impulso"
                ? "/pix-impulso.png"

                : "/pix-elite.png"

          }

          className="
            w-56
            h-56
            object-contain
            mx-auto
            mb-4
          "

        />

        {/* PIX */}

        <div className="bg-muted rounded-2xl p-3 text-sm break-all mb-4">

          {PIX_KEYS[
            plan.name as keyof typeof PIX_KEYS
          ]}

        </div>

        <input
          type="file"
          accept="image/*,.pdf"
          onChange={(e) =>
            setFile(
              e.target.files?.[0] || null
            )
          }
          className="mb-4"
        />

        <p className="text-xs text-muted-foreground mb-5">

          Seu acesso será liberado automaticamente após envio do comprovante.

          Pagamentos falsos resultam em bloqueio da conta.

        </p>

        <div className="flex gap-3">

          <button
            onClick={onClose}
            className="
              flex-1
              border
              rounded-2xl
              py-3
            "
          >
            Cancelar
          </button>

          <button
            onClick={handleUpload}
            disabled={loading}
            className="
              flex-1
              bg-primary
              text-white
              rounded-2xl
              py-3
            "
          >

            {loading
              ? "Enviando..."
              : "Enviar comprovante"}

          </button>

        </div>

      </div>

    </div>

  );

}