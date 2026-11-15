-- FestCore: libera sozinha a data de reservas que não foram assinadas/pagas no prazo (reserved_until).
-- Roda no próprio banco a cada 15 minutos (pg_cron), sem depender de chave de serviço em texto.
-- A remoção do evento no Google Agenda continua na função expire-contracts (opcional).

CREATE OR REPLACE FUNCTION public.expire_unpaid_reservations()
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_count integer;
BEGIN
  UPDATE public.contracts
  SET status = 'expired',
      cancelled_at = now(),
      cancelled_by = 'sistema_automatico'
  WHERE reserved_until IS NOT NULL
    AND reserved_until < now()
    AND status NOT IN ('signed', 'confirmed', 'cancelled', 'expired')
    AND payment_status = 'pending';
  GET DIAGNOSTICS v_count = ROW_COUNT;
  RETURN v_count;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.expire_unpaid_reservations() FROM PUBLIC, anon, authenticated;

DO $$
BEGIN
  PERFORM cron.unschedule('festcore-expire-reservations');
EXCEPTION WHEN OTHERS THEN NULL;
END $$;

SELECT cron.schedule(
  'festcore-expire-reservations',
  '*/15 * * * *',
  'SELECT public.expire_unpaid_reservations();'
);
