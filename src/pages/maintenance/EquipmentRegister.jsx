import React, { useCallback, useEffect, useState } from "react";
import toast from "react-hot-toast";
import { Download, Plus, Trash2, Upload } from "lucide-react";
import * as api from "../../redux/api/equipmentOpsApi";
import { readReport, writeReport } from "../../utils/machineRegisterExcel";
import { hasModifyAccess } from "../../utils/permissionUtils";
import { DivisionTabs, Field, MachineSelect, Modal, PageHeader, Pager, Stat, Table, distinct, inputClass, isManager, localDate, money, plainButton, primaryButton, sameText } from "./shared";

const HEADERS = [
  "Division", "Dept.", "Machine Name", "Machine area", "Part / equipment Name", "Installation Date", "Running Hours", "User",
  "Breakdown Time", "Changed Spare Name/Make", "Spare Cost Rs.", "Asset Life", "Asset Life Left", "PM Schedule", "Work Description", "Work date",
];
const LIFE = { expired: "bg-red-100 text-red-700", soon: "bg-amber-100 text-amber-700", ok: "text-gray-700" };
const dmy = (iso) => (iso ? iso.split("-").reverse().join("-") : "—");
const emptyRow = () => ({
  equipment_master_id: "", division: "", department: "", machine_name: "", machine_area: "", part_name: "", installation_date: "",
  user_name: "", breakdown_time: "", spare_name: "", spare_cost: "", asset_life_years: "", pm_schedule: "", work_description: "", work_date: "",
});

