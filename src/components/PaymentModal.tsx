import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";

import {
  X,
  Copy,
  Upload,
  CheckCircle2,
  AlertTriangle,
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
  const navigate = useNavigate();

  const [file, setFile] =
    useState<File | null>(null);

  const [loading, setLoading] =
    useState(false);

  const [error, setError] =
    useState("");

  const [copyMessage, setCopyMessage] =
    useState("");

  const [submitted, setSubmitted] =
    useState(false);

  useEffect(() => {
    if (!submitted || !tenant?.slug) return;

    const timer = window.setTimeout(() => {
      onClose();
      navigate(`/${tenant.slug}/dashboard`, { replace: true });
    }, 2600);

    return () => window.clearTimeout(timer);
  }, [submitted, tenant?.slug, navigate, onClose]);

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

      setCopyMessage("PIX copiado!");
      setError("");

    } catch {

      setCopyMessage("");
      setError("Erro ao copiar PIX.");

    }

  };

  const handleUpload = async () => {

  if (!file) {
    setError("Selecione um comprovante antes de continuar.");
    return;
  }

  if (!tenant?.id || !tenant?.slug) {
    setError("Faça login ou cadastre sua empresa antes de enviar o comprovante.");
    return;
  }

  try {

    setLoading(true);
    setError("");
    setCopyMessage("");

    const filePath =
      `${tenant.id}/${Date.now()}-${file.name.replace(/[^\w.\-]/g, "_")}`;

    const upload =
      await supabase.storage
        .from("payment-proofs")
        .upload(filePath, file);

    if (upload.error) {
      console.error(upload.error);
      throw upload.error;
    }

    const { data: publicUrlData } =
      supabase.storage
        .from("payment-proofs")
        .getPublicUrl(filePath);

    const insertResponse =
      await supabase
        .from("payment_proofs")
        .insert({

          tenant_id: tenant.id,

          plan_id: plan.id,

          amount: plan.price_monthly,

          proof_url: publicUrlData.publicUrl,

          status: "pending",

        })
        .select();

    if (insertResponse.error) {
      console.error(insertResponse.error);
      throw insertResponse.error;
    }

    await supabase
      .from("tenants")
      .update({ plan_status: "pending_payment" })
      .eq("id", tenant.id);

    setSubmitted(true);

  } catch (err: any) {

    console.error("ERRO FINAL:", err);

    setError(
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

        {submitted ? (
          <div className="p-7 text-center">
            <div
              className="w-16 h-16 rounded-3xl flex items-center justify-center mx-auto mb-5"
              style={{ background: "#ECFDF3" }}
            >
              <CheckCircle2 size={34} color="#16A34A" />
            </div>

            <h2 className="text-xl font-extrabold" style={{ color: "#0F1117" }}>
              Comprovante enviado
            </h2>

            <p className="text-sm mt-2 leading-relaxed" style={{ color: "#667085" }}>
              Recebemos o comprovante do plano <strong>{plan.display_name}</strong>.
              Agora é só aguardar a aprovação do administrador para liberar o acesso.
            </p>

            <div
              className="mt-5 rounded-2xl px-4 py-3 text-sm text-left"
              style={{ background: "#F7F8FA", color: "#344054", border: "1px solid #EAECF0" }}
            >
              Status: <strong>pagamento em análise</strong>
            </div>

            <button
              onClick={() => {
                onClose();
                navigate(`/${tenant.slug}/dashboard`, { replace: true });
              }}
              className="mt-6 w-full h-12 rounded-2xl text-white font-bold transition hover:opacity-90"
              style={{ background: "linear-gradient(135deg, #5B50F0, #7A5AF8)" }}
            >
              Voltar para dashboard
            </button>
          </div>
        ) : (
        <>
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

          {copyMessage && (
            <div className="mb-4 flex items-center gap-2 rounded-2xl px-4 py-3 text-sm font-semibold"
                 style={{ background: "#ECFDF3", color: "#16A34A", border: "1px solid #ABEFC6" }}>
              <CheckCircle2 size={16} />
              {copyMessage}
            </div>
          )}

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

          {error && (
            <div className="mb-4 flex items-center gap-2 rounded-2xl px-4 py-3 text-sm font-semibold"
                 style={{ background: "#FFF1F3", color: "#E11D48", border: "1px solid #FECDD3" }}>
              <AlertTriangle size={16} />
              {error}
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

            Seu comprovante será enviado para análise.
            O plano será liberado após aprovação.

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
        </>
        )}

      </div>

    </div>

  );

}
