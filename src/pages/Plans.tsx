import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import PaymentModal from "@/components/PaymentModal";
import { supabase } from '@/integrations/supabase/client';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { toast } from "sonner";
import {
  CheckCircle2,
  Zap,
  ArrowRight,
  Star
} from 'lucide-react';

export default function Plans() {
  const [plans, setPlans] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [currentTenant, setCurrentTenant] = useState<any>(null);

  const [openPayment, setOpenPayment] =
  useState(false);

const [selectedPlan, setSelectedPlan] =
  useState<any>(null);
  const [downgradePlan, setDowngradePlan] = useState<any>(null);
  const [downgrading, setDowngrading] = useState(false);

  useEffect(() => {

  loadPlans();
  loadCurrentTenant();

}, []);

const loadCurrentTenant = async () => {
  try {
    const cachedSlug = localStorage.getItem("tenant_slug");
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return;

    if (cachedSlug) {
      const { data } = await (supabase as any)
        .from("tenants")
        .select("id, name, slug, plan_id, plan_status")
        .eq("slug", cachedSlug)
        .maybeSingle();
      if (data?.id) {
        setCurrentTenant(data);
        return;
      }
    }

    const { data: membership } = await (supabase as any)
      .from("tenant_members")
      .select("tenants(id, name, slug, plan_id, plan_status)")
      .eq("user_id", user.id)
      .eq("is_active", true)
      .limit(1)
      .maybeSingle();

    const tenant = Array.isArray(membership?.tenants)
      ? membership.tenants[0]
      : membership?.tenants;
    if (tenant?.id) setCurrentTenant(tenant);
  } catch (err) {
    console.error("Erro carregando empresa atual:", err);
  }
};

const loadPlans = async () => {

  try {

    setLoading(true);

    const { data, error } = await supabase
      .from("plans")
      .select("*")
      .eq("is_active", true)
      .order("price_monthly", {
        ascending: true,
      });

    if (error) {
      throw error;
    }

    setPlans(data || []);

  } catch (err) {

    console.error("Erro carregando planos:", err);

  } finally {

    setLoading(false);

  }

};

const handleDowngradeConfirm = async () => {
  if (!downgradePlan || !currentTenant?.id || Number(downgradePlan.price_monthly) === 0) return;

  setDowngrading(true);
  try {
    const { error } = await (supabase as any)
      .from("tenants")
      .update({
        plan_id: downgradePlan.id,
        plan_status: "active",
      })
      .eq("id", currentTenant.id);

    if (error) throw error;

    localStorage.setItem("tenant_slug", currentTenant.slug);
    toast.success(`Plano alterado para ${downgradePlan.display_name || downgradePlan.name}`);
    window.location.href = `/${currentTenant.slug}/dashboard`;
  } catch (err: any) {
    console.error("Erro ao fazer downgrade:", err);
    toast.error(err?.message || "Não foi possível fazer o downgrade.");
  } finally {
    setDowngrading(false);
    setDowngradePlan(null);
  }
};

  return (
    <div className="min-h-screen" style={{ background: '#F7F8FA' }}>
      {/* Header */}
      <div className="bg-white border-b" style={{ borderColor: '#EAECF0' }}>
        <div className="max-w-5xl mx-auto px-6 py-4 flex items-center justify-between">
          <div className="flex items-center gap-3">
  <div
    className="
      w-10
      h-10
      rounded-2xl
      flex
      items-center
      justify-center
      text-white
      font-bold
    "
    style={{
      background: '#5B50F0',
    }}
  >
    ★
  </div>

  <span
    className="text-xl font-extrabold"
    style={{
      color: '#0F1117',
    }}
  >
    FestCore
  </span>
</div>
          <Link
            to={currentTenant?.slug ? `/${currentTenant.slug}/dashboard` : "/auth"}
            className="text-sm font-semibold transition-colors"
            style={{ color: '#5B50F0' }}
          >
            {currentTenant?.slug ? "Voltar para dashboard →" : "Já tenho conta →"}
          </Link>
        </div>
      </div>

      {/* Hero */}
      <div className="text-center py-14 px-6">
        <div
          className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full text-xs font-bold mb-5"
          style={{ background: '#EEF0FD', color: '#5B50F0' }}
        >
          <Zap size={13} /> Planos e Preços
        </div>
        <h1
          className="text-4xl font-extrabold mb-3 max-w-lg mx-auto"
          style={{ color: '#0F1117', letterSpacing: '-0.8px', lineHeight: 1.15 }}
        >
          Escolha o plano ideal para seu espaço
        </h1>
        <p className="text-base max-w-md mx-auto" style={{ color: '#667085' }}>
          Comece grátis e escale conforme seu negócio cresce.
          Cancele quando quiser.
        </p>
      </div>
      
{/* Cards de planos */}
{loading ? (

  <div className="flex justify-center pb-20">
    <div
      className="w-8 h-8 border-2 border-t-transparent rounded-full animate-spin"
      style={{
        borderColor: '#5B50F0',
        borderTopColor: 'transparent',
      }}
    />
  </div>

) : (

  <div className="max-w-6xl mx-auto px-6 pb-20">

    <div className="grid grid-cols-1 md:grid-cols-2 lg:flex lg:flex-wrap lg:justify-center gap-6">

      {plans.filter((plan) => {
        const isFreePlan = Number(plan.price_monthly) === 0;
        if (!currentTenant?.id) return true;
        return !isFreePlan || currentTenant?.plan_id === plan.id;
      }).map((plan) => {

        const currentPlanId = currentTenant?.plan_id || null;

const isCurrentPlan =
  currentPlanId === plan.id;

  const currentPlanPrice =
  Number(
    plans.find(
      (p) => p.id === currentPlanId
    )?.price_monthly || 0
  );

const isUpgrade =
  Number(plan.price_monthly) >
  currentPlanPrice;

const isDowngrade =
  Number(plan.price_monthly) <
  currentPlanPrice;

        const isPopular =
          (plan as any).is_recommended === true || plan.name === 'impulso';

        const isFree =
          Number(plan.price_monthly) === 0;
        const planLabel = isFree ? 'Teste de 7 dias' : plan.display_name;

        const isEnterprise =
          plan.name === 'elite';

        const features =
          (plan.features as string[]) ?? [];

        const integrations = features.filter(
          (f: string) =>
            String(f).toLowerCase().includes('google') ||
            String(f).toLowerCase().includes('mercado') ||
            String(f).toLowerCase().includes('whatsapp')
        );

        return (

          <div
            key={plan.id}
            className="
              relative
              overflow-hidden
              rounded-3xl
              border
              bg-white
              transition-all
              duration-300
              hover:-translate-y-2 hover:scale-[1.01]
              lg:w-[280px]
            "
            style={{
              borderColor: isPopular
                ? plan.color
                : '#EAECF0',

              borderWidth:
                isPopular ? 2 : 1,

              boxShadow: isPopular
                ? `0 10px 35px ${plan.color}25`
                : '0 4px 12px rgba(0,0,0,0.05)',
            }}
          >

            {/* Badge */}
            {(isPopular || isCurrentPlan) && (

              <div
                className="
                  absolute
                  top-4
                  right-4
                  rounded-full
                  px-3
                  py-1
                  text-xs
                  font-bold
                  text-white
                "
                style={{
                  background: `
                    linear-gradient(
                      135deg,
                      ${plan.color},
                      #9333EA
                    )
                  `,
                }}
              >
                {isCurrentPlan ? 'Plano atual' : '🔥 Mais popular'}
              </div>

            )}

            <div className="flex flex-col h-full p-6">

              {/* Header */}
              <div className="mb-6">

                <div
                  className="
                    w-12
                    h-12
                    rounded-2xl
                    flex
                    items-center
                    justify-center
                    mb-4
                  "
                  style={{
                    background: `${plan.color}18`,
                  }}
                >

                  {isEnterprise ? (

                    <Zap
                      size={22}
                      color={plan.color}
                    />

                  ) : (

                    <Star
                      size={22}
                      color={plan.color}
                    />

                  )}

                </div>

                <h3
                  className="
                    text-2xl
                    font-extrabold
                    tracking-tight
                  "
                  style={{
                    color: '#101828',
                  }}
                >
                  {planLabel}
                </h3>

                <p
                  className="mt-1 text-sm"
                  style={{
                    color: '#98A2B3',
                  }}
                >
                  {plan.description}
                </p>

              </div>

              {/* Price */}
              <div className="mb-6">

                {isFree ? (

                  <div
                    className="
                      text-4xl
                      font-extrabold
                      tracking-tight
                    "
                    style={{
                      color: '#101828',
                    }}
                  >
                    Teste grátis
                  </div>

                ) : (

                  <div className="flex items-end gap-1">

                    <span
                      className="
                        text-sm
                        font-semibold
                        mb-1
                      "
                      style={{
                        color: '#98A2B3',
                      }}
                    >
                      R$
                    </span>

                    <span
                      className="
                        text-4xl
                        font-extrabold
                        tracking-tight
                      "
                      style={{
                        color: '#101828',
                      }}
                    >
                      {Number(
                        plan.price_monthly
                      ).toFixed(0)}
                    </span>

                    <span
                      className="
                        text-sm
                        mb-1
                      "
                      style={{
                        color: '#98A2B3',
                      }}
                    >
                      /mês
                    </span>

                  </div>

                )}

                {/* Users */}
                <div
                  className="
                    mt-4
                    rounded-xl
                    border
                    border-[#EAECF0]
                    bg-[#F9FAFB]
                    px-3
                    py-2
                    text-sm
                    font-medium
                  "
                  style={{
                    color: '#475467',
                  }}
                >

                  👥 {
                    plan.max_users_count === 999
                      ? 'Usuários ilimitados'
                      : `Até ${plan.max_users_count} usuário${
                          plan.max_users_count > 1
                            ? 's'
                            : ''
                        }`
                  }

                </div>

              </div>

              {/* Features */}
              <div className="space-y-3 mb-6 flex-1">

                {features.slice(0, 6).map(
                  (feature: string) => (

                    <div
                      key={feature}
                      className="
                        flex
                        items-start
                        gap-3
                        rounded-xl
                        bg-[#F9FAFB]
                        px-3
                        py-2
                      "
                    >

                      <CheckCircle2
                        size={18}
                        className="mt-0.5 shrink-0"
                        style={{
                          color: plan.color,
                        }}
                      />

                      <span
                        className="
                          text-sm
                          font-medium
                          leading-relaxed
                        "
                        style={{
                          color: '#344054',
                        }}
                      >
                        {feature}
                      </span>

                    </div>

                                    )
                )}

                {features.length > 6 && (

                  <div
                    className="
                      text-sm
                      font-semibold
                      mt-1
                      px-1
                    "
                    style={{
                      color: plan.color,
                    }}
                  >
                    + {features.length - 6} recursos
                  </div>

                )}

              </div>

              {/* Integrations */}
              {integrations.length > 0 && (

                <div className="mb-6">

                  <p
                    className="
                      mb-3
                      text-xs
                      font-bold
                      uppercase
                      tracking-wide
                    "
                    style={{
                      color: '#98A2B3',
                    }}
                  >
                    Integrações
                  </p>

                  <div className="flex flex-wrap gap-2">

                    {integrations.map(
                      (item: string) => (

                        <div
                          key={item}
                          className="
                            rounded-full
                            px-3
                            py-1
                            text-xs
                            font-semibold
                          "
                          style={{
                            background: `${plan.color}18`,
                            color: plan.color,
                          }}
                        >
                          {item}
                        </div>

                      )
                    )}

                  </div>

                </div>

              )}

              {/* CTA */}
              <button
              disabled={isCurrentPlan || (isFree && Boolean(currentTenant?.id))}

  onClick={() => {

    if (isCurrentPlan) return;

    if (isFree) {

      if (currentTenant?.id) return;

      window.location.href = "/cadastro";

      return;

    }

    if (!currentTenant?.id) {

      window.location.href = "/cadastro";

      return;

    }

    if (isDowngrade) {
      setDowngradePlan(plan);
      return;
    }

    setSelectedPlan(plan);

    setOpenPayment(true);

  }}

  className="
    mt-auto
    flex
    items-center
    justify-center
    gap-2
    rounded-2xl
    py-3
    text-sm
    font-bold
    transition-all
    duration-200
    hover:scale-[1.02]
  "

  style={{
    background: isCurrentPlan

  ? '#E5E7EB'

  : isPopular
    ? plan.color
    : '#F4F3FF',

    color: isCurrentPlan

  ? '#667085'

  : isPopular
    ? '#fff'
    : '#5B50F0',

    boxShadow: isPopular
      ? `0 10px 25px ${plan.color}35`
      : 'none',
  }}
>

  {isCurrentPlan

  ? 'Plano atual'

  : isUpgrade

    ? 'Fazer upgrade'

    : isDowngrade

      ? 'Fazer downgrade'

      : isFree

        ? 'Iniciar teste grátis'

        : 'Escolher plano'
}

  <ArrowRight size={16} />

</button>

            </div>

          </div>

        );

      })}

    </div>

    {/* Footer */}
    <p
      className="
        text-center
        text-sm
        mt-10
      "
      style={{
        color: '#98A2B3',
      }}
    >
      Todos os planos incluem 7 dias de
      trial gratuito.
      Não é necessário cartão de crédito.
    </p>

  </div>

)}

<PaymentModal

  open={openPayment}

  onClose={() => setOpenPayment(false)}

  plan={selectedPlan}

  tenant={currentTenant}

/>

<AlertDialog open={Boolean(downgradePlan)} onOpenChange={(open) => !open && !downgrading && setDowngradePlan(null)}>
  <AlertDialogContent className="rounded-3xl">
    <AlertDialogHeader>
      <AlertDialogTitle>Confirmar downgrade?</AlertDialogTitle>
      <AlertDialogDescription>
        Você está alterando para o plano <strong>{downgradePlan?.display_name || downgradePlan?.name}</strong>.
        Alguns recursos do plano atual podem ficar bloqueados imediatamente após a confirmação.
      </AlertDialogDescription>
    </AlertDialogHeader>
    <AlertDialogFooter>
      <AlertDialogCancel disabled={downgrading}>Cancelar</AlertDialogCancel>
      <AlertDialogAction
        disabled={downgrading}
        onClick={(event) => {
          event.preventDefault();
          handleDowngradeConfirm();
        }}
        className="bg-[#5B50F0] hover:bg-[#4F46E5]"
      >
        {downgrading ? "Alterando..." : "Sim, fazer downgrade"}
      </AlertDialogAction>
    </AlertDialogFooter>
  </AlertDialogContent>
</AlertDialog>

</div>
);
}
