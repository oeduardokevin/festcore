import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { todayLocalStr } from "@/lib/dateUtils";

function addDays(dateStr: string, n: number): string {
  const [y, m, d] = dateStr.split("-").map(Number);
  const dt = new Date(y, m - 1, d + n);
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, "0")}-${String(dt.getDate()).padStart(2, "0")}`;
}

export function useAlertsCount(): number {
  const [count, setCount] = useState(0);

  useEffect(() => {
    async function load() {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return;

      const today = todayLocalStr();
      const tomorrow = addDays(today, 1);
      const in7 = addDays(today, 7);
      const ago7 = addDays(today, -7);

      const [contractsRes, expensesRes, visitsRes, budgetsRes] = await Promise.all([
        supabase
          .from("contracts")
          .select("status, payment_status, event_date")
          .eq("user_id", user.id)
          .not("status", "in", "(cancelled,expired)"),
        supabase
          .from("expenses")
          .select("due_date, date, paid")
          .eq("user_id", user.id)
          .eq("paid", false),
        supabase
          .from("visits")
          .select("visit_date")
          .eq("user_id", user.id)
          .eq("visit_date", tomorrow),
        supabase
          .from("budgets")
          .select("updated_at")
          .eq("user_id", user.id)
          .eq("status", "sent")
          .lt("updated_at", ago7 + "T00:00:00"),
      ]);

      const contracts = contractsRes.data || [];
      const expenses = expensesRes.data || [];

      let total = 0;

      // 1. Awaiting signature
      total += contracts.filter(c => c.status === "awaiting_signature").length;

      // 2. Sinal pendente
      total += contracts.filter(c => c.payment_status === "pending").length;

      // 3. Despesas vencidas
      total += expenses.filter(e => {
        const ref = (e as any).due_date || (e as any).date;
        return ref && ref < today;
      }).length;

      // 4. Despesas nos próximos 7 dias
      total += expenses.filter(e => {
        const ref = (e as any).due_date || (e as any).date;
        return ref && ref >= today && ref <= in7;
      }).length;

      // 5. Eventos nos próximos 7 dias (confirmed)
      total += contracts.filter(c =>
        c.status === "confirmed" && c.event_date >= today && c.event_date <= in7
      ).length;

      // 6. Visitas amanhã
      total += (visitsRes.data || []).length;

      // 7. Orçamentos parados
      total += (budgetsRes.data || []).length;

      setCount(total);
    }
    load();
  }, []);

  return count;
}
