import React, { useState } from "react";
import { X } from "lucide-react";

export const inputClass = "w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-100";
export const primaryButton = "inline-flex items-center justify-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-50";
export const plainButton = "inline-flex items-center justify-center gap-2 rounded-lg border border-gray-300 bg-white px-4 py-2 text-sm font-semibold text-gray-700 hover:bg-gray-50 disabled:opacity-50";

export const localDate = (d = new Date()) => d.toLocaleDateString("en-CA");
export const localDateTime = (value = new Date()) => {
  const d = new Date(value);
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
};
export const formatDateTime = (v) => (v ? new Date(v).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" }) : "—");
export const money = (v) => `₹${Number(v || 0).toLocaleString("en-IN", { maximumFractionDigits: 0 })}`;
export const orNA = (v, suffix = "") => (v === null || v === undefined ? "N/A" : `${v}${suffix}`);
export const isManager = () =>
  localStorage.getItem("user-name") === "admin" ||
  ["super_admin", "div_admin", "admin"].includes((localStorage.getItem("role") || "").toLowerCase());

export const PageHeader = ({ title, subtitle, children }) => (
  <div className="flex flex-col gap-3 rounded-xl border border-blue-100 bg-white p-4 shadow-sm sm:flex-row sm:items-center sm:justify-between">
    <div>
      <h1 className="text-xl font-bold text-blue-700">{title}</h1>
      {subtitle && <p className="text-sm text-gray-500">{subtitle}</p>}
    </div>
    <div className="flex flex-wrap gap-2">{children}</div>
  </div>
);

export const Stat = ({ label, value, note }) => (
  <div className="rounded-xl border border-gray-100 bg-white p-4 shadow-sm">
    <p className="text-xs font-semibold uppercase text-gray-500">{label}</p>
    <p className="mt-1 text-2xl font-bold text-gray-900">{value}</p>
    {note && <p className="text-xs text-gray-400">{note}</p>}
  </div>
);

export const Modal = ({ title, onClose, children, wide }) => (
  <div className="fixed inset-0 z-[10000] flex items-end justify-center bg-black/40 sm:items-center sm:p-4" role="dialog" aria-modal="true" aria-label={title}>
    <div className={`max-h-[92vh] w-full overflow-y-auto rounded-t-2xl bg-white p-5 shadow-xl sm:rounded-2xl ${wide ? "sm:max-w-6xl" : "sm:max-w-lg"}`}>
      <div className="mb-4 flex items-center justify-between">
        <h2 className="text-lg font-bold text-gray-900">{title}</h2>
        <button type="button" onClick={onClose} aria-label="Close" className="rounded p-1 hover:bg-gray-100"><X className="h-5 w-5" /></button>
      </div>
      {children}
    </div>
  </div>
);

export const Field = ({ label, children }) => (
  <label className="block">
    <span className="mb-1 block text-sm font-medium text-gray-700">{label}</span>
    {children}
  </label>
);

const machineLabel = (m) => `${m.equipment_name} (${m.equipment_id}) · ${[m.machine_division, m.machine_department].filter(Boolean).join(" / ")}`;

/** Machine dropdown with a search box, since the list is long. */
export const MachineSelect = ({ machines, value, onChange, required, allLabel }) => {
  const [search, setSearch] = useState("");
  const shown = machines.filter((m) => String(m.id) === String(value) || machineLabel(m).toLowerCase().includes(search.toLowerCase()));
  return (
    <div className="space-y-1">
      <input className={inputClass} placeholder="Search machine..." aria-label="Search machine" value={search} onChange={(e) => setSearch(e.target.value)} />
      <select className={inputClass} aria-label="Machine" required={required} value={value} onChange={(e) => onChange(e.target.value)}>
        <option value={allLabel ? "all" : ""}>{allLabel || "Select machine..."}</option>
        {shown.map((m) => <option key={m.id} value={m.id}>{machineLabel(m)}</option>)}
      </select>
    </div>
  );
};

export const Table = ({ headers, rows, empty }) => (
  <div className="overflow-x-auto rounded-xl border border-gray-100 bg-white shadow-sm">
    <table className="w-full text-left text-sm">
      <thead className="bg-blue-50 text-xs uppercase text-blue-800">
        <tr>{headers.map((h) => <th key={h} className="whitespace-nowrap px-3 py-3">{h}</th>)}</tr>
      </thead>
      <tbody className="divide-y divide-gray-100">
        {rows.length ? rows.map((row) => (
          <tr key={row.key}>{row.cells.map((cell, i) => <td key={i} className="px-3 py-2 align-top">{cell}</td>)}</tr>
        )) : (
          <tr><td colSpan={headers.length} className="px-3 py-8 text-center text-gray-400">{empty}</td></tr>
        )}
      </tbody>
    </table>
  </div>
);

export const Pager = ({ page, total, pageSize, onPage }) => total > pageSize && (
  <div className="flex items-center justify-end gap-3 text-sm text-gray-600">
    <button type="button" className={plainButton} disabled={page <= 1} onClick={() => onPage(page - 1)}>Previous</button>
    <span>Page {page} of {Math.ceil(total / pageSize)}</span>
    <button type="button" className={plainButton} disabled={page * pageSize >= total} onClick={() => onPage(page + 1)}>Next</button>
  </div>
);

/** Division tabs: "All" plus one tab per division. `divisions` is a list of names or { name, count }. */
export const DivisionTabs = ({ divisions, value, onChange }) => (
  <div className="flex gap-1 overflow-x-auto rounded-xl border border-gray-100 bg-white p-1 shadow-sm" role="tablist" aria-label="Division">
    {[{ name: "all", label: "All" }, ...divisions.map((d) => (typeof d === "string" ? { name: d, label: d } : { name: d.name, label: d.name, count: d.count }))].map((t) => {
      const active = value.toLowerCase() === t.name.toLowerCase();
      return (
        <button
          key={t.name} type="button" role="tab" aria-selected={active} onClick={() => onChange(t.name)}
          className={`whitespace-nowrap rounded-lg px-4 py-2 text-sm font-semibold ${active ? "bg-blue-600 text-white" : "text-gray-600 hover:bg-gray-50"}`}
        >
          {t.label}{t.count !== undefined && <span className={`ml-2 text-xs ${active ? "text-blue-100" : "text-gray-400"}`}>{t.count}</span>}
        </button>
      );
    })}
  </div>
);

/** Distinct trimmed values of a machine field, case-insensitive, most common spelling shown. */
export const distinct = (rows, key) => {
  const groups = new Map();
  for (const r of rows) {
    const v = String(r[key] ?? "").trim();
    if (!v) continue;
    const g = groups.get(v.toLowerCase()) || new Map();
    g.set(v, (g.get(v) || 0) + 1);
    groups.set(v.toLowerCase(), g);
  }
  return [...groups.values()].map((g) => [...g.entries()].sort((a, b) => b[1] - a[1])[0][0]).sort((a, b) => a.localeCompare(b));
};

export const sameText = (a, b) => String(a ?? "").trim().toLowerCase() === String(b ?? "").trim().toLowerCase();