export default function EquipmentRegister() {
  const canModify = hasModifyAccess("equipment_history");
  const manager = isManager();
  const [machines, setMachines] = useState([]);
  const [data, setData] = useState({ data: [], total: 0, pageSize: 100, stats: {}, divisions: [] });
  const [filters, setFilters] = useState({ division: "all", department: "all", life: "all", search: "", page: 1 });
  const [form, setForm] = useState(null);
  const [importing, setImporting] = useState(null);
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    try {
      setData(await api.getRegister(filters));
    } catch (e) {
      toast.error(e.message);
    }
  }, [filters]);
  useEffect(() => { load(); }, [load]);
  useEffect(() => { api.getMachines().then((r) => setMachines(r.data)).catch(() => {}); }, []);

  const filter = (patch) => setFilters((f) => ({ ...f, page: 1, ...patch }));
  const bind = (key) => ({ className: inputClass, value: form[key] ?? "", onChange: (e) => setForm({ ...form, [key]: e.target.value }) });
  const departments = distinct(machines.filter((m) => filters.division === "all" || sameText(m.machine_division, filters.division)), "machine_department");
  const { stats } = data;

  const pickMachine = (id) => {
    const m = machines.find((x) => String(x.id) === String(id));
    setForm(m ? {
      ...form, equipment_master_id: id, machine_name: m.equipment_name.trim(), division: (m.machine_division || "").trim(),
      department: form.department || (m.machine_department || "").trim(), machine_area: form.machine_area || (m.machine_area || "").trim(),
    } : { ...form, equipment_master_id: "" });
  };

  const save = async (event) => {
    event.preventDefault();
    setSaving(true);
    try {
      await (form.id ? api.updateRegisterRow(form.id, form) : api.createRegisterRow(form));
      toast.success("Saved.");
      setForm(null);
      load();
    } catch (e) {
      toast.error(e.message);
    } finally {
      setSaving(false);
    }
  };

  const remove = async (row) => {
    if (!window.confirm(`Delete "${row.part_name || row.machine_name}" from the register?`)) return;
    try {
      await api.deleteRegisterRow(row.id);
      toast.success("Deleted.");
      load();
    } catch (e) {
      toast.error(e.message);
    }
  };

  const exportExcel = async () => {
    try {
      const all = await api.getRegister({ ...filters, life: "all", all: "1", page: "" });
      const blob = await writeReport(all.data, data.divisions.map((d) => d.name));
      const link = Object.assign(document.createElement("a"), { href: URL.createObjectURL(blob), download: `Machine_Name_Division_Wise_${localDate()}.xlsx` });
      link.click();
      URL.revokeObjectURL(link.href);
    } catch (e) {
      toast.error(e.message);
    }
  };

  const chooseFile = async (event) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    try {
      const { rows, sheets } = await readReport(file);
      if (!rows.length) return toast.error("No machine rows found. The file needs the report columns (Division, Machine Name, ...).");
      setImporting({ rows, sheets, check: await api.importRegister(rows, true), busy: false });
    } catch (e) {
      toast.error(e.message || "Could not read this file.");
    }
  };

  const runImport = async () => {
    setImporting((i) => ({ ...i, busy: true }));
    try {
      const result = await api.importRegister(importing.rows, false);
      toast.success(`${result.inserted} rows imported.`);
      setImporting(null);
      load();
    } catch (e) {
      toast.error(e.message);
      setImporting((i) => ({ ...i, busy: false }));
    }
  };

  return (
    <div className="space-y-4">
      <PageHeader title="Machine Name Division Wise" subtitle="Every part of every machine: installation, spares, asset life and PM schedule">
        {manager && canModify && (
          <label className={`${plainButton} cursor-pointer`}>
            <Upload className="h-4 w-4" /> Import Excel
            <input type="file" accept=".xlsx" className="hidden" onChange={chooseFile} />
          </label>
        )}
        <button type="button" className={plainButton} disabled={!data.total} onClick={exportExcel}><Download className="h-4 w-4" /> Export Excel</button>
        {canModify && <button type="button" className={primaryButton} onClick={() => setForm(emptyRow())}><Plus className="h-4 w-4" /> Add part</button>}
      </PageHeader>

      <DivisionTabs divisions={data.divisions} value={filters.division} onChange={(division) => filter({ division, department: "all" })} />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
        <Stat label="Parts" value={stats.rows ?? 0} />
        <Stat label="Machines" value={stats.machines ?? 0} />
        <Stat label="Asset life over" value={stats.expired ?? 0} />
        <Stat label="Ends in 90 days" value={stats.soon ?? 0} />
        <Stat label="Spare cost" value={money(stats.spare_cost)} />
      </div>
      {stats.not_in_master > 0 && (
        <p className="rounded-lg border border-amber-300 bg-amber-50 p-2 text-sm text-amber-800">
          {stats.not_in_master} row(s) have a machine that is not in the master. They are shown as written.
        </p>
      )}

      <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
        <input className={inputClass} aria-label="Search" placeholder="Search machine, part, user, spare..." value={filters.search} onChange={(e) => filter({ search: e.target.value })} />
        <select className={inputClass} aria-label="Department" value={filters.department} onChange={(e) => filter({ department: e.target.value })}>
          <option value="all">All departments</option>
          {departments.map((d) => <option key={d}>{d}</option>)}
        </select>
        <select className={inputClass} aria-label="Asset life" value={filters.life} onChange={(e) => filter({ life: e.target.value })}>
          <option value="all">All asset life</option>
          <option value="expired">Expired</option>
          <option value="soon">Ends within 90 days</option>
          <option value="ok">Within life</option>
        </select>
      </div>

      <Table
        headers={[...HEADERS, ""]}
        empty="No rows found."
        rows={data.data.map((r) => ({
          key: r.id,
          cells: [
            r.division || "—", r.department || "—",
            <div className="min-w-[10rem]">{r.machine_name}{!r.in_master && <span className="ml-1 rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-semibold text-amber-700">Not in master</span>}</div>,
            r.machine_area || "—", r.part_name || "—", dmy(r.installation_date),
            <span className="whitespace-nowrap">{r.running_hours || "—"}</span>,
            r.user_name || "—", r.breakdown_time || "—", r.spare_name || "—", r.spare_cost === null ? "—" : money(r.spare_cost),
            r.asset_life_years ?? "—",
            r.asset_life_left ? <span className={`whitespace-nowrap rounded px-2 py-0.5 ${LIFE[r.life_status] || ""}`}>{r.asset_life_left}</span> : "—",
            r.pm_schedule || "—", r.work_description || "—", dmy(r.work_date),
            canModify && (
              <div className="flex gap-3 whitespace-nowrap">
                <button type="button" className="text-blue-600 hover:underline" onClick={() => setForm({ ...r, equipment_master_id: "" })}>Edit</button>
                {manager && <button type="button" aria-label="Delete" className="text-red-600" onClick={() => remove(r)}><Trash2 className="h-4 w-4" /></button>}
              </div>
            ),
          ],
        }))}
      />
      <Pager page={filters.page} total={data.total} pageSize={data.pageSize} onPage={(page) => setFilters((f) => ({ ...f, page }))} />
      <p className="text-xs text-gray-400">Running Hours and Asset Life Left are worked out from the installation date and asset life (years), so they stay up to date.</p>

      {form && (
        <Modal title={form.id ? "Edit part" : "Add part"} onClose={() => setForm(null)}>
          <form className="space-y-3" onSubmit={save}>
            <div>
              <span className="mb-1 block text-sm font-medium text-gray-700">
                {form.id ? `Machine (now: ${form.machine_name}${form.division ? `, ${form.division}` : ""}). Pick to change` : "Machine * (from master)"}
              </span>
              <MachineSelect machines={machines} required={!form.id} value={form.equipment_master_id} onChange={pickMachine} />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Division"><input readOnly className={`${inputClass} bg-gray-50`} value={form.division || ""} /></Field>
              <Field label="Dept."><input {...bind("department")} /></Field>
              <Field label="Machine area"><input {...bind("machine_area")} /></Field>
              <Field label="Part / equipment name"><input {...bind("part_name")} /></Field>
              <Field label="Installation date"><input type="date" max={localDate()} {...bind("installation_date")} /></Field>
              <Field label="Asset life (years)"><input type="number" step="any" min="0" {...bind("asset_life_years")} /></Field>
              <Field label="User"><input {...bind("user_name")} /></Field>
              <Field label="Breakdown time"><input placeholder="e.g. 4 Hrs" {...bind("breakdown_time")} /></Field>
              <Field label="Changed spare name/make"><input {...bind("spare_name")} /></Field>
              <Field label="Spare cost (Rs.)"><input type="number" step="any" min="0" {...bind("spare_cost")} /></Field>
              <Field label="PM schedule"><input placeholder="e.g. Every week" {...bind("pm_schedule")} /></Field>
              <Field label="Work date"><input type="date" {...bind("work_date")} /></Field>
            </div>
            <Field label="Work description"><textarea rows="2" {...bind("work_description")} /></Field>
            <button type="submit" className={`${primaryButton} w-full`} disabled={saving}>{saving ? "Saving..." : "Save"}</button>
          </form>
        </Modal>
      )}

      {importing && (
        <Modal title="Import from Excel" onClose={() => !importing.busy && setImporting(null)}>
          <div className="space-y-3 text-sm">
            <p>Sheets read: {importing.sheets.map((s) => `${s.name} (${s.rows})`).join(", ")}. Rows repeated on several sheets are counted once.</p>
            <ul className="space-y-1 rounded-lg bg-gray-50 p-3">
              <li><b>{importing.check.new_rows}</b> new rows will be added</li>
              <li><b>{importing.check.already_present}</b> already in the register (skipped)</li>
              <li><b>{importing.check.in_master}</b> rows matched a master machine (name and division taken from the master)</li>
              <li><b>{importing.check.not_in_master}</b> rows are for machines not in the master (kept as written)</li>
              {importing.check.no_machine_name > 0 && <li>{importing.check.no_machine_name} rows without a machine name are skipped</li>}
              {importing.check.outside_access > 0 && <li>{importing.check.outside_access} rows are outside your division or department and are skipped</li>}
            </ul>
            {importing.check.unmatched.length > 0 && (
              <details>
                <summary className="cursor-pointer text-blue-700">Machines not in master ({importing.check.unmatched.length})</summary>
                <ul className="mt-1 max-h-40 overflow-y-auto text-xs text-gray-600">
                  {importing.check.unmatched.map((u) => <li key={`${u.machine_name}|${u.division}`}>{u.machine_name} · {u.division || "no division"} · {u.rows} row(s)</li>)}
                </ul>
              </details>
            )}
            <button type="button" className={`${primaryButton} w-full`} disabled={importing.busy || !importing.check.new_rows} onClick={runImport}>
              {importing.busy ? "Importing..." : importing.check.new_rows ? `Import ${importing.check.new_rows} rows` : "Nothing new to import"}
            </button>
          </div>
        </Modal>
      )}
    </div>
  );
}
