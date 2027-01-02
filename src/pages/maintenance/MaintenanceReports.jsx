import React, { useCallback, useEffect, useState } from "react";
import { useLocation } from "react-router-dom";
import toast from "react-hot-toast";
import { Download, FileText } from "lucide-react";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { jsPDF } from "jspdf";
import autoTable from "jspdf-autotable";
import * as api from "../../redux/api/equipmentOpsApi";
import { Field, PageHeader, Stat, Table, inputClass, localDate, money, orNA, plainButton } from "./shared";

const HEADERS = ["Equipment ID", "Machine", "Division", "Department", "Failures", "Downtime (h)", "MTTR (h)", "MTBF (h)", "Availability %", "Repair cost", "Spare cost", "Production loss"];
const values = (m) => [
  m.equipment_id, m.equipment_name, m.division || "—", m.department || "—", m.failures, m.downtime_hours,
  orNA(m.mttr_hours), orNA(m.mtbf_hours), orNA(m.availability_percent), m.repair_cost, m.spare_cost, m.production_loss,
];

const Chart = ({ title, data, x, y, color }) => (
  <div className="rounded-xl border border-gray-100 bg-white p-4 shadow-sm">
    <h2 className="mb-3 text-sm font-semibold text-gray-700">{title}</h2>
    {data.length ? (
      <ResponsiveContainer width="100%" height={240}>
        <BarChart data={data}>
          <CartesianGrid strokeDasharray="3 3" vertical={false} />
          <XAxis dataKey={x} tick={{ fontSize: 11 }} />
          <YAxis tick={{ fontSize: 11 }} />
          <Tooltip />
          <Bar dataKey={y} fill={color} radius={[4, 4, 0, 0]} />
        </BarChart>
      </ResponsiveContainer>
    ) : <p className="py-16 text-center text-sm text-gray-400">No data in this period.</p>}
  </div>
);

