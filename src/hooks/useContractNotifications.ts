import { useEffect, useState, useCallback } from "react";
import { supabase } from "@/integrations/supabase/client";
import { addNotification } from "@/hooks/useNotifications";
import { useTenant } from "@/contexts/TenantContext";

function urlBase64ToUint8Array(base64String: string): Uint8Array {
  const padding = '='.repeat((4 - base64String.length % 4) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const rawData = window.atob(base64);
  const outputArray = new Uint8Array(rawData.length);
  for (let i = 0; i < rawData.length; ++i) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

const fmtDate = (d: string) => d ? d.split('-').reverse().join('/') : '';

export function useNotificationPermission() {
  const [permission, setPermission] = useState<NotificationPermission>(
    "Notification" in window ? Notification.permission : "denied"
  );
  const [isSubscribed, setIsSubscribed] = useState(false);

  useEffect(() => {
    if ("serviceWorker" in navigator && "PushManager" in window) {
      navigator.serviceWorker.ready.then(async (reg) => {
        const sub = await reg.pushManager.getSubscription();
        setIsSubscribed(!!sub);
      });
    }
  }, []);

  const subscribeToPush = useCallback(async () => {
    try {
      if (!("Notification" in window)) return false;

      const perm = await Notification.requestPermission();
      setPermission(perm);
      if (perm !== "granted") return false;

      if (!("serviceWorker" in navigator) || !("PushManager" in window)) return false;

      const reg = await navigator.serviceWorker.ready;

      const { data: vapidData } = await supabase.functions.invoke("manage-push", {
        body: { action: "get-vapid-key" },
      });

      if (!vapidData?.publicKey) return false;

      const subscription = await reg.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(vapidData.publicKey) as BufferSource,
      });

      await supabase.functions.invoke("manage-push", {
        body: { action: "subscribe", subscription: subscription.toJSON() },
      });

      setIsSubscribed(true);
      return true;
    } catch (err) {
      console.error("[Push] error:", err);
      return false;
    }
  }, []);

  return { permission, isSubscribed, subscribeToPush };
}
export function useContractNotifications() {
  const { tenant } = useTenant();

  useEffect(() => {
    let channel: ReturnType<typeof supabase.channel> | null = null;
    const tenantPath = (path: string) => tenant?.slug ? `/${tenant.slug}${path}` : path;

    const showNotif = (title: string, body: string, tag: string, url: string, icon: string) => {
      addNotification({ title, body, tag, url, icon });

      if ("Notification" in window && Notification.permission === "granted") {
        try {
          if ("serviceWorker" in navigator && navigator.serviceWorker.controller) {
            navigator.serviceWorker.ready.then((reg) => {
              reg.showNotification(title, {
                body,
                icon: "/icons/icon-192.png",
                badge: "/icons/icon-192.png",
                tag,
                data: { url },
                vibrate: [200, 100, 200],
              } as NotificationOptions);
            });
          } else {
            new Notification(title, { body, icon: "/icons/icon-192.png", tag });
          }
        } catch {}
      }
    };

    // 🔥 PROTEÇÃO: evita duplicar canal no React 18 (Strict Mode)
    if (supabase.getChannels().some((c) => c.topic === "realtime:crm-notifications-v2")) {
      return;
    }

    channel = supabase
      .channel("crm-notifications-v2")

      // Contract signed
      .on(
        "postgres_changes",
        { event: "UPDATE", schema: "public", table: "contract_signatures" },
        (payload) => {
          const row = payload.new as any;
          if (row.status !== "signed") return;

          showNotif(
            "Contrato Assinado!",
            `${row.client_name} assinou o contrato para ${fmtDate(row.event_date)}.`,
            `contract-signed-${row.contract_id}`,
            tenantPath("/contracts"),
            "✅"
          );
        }
      )

      // New visit
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "visits" },
        (payload) => {
          const row = payload.new as any;
          const time = row.visit_time ? row.visit_time.slice(0, 5) : "";

          showNotif(
            "Nova Visita Agendada!",
            `${row.client_name} agendou visita para ${fmtDate(row.visit_date)} às ${time}h.`,
            `visit-booked-${row.id}`,
            tenantPath(`/visits?visit=${row.id}`),
            "📅"
          );
        }
      )

      // Payment
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "payments" },
        (payload) => {
          const row = payload.new as any;
          const amount = Number(row.amount).toLocaleString("pt-BR", {
            style: "currency",
            currency: "BRL",
          });

          showNotif(
            "Pagamento Recebido!",
            `Pagamento de ${amount} registrado. ${row.description || ""}`,
            `payment-${row.id}`,
            tenantPath("/contracts"),
            "💰"
          );
        }
      )

      // Contract update
      .on(
        "postgres_changes",
        { event: "UPDATE", schema: "public", table: "contracts" },
        (payload) => {
          const oldRow = payload.old as any;
          const newRow = payload.new as any;

          if (oldRow.payment_status !== newRow.payment_status) {
            if (newRow.payment_status === "paid_full") {
              showNotif(
                "Pagamento Completo!",
                `Contrato totalmente pago.`,
                `contract-paid-${newRow.id}`,
                tenantPath("/contracts"),
                "🎉"
              );
            } else if (
              newRow.payment_status === "deposit_paid" &&
              oldRow.payment_status === "pending"
            ) {
              showNotif(
                "Sinal Pago!",
                `O sinal do contrato foi confirmado.`,
                `contract-deposit-${newRow.id}`,
                tenantPath("/contracts"),
                "✨"
              );
            }
          }
        }
      )

      // Key delivery
      .on(
        "postgres_changes",
        { event: "UPDATE", schema: "public", table: "key_delivery_terms" },
        (payload) => {
          const row = payload.new as any;
          if (row.status !== "signed") return;

          showNotif(
            "Chaves Entregues!",
            `${row.client_name} assinou o termo de entrega de chaves.`,
            `keys-${row.id}`,
            tenantPath("/contracts"),
            "🔑"
          );
        }
      )

      // Visit updates
      .on(
        "postgres_changes",
        { event: "UPDATE", schema: "public", table: "visits" },
        (payload) => {
          const oldRow = payload.old as any;
          const newRow = payload.new as any;

          if (
            newRow.status === "Confirmada" &&
            oldRow.status !== "Confirmada" &&
            newRow.confirmed_at
          ) {
            const time = newRow.visit_time ? newRow.visit_time.slice(0, 5) : "";

            showNotif(
              "Visita Confirmada!",
              `${newRow.client_name} confirmou para ${fmtDate(newRow.visit_date)} às ${time}h.`,
              `visit-confirmed-${newRow.id}`,
              tenantPath(`/visits?visit=${newRow.id}`),
              "✅"
            );
          }

          if (
            (oldRow.visit_date !== newRow.visit_date ||
              oldRow.visit_time !== newRow.visit_time) &&
            newRow.status === "Agendada"
          ) {
            const time = newRow.visit_time ? newRow.visit_time.slice(0, 5) : "";

            showNotif(
              "Visita Reagendada!",
              `${newRow.client_name} reagendou para ${fmtDate(newRow.visit_date)} às ${time}h.`,
              `visit-rescheduled-${newRow.id}`,
              tenantPath(`/visits?visit=${newRow.id}`),
              "🔄"
            );
          }
        }
      )

      .subscribe();

    return () => {
      if (channel) {
        supabase.removeChannel(channel);
      }
    };
  }, [tenant?.slug]);
}
