import { memo, Suspense, lazy, useCallback } from "react";

const BarChart = lazy(() =>
  import("recharts").then((m) => ({ default: m.BarChart }))
);

const Bar = lazy(() =>
  import("recharts").then((m) => ({ default: m.Bar }))
);

const XAxis = lazy(() =>
  import("recharts").then((m) => ({ default: m.XAxis }))
);

const YAxis = lazy(() =>
  import("recharts").then((m) => ({ default: m.YAxis }))
);

const CartesianGrid = lazy(() =>
  import("recharts").then((m) => ({ default: m.CartesianGrid }))
);

const Tooltip = lazy(() =>
  import("recharts").then((m) => ({ default: m.Tooltip }))
);

const ResponsiveContainer = lazy(() =>
  import("recharts").then((m) => ({
    default: m.ResponsiveContainer,
  }))
);

const Legend = lazy(() =>
  import("recharts").then((m) => ({ default: m.Legend }))
);

const AreaChart = lazy(() =>
  import("recharts").then((m) => ({ default: m.AreaChart }))
);

const Area = lazy(() =>
  import("recharts").then((m) => ({ default: m.Area }))
);

interface MonthlyData {
  month: string;
  label: string;
  entradas: number;
  saidas: number;
  saldo: number;
}

interface Props {
  monthlyData: MonthlyData[];
}

const fmt = (v: number) =>
  v.toLocaleString("pt-BR", {
    style: "currency",
    currency: "BRL",
  });

function DashboardChartsComponent({
  monthlyData,
}: Props) {

  const tooltipFormatter = useCallback(
    (value: number) => fmt(value),
    []
  );

  return (
    <div className="grid gap-5 lg:grid-cols-2">

      {/* Revenue */}
      <div
        className="bg-white rounded-2xl border border-[#EAECF0] p-5"
        style={{ boxShadow: "var(--fc-shadow-sm)" }}
      >
        <h2
          className="text-base font-bold mb-0.5"
          style={{ color: "#0F1117" }}
        >
          Receita vs Despesas
        </h2>

        <p
          className="text-[11px] mb-5"
          style={{ color: "#667085" }}
        >
          Últimos 6 meses
        </p>

        <div className="h-[260px]">
          {monthlyData.length > 0 ? (
            <Suspense
              fallback={
                <div className="h-full flex items-center justify-center text-xs">
                  Carregando gráfico...
                </div>
              }
            >
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={monthlyData}
                  margin={{
                    top: 5,
                    right: 5,
                    left: -10,
                    bottom: 0,
                  }}
                >
                  <CartesianGrid
                    strokeDasharray="3 3"
                    stroke="#EAECF0"
                    vertical={false}
                  />

                  <XAxis
                    dataKey="label"
                    tick={{
                      fontSize: 10,
                      fill: "#667085",
                    }}
                    axisLine={false}
                    tickLine={false}
                  />

                  <YAxis
                    tick={{
                      fontSize: 10,
                      fill: "#667085",
                    }}
                    axisLine={false}
                    tickLine={false}
                  />

                  <Tooltip formatter={tooltipFormatter} />

                  <Legend />

                  <Bar
                    dataKey="entradas"
                    fill="#12B76A"
                  />

                  <Bar
                    dataKey="saidas"
                    fill="#F63D68"
                  />
                </BarChart>
              </ResponsiveContainer>
            </Suspense>
          ) : (
            <div className="flex h-full items-center justify-center text-xs">
              Sem dados
            </div>
          )}
        </div>
      </div>

      {/* Balance */}
      <div
        className="bg-white rounded-2xl border border-[#EAECF0] p-5"
        style={{ boxShadow: "var(--fc-shadow-sm)" }}
      >
        <h2
          className="text-base font-bold mb-0.5"
          style={{ color: "#0F1117" }}
        >
          Evolução Mensal
        </h2>

        <p
          className="text-[11px] mb-5"
          style={{ color: "#667085" }}
        >
          Saldo acumulado
        </p>

        <div className="h-[260px]">
          {monthlyData.length > 0 ? (
            <Suspense
              fallback={
                <div className="h-full flex items-center justify-center text-xs">
                  Carregando gráfico...
                </div>
              }
            >
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={monthlyData}>
                  <CartesianGrid
                    strokeDasharray="3 3"
                    stroke="#EAECF0"
                    vertical={false}
                  />

                  <XAxis
                    dataKey="label"
                    tick={{
                      fontSize: 10,
                      fill: "#667085",
                    }}
                    axisLine={false}
                    tickLine={false}
                  />

                  <YAxis
                    tick={{
                      fontSize: 10,
                      fill: "#667085",
                    }}
                    axisLine={false}
                    tickLine={false}
                  />

                  <Tooltip formatter={tooltipFormatter} />

                  <Area
                    type="monotone"
                    dataKey="saldo"
                    stroke="#5B50F0"
                    fill="#5B50F0"
                  />
                </AreaChart>
              </ResponsiveContainer>
            </Suspense>
          ) : (
            <div className="flex h-full items-center justify-center text-xs">
              Sem dados
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export const DashboardCharts = memo(
  DashboardChartsComponent
);