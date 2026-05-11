import { useState } from "react";

import {
  X,
  Copy,
  Upload,
} from "lucide-react";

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

  const [file, setFile] =
    useState<File | null>(null);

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

  const pixCode =
    PIX_KEYS[
      plan?.name as keyof typeof PIX_KEYS
    ];

  const handleCopyPix = async () => {

    try {

      await navigator.clipboard.writeText(
        pixCode
      );

      alert("PIX copiado!");

    } catch {

      alert("Erro ao copiar PIX");

    }

  };

  const handleUpload = async () => {

  if (!file) {
    alert("Selecione um comprovante");
    return;
  }

  if (
  !tenant?.id ||
  tenant.id === "public-plan-selection"
) {
  alert("Faça login na empresa antes de assinar um plano.");
  return;
}

  try {

    setLoading(true);

    console.log("1 - iniciando upload");

    const filePath =
      `${tenant?.id || "public"}/${Date.now()}-${file.name}`;

    const upload =
      await supabase.storage
        .from("payment-proofs")
        .upload(filePath, file);

    console.log("2 - upload resposta", upload);

    if (upload.error) {
      console.error(upload.error);
      throw upload.error;
    }

    const { data: publicUrlData } =
      supabase.storage
        .from("payment-proofs")
        .getPublicUrl(filePath);

    console.log("3 - public url", publicUrlData);

    const insertResponse =
      await supabase
        .from("payment_proofs")
        .insert({

          tenant_id:
  tenant?.id &&
  tenant.id !== "public-plan-selection"
    ? tenant.id
    : null,

          plan_id: plan.id,

          amount: plan.price_monthly,

          proof_url: publicUrlData.publicUrl,

          status: "pending",

        })
        .select();

    console.log("4 - insert payment proof", insertResponse);

    if (insertResponse.error) {
      console.error(insertResponse.error);
      throw insertResponse.error;
    }

    const updateResponse =
      await supabase
        .from("tenants")
        .update({

          plan_id: plan.id,

        })
        .eq(
  "id",
  tenant?.id &&
  tenant.id !== "public-plan-selection"
    ? tenant.id
    : ""
)
        .select();

    console.log("5 - update tenant", updateResponse);

    if (updateResponse.error) {
      console.error(updateResponse.error);
      throw updateResponse.error;
    }

    alert("Plano liberado com sucesso!");

    window.location.href = "/dashboard";

  } catch (err: any) {

    console.error("ERRO FINAL:", err);

    alert(
      err?.message ||
      JSON.stringify(err) ||
      "Erro ao enviar comprovante"
    );

  } finally {

    setLoading(false);

  }

};

  return (

    <div className="
      fixed
      inset-0
      z-50
      bg-black/60
      backdrop-blur-sm
      flex
      items-center
      justify-center
      p-4
    ">

      <div className="
        bg-white
        rounded-3xl
        w-full
        max-w-md
        max-h-[92vh]
        overflow-y-auto
        shadow-2xl
      ">

        {/* HEADER */}

        <div className="
          sticky
          top-0
          z-10
          bg-white
          border-b
          px-5
          py-4
          flex
          items-center
          justify-between
        ">

          <div>

            <h2 className="
              text-2xl
              font-bold
              leading-tight
            ">
              Assinar {plan.display_name}
            </h2>

            <p className="
              text-sm
              text-muted-foreground
              mt-1
            ">
              Faça o pagamento via PIX
            </p>

          </div>

          <button
            onClick={onClose}
            className="
              w-10
              h-10
              rounded-xl
              border
              flex
              items-center
              justify-center
              hover:bg-muted
              transition
              shrink-0
            "
          >

            <X size={18} />

          </button>

        </div>

        {/* BODY */}

        <div className="p-5">

          {/* VALOR */}

          <div className="
            text-center
            mb-5
          ">

            <p className="
              text-muted-foreground
              text-sm
            ">
              Valor do plano
            </p>

            <h3 className="
              text-4xl
              font-bold
              mt-1
            ">

              R$
              {Number(
                plan.price_monthly
              ).toFixed(0)}

            </h3>

            <p className="
              text-muted-foreground
              text-sm
            ">
              /mês
            </p>

          </div>

          {/* QR */}

          <div className="
            flex
            justify-center
            mb-5
          ">

            <div className="
              p-3
              rounded-3xl
              border
              bg-white
            ">

              <img

                src={

                  plan.name === "essencial"
                    ? "/pix-essencial.png"

                    : plan.name === "impulso"
                      ? "/pix-impulso.png"

                      : "/pix-elite.png"

                }

                className="
                  w-52
                  h-52
                  object-contain
                "

              />

            </div>

          </div>

          {/* PIX */}

          <div className="
            bg-muted
            rounded-3xl
            p-4
            mb-5
          ">

            <div className="
              flex
              gap-3
              items-start
            ">

              <div className="
                text-[11px]
                leading-relaxed
                break-all
                flex-1
                text-muted-foreground
              ">

                {pixCode}

              </div>

              <button
                onClick={handleCopyPix}
                className="
                  shrink-0
                  bg-white
                  border
                  rounded-2xl
                  px-4
                  py-3
                  flex
                  items-center
                  gap-2
                  hover:bg-muted
                  transition
                "
              >

                <Copy size={15} />

                Copiar

              </button>

            </div>

          </div>

          {/* UPLOAD */}

          <label className="
            border-2
            border-dashed
            rounded-3xl
            p-5
            flex
            flex-col
            items-center
            justify-center
            cursor-pointer
            hover:bg-muted/40
            transition
            mb-4
          ">

            <Upload size={26} />

            <p className="
              font-semibold
              mt-3
            ">
              Enviar comprovante
            </p>

            <p className="
              text-sm
              text-muted-foreground
              mt-1
            ">

              PNG, JPG ou PDF

            </p>

            <input
              type="file"
              accept="image/*,.pdf"
              onChange={(e) =>
                setFile(
                  e.target.files?.[0] || null
                )
              }
              className="hidden"
            />

          </label>

          {/* FILE */}

          {file && (

            <div className="
              text-sm
              bg-muted
              rounded-2xl
              p-3
              mb-4
              truncate
            ">

              {file.name}

            </div>

          )}

          {/* WARNING */}

          <div className="
            text-[11px]
            text-muted-foreground
            text-center
            leading-relaxed
            mb-5
          ">

            Seu acesso será liberado automaticamente
            após envio do comprovante.

            <br />

            Pagamentos falsos resultam em bloqueio da conta.

          </div>

          {/* ACTIONS */}

          <div className="
            flex
            gap-3
          ">

            <button
              onClick={onClose}
              className="
                flex-1
                h-12
                rounded-2xl
                border
                font-semibold
              "
            >
              Cancelar
            </button>

            <button
              onClick={handleUpload}
              disabled={loading}
              className="
                flex-1
                h-12
                rounded-2xl
                bg-green-700
                hover:bg-green-800
                text-white
                font-semibold
                transition
              "
            >

              {loading
                ? "Enviando..."
                : "Já paguei"}

            </button>

          </div>

        </div>

      </div>

    </div>

  );

}