export default function MaintenanceReports() {
  const kpi = useLocation().state?.maintenanceKpi;
  const [filters, setFilters] = useState(() => ({
    from: kpi?.from || localDate(new Date(Date.now() - 29 * 86400000)), to: kpi?.to || localDate(), division: kpi?.division || "all", department: "all",
  }));
  const [machines, setMachines] = useState([]);
  const [report, setReport] = useState(null);

  const load = useCallback(async () => {
    try {
      setReport(await api.getReports(filters));
    } catch (e) {
      setReport(null);
      toast.error(e.message);
    }
  }, [filters]);
  useEffect(() => { load(); }, [load]);
  useEffect(() => { api.getMachines().then((r) => setMachines(r.data)).catch(() => {}); }, []);

  const options = (key, rows) => [...new Set(rows.map((m) => m[key]?.trim()).filter(Boolean))].sort();
  const set = (patch) => setFilters((f) => ({ ...f, ...patch }));
  const rows = report?.machines || [];
  const filename = `Maintenance_Report_${filters.from}_${filters.to}`;

  const exportCSV = () => {
    // Prefix formula characters so a spreadsheet does not execute stored text.
    const escape = (v) => `"${String(v).replace(/^([=+\-@])/, "'$1").replace(/"/g, '""')}"`;
    const csv = [HEADERS, ...rows.map(values)].map((r) => r.map(escape).join(",")).join("\n");
    const url = URL.createObjectURL(new Blob(["﻿" + csv], { type: "text/csv;charset=utf-8;" }));
    const link = Object.assign(document.createElement("a"), { href: url, download: `${filename}.csv` });
    link.click();
    URL.revokeObjectURL(url);
  };

  const exportPDF = () => {
    const doc = new jsPDF({ orientation: "landscape" });
    doc.text(`Maintenance Report: ${filters.from} to ${filters.to}`, 14, 14);
    autoTable(doc, { head: [HEADERS], body: rows.map(values), startY: 20, styles: { fontSize: 7 } });
    doc.save(`${filename}.pdf`);
  };

  const warnings = report?.warnings;

  return (
    <div className="space-y-4">
      <PageHeader title="Maintenance Reports" subtitle="Cost and machine reliability">
        <button type="button" className={plainButton} disabled={!rows.length} onClick={exportCSV}><Download className="h-4 w-4" /> CSV</button>
        <button type="button" className={plainButton} disabled={!rows.length} onClick={exportPDF}><FileText className="h-4 w-4" /> PDF</button>
      </PageHeader>

      <div className="grid grid-cols-2 gap-2 lg:grid-cols-4">
        <Field label="From"><input type="date" className={inputClass} value={filters.from} max={filters.to} onChange={(e) => set({ from: e.target.value })} /></Field>
        <Field label="To"><input type="date" className={inputClass} value={filters.to} min={filters.from} onChange={(e) => set({ to: e.target.value })} /></Field>
        <Field label="Division">
          <select className={inputClass} value={filters.division} onChange={(e) => set({ division: e.target.value, department: "all" })}>
            <option value="all">All divisions</option>
            {options("machine_division", machines).map((d) => <option key={d}>{d}</option>)}
          </select>
        </Field>
        <Field label="Department">
          <select className={inputClass} value={filters.department} onChange={(e) => set({ department: e.target.value })}>
            <option value="all">All departments</option>
            {options("machine_department", machines.filter((m) => filters.division === "all" || m.machine_division?.trim() === filters.division)).map((d) => <option key={d}>{d}</option>)}
          </select>
        </Field>
      </div>

      {warnings && (warnings.unlinked_repairs > 0 || warnings.unreadable_bills > 0 || warnings.unpriced_breakdowns > 0) && (
        <div className="rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm text-amber-800">
          Totals may be incomplete:
          {warnings.unlinked_repairs > 0 && ` ${warnings.unlinked_repairs} approved repair ticket(s) are not linked to a machine.`}
          {warnings.unreadable_bills > 0 && ` ${warnings.unreadable_bills} bill amount(s) could not be read.`}
          {warnings.unpriced_breakdowns > 0 && ` ${warnings.unpriced_breakdowns} breakdown(s) have no cost per hour.`}
        </div>
      )}

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
        <Stat label="Failures" value={report?.summary.failures ?? 0} />
        <Stat label="Downtime" value={`${report?.summary.downtime_hours ?? 0} h`} />
        {kpi && <Stat label="Total cost" value={money(Number(report?.summary.repair_cost || 0) + Number(report?.summary.spare_cost || 0))} note="Repairs and spares" />}
        <Stat label="Repair cost" value={money(report?.summary.repair_cost)} note="Approved tickets" />
        <Stat label="Spare cost" value={money(report?.summary.spare_cost)} note="From breakdown log" />
        <Stat label="Production loss" value={money(report?.summary.production_loss)} />
      </div>

      <div>
        <h2 className="mb-2 text-sm font-semibold text-gray-700">Division wise</h2>
        <Table
          headers={["Division", "Machines", "Failures", "Downtime (h)", "Repair cost", "Spare cost", "Production loss"]}
          empty="No activity in this period."
          rows={(report?.divisions || []).map((d) => ({ key: d.name, cells: [d.name, d.machines, d.failures, d.downtime_hours, money(d.repair_cost), money(d.spare_cost), money(d.production_loss)] }))}
        />
      </div>

      <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
        <Chart title="Monthly repair cost (₹)" data={report?.monthly || []} x="month" y="repair_cost" color="#2563eb" />
        <Chart title="Monthly failures" data={report?.monthly || []} x="month" y="failures" color="#dc2626" />
        <Chart title="Repair and spare cost by division (₹)" data={(report?.divisions || []).map((d) => ({ ...d, cost: d.repair_cost + d.spare_cost }))} x="name" y="cost" color="#059669" />
        <Chart title="Repair cost by department (₹)" data={report?.departments || []} x="name" y="repair_cost" color="#7c3aed" />
        <Chart title="Failures by type" data={report?.failureTypes || []} x="name" y="count" color="#d97706" />
        <Chart title="Top 10 machines by downtime (h)" data={rows.filter((m) => m.downtime_hours > 0).slice(0, 10)} x="equipment_name" y="downtime_hours" color="#0891b2" />
      </div>

      <Table headers={HEADERS} empty="No activity in this period." rows={rows.map((m) => ({ key: m.id, cells: values(m) }))} />
      <p className="text-xs text-gray-400">MTBF = logged runtime ÷ failures. Availability = runtime ÷ (runtime + downtime). N/A means there is not enough data.</p>
    </div>
  );
}
