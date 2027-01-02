import React, { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import toast from "react-hot-toast";
import { AlertTriangle, CalendarDays, CheckCircle2, Clock, IndianRupee, Wrench } from "lucide-react";
import { Bar, BarChart, CartesianGrid, Cell, Legend, Line, LineChart, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import * as api from "../../redux/api/equipmentOpsApi";
import { PageHeader, inputClass, money, orNA } from "./shared";
import { COLORS, Card, Empty, MachinePhoto, shortDate } from "./machineUi";

const PERIODS = [["month", "This Month"], ["last_month", "Last Month"], ["quarter", "This Quarter"], ["year", "This Year"]];

const Figure = ({ to, state, icon: Icon, tone, label, value }) => (
  <Link state={state} to={to} className="transition hover:border-blue-300 hover:shadow-md focus-visible:ring-2 focus-visible:ring-blue-500 active:bg-blue-50 flex items-center gap-3 rounded-xl border border-gray-100 bg-white p-4 shadow-sm">
    <span className={`rounded-full p-2 ${tone}`}><Icon className="h-5 w-5" /></span>
    <div className="min-w-0">
      <p className="text-xs font-semibold uppercase text-gray-400">{label}</p>
      <p className="text-xl font-bold text-gray-900">{value}</p>
    </div>
  </Link>
);

const Chart = ({ empty, message, children }) => (empty
  ? <Empty>{message}</Empty>
  : <div className="h-64"><ResponsiveContainer width="100%" height="100%">{children}</ResponsiveContainer></div>);

export default function MaintenanceDashboard() {
  const [params, setParams] = useSearchParams();
  const period = params.get("period") || "month";
  const division = params.get("division") || "all";
  const filters = { period, division };
  const update = (patch) => setParams({ ...filters, ...patch }, { replace: true });
  return <DashboardView key={params.toString()} {...filters} update={update} />;
}

function DashboardView({ period, division, update }) {
  const [data, setData] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    let current = true;
    setError("");
    api.getDashboard({ period, division })
      .then((r) => current && setData(r))
      .catch((e) => { if (current) { setError(e.message); toast.error(e.message); } });
    return () => { current = false; };
  }, [period, division]);

  if (!data) return <Empty>{error || "Loading dashboard..."}</Empty>;
  const state = { maintenanceKpi: { period, division, from: data.from, to: data.to } };
  const { cards, health } = data;

  return (
    <div className="space-y-4">
      <PageHeader title="Maintenance Dashboard" subtitle={`${shortDate(data.from)} to ${shortDate(data.to)}`}>
        <select className={inputClass} aria-label="Division" value={division} onChange={(e) => update({ division: e.target.value })}>
          <option value="all">All divisions</option>
          {data.divisions.map((d) => <option key={d}>{d}</option>)}
        </select>
        <select className={inputClass} aria-label="Period" value={period} onChange={(e) => update({ period: e.target.value })}>
          {PERIODS.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </select>
      </PageHeader>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-3 2xl:grid-cols-6">
        <Figure state={state} to={`/maintenance/machines?${new URLSearchParams({ division })}`} icon={Wrench} tone="bg-blue-100 text-blue-600" label="Total machines" value={cards.machines} />
        <Figure state={state} to="/dashboard/equipment-history?tab=tasks" icon={CalendarDays} tone="bg-sky-100 text-sky-600" label="Maintenance tasks" value={cards.total} />
        <Figure state={state} to="/dashboard/history?tab=maintenance" icon={CheckCircle2} tone="bg-green-100 text-green-600" label="Tasks complete" value={cards.complete} />
        <Figure state={state} to="/dashboard/data/sales?view=maintenance&status=pending" icon={Clock} tone="bg-amber-100 text-amber-600" label="Tasks pending" value={cards.pending} />
        <Figure state={state} to="/dashboard/data/sales?view=maintenance&status=overdue" icon={AlertTriangle} tone="bg-red-100 text-red-600" label="Tasks overdue" value={cards.overdue} />
        <Figure state={state} to="/maintenance/reports" icon={IndianRupee} tone="bg-purple-100 text-purple-600" label="Total cost" value={money(cards.cost)} />
      </div>

      <div className="grid gap-4 xl:grid-cols-2">
        <Card title="Repair Cost vs Purchase Price">
          <Chart empty={!data.costVsPrice.length} message="No repair cost or purchase price recorded yet.">
            <BarChart data={data.costVsPrice}>
              <CartesianGrid strokeDasharray="3 3" vertical={false} />
              <XAxis dataKey="name" tick={{ fontSize: 11 }} />
              <YAxis tick={{ fontSize: 11 }} width={70} />
              <Tooltip formatter={(v) => money(v)} />
              <Legend />
              <Bar dataKey="price" name="Purchase price" fill="#0284c7" radius={[4, 4, 0, 0]} />
              <Bar dataKey="repair" name="Repair cost" fill="#f59e0b" radius={[4, 4, 0, 0]} />
            </BarChart>
          </Chart>
        </Card>

        <Card title="Department Cost Analysis">
          <Chart empty={!data.departmentCost.length} message="No repair or spare cost in this period.">
            <PieChart>
              <Pie data={data.departmentCost} dataKey="value" nameKey="name" outerRadius={85} label={(d) => d.name}>
                {data.departmentCost.map((d, i) => <Cell key={d.name} fill={COLORS[i % COLORS.length]} />)}
              </Pie>
              <Tooltip formatter={(v) => money(v)} />
              <Legend />
            </PieChart>
          </Chart>
        </Card>

        <Card title="Temperature Readings (last 7 days)">
          <Chart empty={!data.temperature.data.length} message="No temperature entered in the Daily Machine Log.">
            <LineChart data={data.temperature.data}>
              <CartesianGrid strokeDasharray="3 3" />
              <XAxis dataKey="date" tickFormatter={shortDate} tick={{ fontSize: 11 }} />
              <YAxis unit="°" tick={{ fontSize: 11 }} />
              <Tooltip labelFormatter={shortDate} />
              <Legend />
              {data.temperature.series.map((s, i) => <Line key={s.key} dataKey={s.key} name={s.name} stroke={COLORS[i]} connectNulls />)}
            </LineChart>
          </Chart>
        </Card>

        <Card title="Frequent Repairs">
          <Chart empty={!data.frequentRepairs.length} message="No repairs or breakdowns in this period.">
            <BarChart data={data.frequentRepairs}>
              <CartesianGrid strokeDasharray="3 3" vertical={false} />
              <XAxis dataKey="name" tick={{ fontSize: 11 }} />
              <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
              <Tooltip />
              <Bar dataKey="count" name="Repairs" fill="#ef4444" radius={[4, 4, 0, 0]} />
            </BarChart>
          </Chart>
          {data.frequentRepairs.length > 0 && (
            <div className="mt-3 flex flex-wrap justify-center gap-4 border-t border-gray-100 pt-3">
              {data.frequentRepairs.map((m) => (
                <Link key={m.id} to={`/maintenance/machines/${m.id}`} className="flex w-24 flex-col items-center gap-1 text-center text-xs font-semibold text-gray-600">
                  <MachinePhoto url={m.image_url} name={m.name} className="h-16 w-16" />
                  {m.name}
                </Link>
              ))}
            </div>
          )}
        </Card>

        <Card title="Machine Health Overview">
          <div className="mb-3 grid grid-cols-4 gap-2 text-center">
            {[["Healthy", "text-green-600"], ["Moderate", "text-amber-600"], ["High Risk", "text-red-600"], ["No data", "text-gray-400"]].map(([band, tone]) => (
              <div key={band}><p className={`text-2xl font-bold ${tone}`}>{health.bands[band]}</p><p className="text-xs text-gray-500">{band}</p></div>
            ))}
          </div>
          {health.machines.length ? health.machines.map((m) => (
            <Link key={m.id} to={`/maintenance/machines/${m.id}`} className="block border-t border-gray-100 py-2">
              <div className="mb-1 flex justify-between text-sm"><span>{m.equipment_name}</span><span className="font-semibold">{m.score}</span></div>
              <div className="h-1.5 rounded bg-gray-200">
                <div className={`h-1.5 rounded ${m.score >= 70 ? "bg-green-500" : m.score >= 50 ? "bg-amber-500" : "bg-red-500"}`} style={{ width: `${m.score}%` }} />
              </div>
            </Link>
          )) : <Empty>No logs, breakdowns or overdue tasks to score yet.</Empty>}
        </Card>

        <Card title="Maintenance Alerts" note={`${health.alerts.length} active`}>
          <div className="max-h-96 overflow-y-auto">
            {health.alerts.length ? health.alerts.slice(0, 100).map((a) => (
              <Link key={`${a.id}-${a.alert}`} to={`/maintenance/machines/${a.id}`} className="block border-b border-gray-100 py-2">
                <p className="text-sm font-semibold text-gray-800">{a.alert}</p>
                <p className="text-xs text-gray-500">{a.machine}</p>
              </Link>
            )) : <Empty>No alerts.</Empty>}
          </div>
          {health.alerts.length > 100 && <Link to="/maintenance/health" className="mt-2 block text-center text-sm text-blue-600">See all in Machine Health</Link>}
        </Card>

        <Card title="7-Day Downtime Trend (hrs)">
          <Chart>
            <LineChart data={data.downtime}>
              <CartesianGrid strokeDasharray="3 3" />
              <XAxis dataKey="date" tickFormatter={shortDate} tick={{ fontSize: 11 }} />
              <YAxis tick={{ fontSize: 11 }} />
              <Tooltip labelFormatter={shortDate} />
              <Line dataKey="hours" name="Downtime hours" stroke="#f97316" strokeWidth={2} />
            </LineChart>
          </Chart>
        </Card>

        <Card title="High Risk Machines & MTBF">
          {data.highRisk.length ? data.highRisk.map((m) => (
            <Link key={m.id} to={`/maintenance/machines/${m.id}`} className="flex justify-between border-b border-gray-100 py-2 text-sm">
              <span>{m.name}</span>
              <span className="text-gray-500">Score <b className="text-red-600">{m.score}</b> · MTBF {orNA(m.mtbf_hours, " h")}</span>
            </Link>
          )) : <Empty>No high-risk machines.</Empty>}
        </Card>
      </div>
    </div>
  );
}
