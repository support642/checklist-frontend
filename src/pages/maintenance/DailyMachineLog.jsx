import React, { useCallback, useEffect, useState } from "react";
import toast from "react-hot-toast";
import { Plus, ScanLine, SlidersHorizontal } from "lucide-react";
import * as api from "../../redux/api/equipmentOpsApi";
import { hasModifyAccess } from "../../utils/permissionUtils";
import LogPhotoScan from "./LogPhotoScan";
import { DivisionTabs, Field, MachineSelect, Modal, PageHeader, Pager, Stat, Table, distinct, inputClass, isManager, localDate, plainButton, primaryButton } from "./shared";

const emptyLog = () => ({
  equipment_master_id: "", log_date: localDate(), shift: "General", runtime_hours: "",
  temperature_c: "", load_percent: "", operator_name: localStorage.getItem("user-name") || "", remarks: "",
});

export default function DailyMachineLog() {
  const canModify = hasModifyAccess("machine_log");
  // Scanning a handwritten page is for the employees who write the logs, not for admins.
  const canScan = canModify && !isManager();
  const [summary, setSummary] = useState([]);
  const [logs, setLogs] = useState({ data: [], total: 0, pageSize: 50 });
  const [filters, setFilters] = useState({ division: "all", machine: "all", from: "", to: "", page: 1 });
  const [allMachines, setAllMachines] = useState([]);
  const [form, setForm] = useState(null);
  const [limits, setLimits] = useState(null);
  const [saving, setSaving] = useState(false);
  const [scanning, setScanning] = useState(false);

  const load = useCallback(async () => {
    try {
      const [s, l] = await Promise.all([api.getLogSummary({ division: filters.division }), api.getLogs(filters)]);
      setSummary(s.data);
      setLogs(l);
    } catch (e) {
      toast.error(e.message);
    }
  }, [filters]);
  useEffect(() => { load(); }, [load]);
  useEffect(() => { api.getMachines().then((r) => setAllMachines(r.data)).catch(() => {}); }, []);

  const filter = (patch) => setFilters((f) => ({ ...f, page: 1, ...patch }));
  const bind = (setter, state, key) => ({ className: inputClass, value: state[key] ?? "", onChange: (e) => setter({ ...state, [key]: e.target.value }) });

  const submit = async (event, action, message, close) => {
    event.preventDefault();
    setSaving(true);
    try {
      const result = await action();
      toast.success(message);
      if (result.temperatureWarning) toast("Temperature is above this machine's limit.", { icon: "⚠️" });
      close();
      load();
    } catch (e) {
      toast.error(e.message);
    } finally {
      setSaving(false);
    }
  };

  const openLimits = (m) => setLimits({
    id: m.id, name: m.equipment_name, temperature_limit: m.temperature_limit ?? "",
    runtime_limit_30d: m.runtime_limit_30d ?? "", downtime_cost_per_hr: m.downtime_cost_per_hr ?? "", criticality: m.criticality ?? "",
  });

  const withLogs = summary.filter((m) => m.has_logs).sort((a, b) => b.runtime_30d - a.runtime_30d);

  return (
    <div className="space-y-4">
      <PageHeader title="Daily Machine Log" subtitle="Runtime, temperature and load readings">
        {isManager() && canModify && (
          <button type="button" className={plainButton} onClick={() => openLimits(summary.find((m) => String(m.id) === filters.machine) || {})}>
            <SlidersHorizontal className="h-4 w-4" /> Machine limits
          </button>
        )}
        {canScan && (
          <button type="button" className={plainButton} onClick={() => setScanning(true)}><ScanLine className="h-4 w-4" /> Scan / Upload</button>
        )}
        {canModify && (
          <button type="button" className={primaryButton} onClick={() => setForm(emptyLog())}><Plus className="h-4 w-4" /> Add entry</button>
        )}
      </PageHeader>

      <DivisionTabs divisions={distinct(allMachines, "machine_division")} value={filters.division} onChange={(division) => filter({ division, machine: "all" })} />

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <Stat label="Machines" value={summary.length} />
        <Stat label="Logged today" value={summary.filter((m) => m.logged_today).length} />
        <Stat label="Not logged today" value={summary.filter((m) => !m.logged_today).length} />
      </div>

      {withLogs.length > 0 && (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {withLogs.slice(0, 8).map((m) => {
            const limit = Number(m.runtime_limit_30d || 0);
            const used = limit ? Math.round((m.runtime_30d / limit) * 100) : null;
            return (
              <div key={m.id} className="rounded-xl border border-gray-100 bg-white p-4 shadow-sm">
                <p className="truncate text-sm font-semibold text-gray-700" title={m.equipment_name}>{m.equipment_name}</p>
                <p className="text-2xl font-bold">{m.runtime_30d} <span className="text-sm font-normal text-gray-400">h / 30 days</span></p>
                {used === null ? <p className="text-xs text-gray-400">No runtime limit set</p> : (
                  <>
                    <div className="mt-2 h-2 overflow-hidden rounded-full bg-gray-100">
                      <div className={`h-full ${used >= 100 ? "bg-red-500" : used >= 80 ? "bg-amber-500" : "bg-blue-500"}`} style={{ width: `${Math.min(used, 100)}%` }} />
                    </div>
                    <p className="mt-1 text-xs text-gray-500">{used}% of {limit} h limit</p>
                  </>
                )}
              </div>
            );
          })}
        </div>
      )}

      <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
        <MachineSelect machines={summary} allLabel="All machines" value={filters.machine} onChange={(machine) => filter({ machine })} />
        <Field label="From"><input type="date" className={inputClass} value={filters.from} onChange={(e) => filter({ from: e.target.value })} /></Field>
        <Field label="To"><input type="date" className={inputClass} value={filters.to} onChange={(e) => filter({ to: e.target.value })} /></Field>
      </div>
      <p className="text-xs text-gray-400">Without dates, the last 30 days are shown.</p>

      <Table
        headers={["Date", "Shift", "Division", "Machine", "Runtime (h)", "Temp (°C)", "Load %", "Operator", "Remarks", ""]}
        empty="No log entries found."
        rows={logs.data.map((l) => {
          const hot = l.temperature_limit !== null && l.temperature_c !== null && Number(l.temperature_c) > Number(l.temperature_limit);
          return {
            key: l.id,
            cells: [
              l.log_date, l.shift, l.machine_division || "—", l.equipment_name, l.runtime_hours,
              <span className={hot ? "rounded bg-red-100 px-2 py-0.5 font-semibold text-red-700" : ""}>{l.temperature_c ?? "—"}{hot && " ⚠️"}</span>,
              l.load_percent ?? "—", l.operator_name, l.remarks || "—",
              canModify && (isManager() || l.created_by === localStorage.getItem("user-name")) && (
                <button type="button" className="text-blue-600 hover:underline" onClick={() => setForm({ ...l })}>Edit</button>
              ),
            ],
          };
        })}
      />
      <Pager page={filters.page} total={logs.total} pageSize={logs.pageSize} onPage={(page) => setFilters((f) => ({ ...f, page }))} />

      {scanning && <LogPhotoScan onClose={() => setScanning(false)} />}

      {form && (
        <Modal title={form.id ? `Edit: ${form.equipment_name}` : "New daily log"} onClose={() => setForm(null)}>
          <form
            className="space-y-3"
            onSubmit={(e) => submit(e, () => (form.id ? api.updateLog(form.id, form) : api.createLog(form)), "Log saved.", () => setForm(null))}
          >
            {!form.id && <MachineSelect machines={summary} required value={form.equipment_master_id} onChange={(v) => setForm({ ...form, equipment_master_id: v })} />}
            <div className="grid grid-cols-2 gap-3">
              <Field label="Date *"><input type="date" required max={localDate()} {...bind(setForm, form, "log_date")} /></Field>
              <Field label="Shift"><select {...bind(setForm, form, "shift")}>{["General", "A", "B", "C"].map((s) => <option key={s}>{s}</option>)}</select></Field>
              <Field label="Runtime hours *"><input type="number" inputMode="decimal" step="any" min="0" max="24" required {...bind(setForm, form, "runtime_hours")} /></Field>
              <Field label="Temperature (°C)"><input type="number" inputMode="decimal" step="any" {...bind(setForm, form, "temperature_c")} /></Field>
              <Field label="Load %"><input type="number" inputMode="decimal" step="any" min="0" max="200" {...bind(setForm, form, "load_percent")} /></Field>
              <Field label="Operator"><input {...bind(setForm, form, "operator_name")} /></Field>
            </div>
            <Field label="Remarks"><textarea rows="2" {...bind(setForm, form, "remarks")} /></Field>
            <button type="submit" className={`${primaryButton} w-full`} disabled={saving}>{saving ? "Saving..." : "Save"}</button>
          </form>
        </Modal>
      )}

      {limits && (
        <Modal title="Machine limits" onClose={() => setLimits(null)}>
          <form className="space-y-3" onSubmit={(e) => submit(e, () => api.saveLimits(limits.id, limits), "Limits saved.", () => setLimits(null))}>
            <MachineSelect
              machines={summary} required value={limits.id ?? ""}
              onChange={(id) => openLimits(summary.find((m) => String(m.id) === id) || {})}
            />
            <Field label="Temperature limit (°C)"><input type="number" step="any" min="0" {...bind(setLimits, limits, "temperature_limit")} /></Field>
            <Field label="Runtime limit in 30 days (hours)"><input type="number" step="any" min="0" max="744" {...bind(setLimits, limits, "runtime_limit_30d")} /></Field>
            <Field label="Downtime cost per hour (₹)"><input type="number" step="any" min="0" {...bind(setLimits, limits, "downtime_cost_per_hr")} /></Field>
            <Field label="Criticality">
              <select {...bind(setLimits, limits, "criticality")}><option value="">Not set</option><option>High</option><option>Medium</option><option>Low</option></select>
            </Field>
            <button type="submit" className={`${primaryButton} w-full`} disabled={saving || !limits.id}>Save limits</button>
          </form>
        </Modal>
      )}
    </div>
  );
}
