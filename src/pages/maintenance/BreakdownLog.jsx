import React, { useCallback, useEffect, useState } from "react";
import toast from "react-hot-toast";
import { Plus } from "lucide-react";
import * as api from "../../redux/api/equipmentOpsApi";
import { hasModifyAccess } from "../../utils/permissionUtils";
import { DivisionTabs, Field, MachineSelect, Modal, PageHeader, Pager, Stat, Table, distinct, formatDateTime, inputClass, localDate, localDateTime, money, primaryButton, sameText } from "./shared";

const FAILURE_TYPES = ["Electrical", "Mechanical", "Software", "Operator Error", "Hydraulic", "Pneumatic", "Other"];
const SEVERITIES = ["Critical", "Major", "Minor"];
const STATUSES = ["Open", "In Progress", "Resolved", "Closed"];
const isClosed = (status) => status === "Resolved" || status === "Closed";

/** Part, spare and work details, same as the columns of the machine report. */
const WorkFields = ({ state, setter, bind, parts }) => (
  <div className="space-y-3 rounded-lg border border-gray-100 bg-gray-50 p-3">
    <p className="text-xs font-semibold uppercase text-gray-500">Part and spare (optional)</p>
    <div className="grid grid-cols-2 gap-3">
      <Field label="Part / equipment">
        <input list="breakdown-parts" {...bind(setter, state, "part_name")} />
        <datalist id="breakdown-parts">{parts.map((p) => <option key={p} value={p} />)}</datalist>
      </Field>
      <Field label="Changed spare name/make"><input {...bind(setter, state, "spare_name")} /></Field>
      <Field label="Spare cost (Rs.)"><input type="number" step="any" min="0" {...bind(setter, state, "spare_cost")} /></Field>
      <Field label="Work date"><input type="date" max={localDate()} {...bind(setter, state, "work_date")} /></Field>
    </div>
    <Field label="Work description"><textarea rows="2" {...bind(setter, state, "work_description")} /></Field>
  </div>
);

export default function BreakdownLog() {
  const canModify = hasModifyAccess("breakdown_log");
  const [machines, setMachines] = useState([]);
  const [list, setList] = useState({ data: [], total: 0, pageSize: 50, stats: {} });
  const [filters, setFilters] = useState({ division: "all", machine: "all", status: "all", page: 1 });
  const [parts, setParts] = useState([]);
  const [report, setReport] = useState(null);
  const [update, setUpdate] = useState(null);
  const [repair, setRepair] = useState(null);
  const [assignees, setAssignees] = useState([]);
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    try {
      setList(await api.getBreakdowns(filters));
    } catch (e) {
      toast.error(e.message);
    }
  }, [filters]);
  useEffect(() => { load(); }, [load]);
  useEffect(() => { api.getMachines().then((r) => setMachines(r.data)).catch((e) => toast.error(e.message)); }, []);

  // Part names of the chosen machine come from the division register.
  const machineKey = report?.equipment_master_id || update?.equipment_master_id;
  useEffect(() => {
    const m = machines.find((x) => String(x.id) === String(machineKey));
    if (!m) return setParts([]);
    api.getRegister({ machine: m.equipment_name.trim(), division: (m.machine_division || "").trim(), all: "1" })
      .then((r) => setParts([...new Set(r.data.map((x) => x.part_name).filter(Boolean))]))
      .catch(() => setParts([]));
  }, [machineKey, machines]);

  const filter = (patch) => setFilters((f) => ({ ...f, page: 1, ...patch }));
  const bind = (setter, state, key) => ({ className: inputClass, value: state[key] ?? "", onChange: (e) => setter({ ...state, [key]: e.target.value }) });

  const submit = async (event, action, message, close) => {
    event.preventDefault();
    setSaving(true);
    try {
      await action();
      toast.success(message);
      close();
      load();
    } catch (e) {
      toast.error(e.message);
    } finally {
      setSaving(false);
    }
  };

  const openRepair = async (b) => {
    setRepair({ id: b.id, assigned_person: "", issue_description: b.root_cause || `${b.failure_type} breakdown of ${b.equipment_name}` });
    try {
      if (!assignees.length) setAssignees((await api.getAssignees()).data);
    } catch (e) {
      toast.error(e.message);
    }
  };

  const { stats } = list;

  return (
    <div className="space-y-4">
      <PageHeader title="Breakdown Log" subtitle="Failures and downtime">
        {canModify && (
          <button
            type="button" className={primaryButton}
            onClick={() => setReport({ equipment_master_id: "", failed_at: localDateTime(), failure_type: "", severity: "", technician: "", root_cause: "", part_name: "", spare_name: "", spare_cost: "", work_description: "", work_date: "" })}
          >
            <Plus className="h-4 w-4" /> Report breakdown
          </button>
        )}
      </PageHeader>

      <DivisionTabs divisions={distinct(machines, "machine_division")} value={filters.division} onChange={(division) => filter({ division, machine: "all" })} />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Open" value={stats.open ?? 0} />
        <Stat label="Total events" value={stats.events ?? 0} />
        <Stat label="Downtime" value={`${stats.downtime_hours ?? 0} h`} note="All time" />
        <Stat label="Production loss" value={money(stats.production_loss)} note="Machines with a cost per hour" />
      </div>

      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
        <MachineSelect machines={machines.filter((m) => filters.division === "all" || sameText(m.machine_division, filters.division))} allLabel="All machines" value={filters.machine} onChange={(machine) => filter({ machine })} />
        <select className={`${inputClass} self-end`} aria-label="Status" value={filters.status} onChange={(e) => filter({ status: e.target.value })}>
          <option value="all">All statuses</option>
          {STATUSES.map((s) => <option key={s}>{s}</option>)}
        </select>
      </div>

      <Table
        headers={["Failed at", "Division", "Machine", "Type", "Severity", "Downtime (h)", "Technician", "Spare / work", "Status", "Repair ticket", ""]}
        empty="No breakdowns found."
        rows={list.data.map((b) => ({
          key: b.id,
          cells: [
            formatDateTime(b.failed_at),
            b.machine_division || "—",
            <div><p className="font-medium">{b.equipment_name}{b.part_name && <span className="font-normal text-gray-500"> · {b.part_name}</span>}</p><p className="max-w-xs text-xs text-gray-500">{b.root_cause}</p></div>,
            b.failure_type,
            <span className={b.severity === "Critical" ? "font-semibold text-red-700" : ""}>{b.severity}</span>,
            b.downtime_hours, b.technician || "—",
            b.spare_name || b.spare_cost !== null || b.work_description
              ? <div className="max-w-xs text-xs"><p>{b.spare_name || "—"}{b.spare_cost !== null && ` · ${money(b.spare_cost)}`}</p><p className="text-gray-500">{b.work_description}{b.work_date && ` (${b.work_date})`}</p></div> : "—",
            b.status,
            b.repair_task_id ? `#${b.repair_task_id} · ${b.repair_status || ""}`
              : canModify ? <button type="button" className="text-blue-600 hover:underline" onClick={() => openRepair(b)}>Create</button> : "—",
            canModify && (
              <button
                type="button" className="text-blue-600 hover:underline"
                onClick={() => setUpdate({ ...b, restored_at: localDateTime(b.restored_at || new Date()), root_cause: b.root_cause || "", action_taken: b.action_taken || "", technician: b.technician || "", part_name: b.part_name || "", spare_name: b.spare_name || "", spare_cost: b.spare_cost ?? "", work_description: b.work_description || "", work_date: b.work_date || "" })}
              >
                Update
              </button>
            ),
          ],
        }))}
      />
      <Pager page={filters.page} total={list.total} pageSize={list.pageSize} onPage={(page) => setFilters((f) => ({ ...f, page }))} />

      {report && (
        <Modal title="Report breakdown" onClose={() => setReport(null)}>
          <form
            className="space-y-3"
            onSubmit={(e) => submit(e, () => api.createBreakdown({ ...report, failed_at: new Date(report.failed_at).toISOString() }), "Breakdown reported.", () => setReport(null))}
          >
            <MachineSelect machines={machines} required value={report.equipment_master_id} onChange={(v) => setReport({ ...report, equipment_master_id: v })} />
            <Field label="Failure time *"><input type="datetime-local" required max={localDateTime()} {...bind(setReport, report, "failed_at")} /></Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Failure type *">
                <select required {...bind(setReport, report, "failure_type")}><option value="">Select...</option>{FAILURE_TYPES.map((t) => <option key={t}>{t}</option>)}</select>
              </Field>
              <Field label="Severity *">
                <select required {...bind(setReport, report, "severity")}><option value="">Select...</option>{SEVERITIES.map((t) => <option key={t}>{t}</option>)}</select>
              </Field>
            </div>
            <Field label="Technician"><input {...bind(setReport, report, "technician")} /></Field>
            <Field label="What happened"><textarea rows="3" {...bind(setReport, report, "root_cause")} /></Field>
            <WorkFields state={report} setter={setReport} bind={bind} parts={parts} />
            <button type="submit" className={`${primaryButton} w-full`} disabled={saving}>{saving ? "Saving..." : "Save"}</button>
          </form>
        </Modal>
      )}

      {update && (
        <Modal title={`Update: ${update.equipment_name}`} onClose={() => setUpdate(null)}>
          <form
            className="space-y-3"
            onSubmit={(e) => submit(e, () => api.updateBreakdown(update.id, {
              status: update.status, root_cause: update.root_cause, action_taken: update.action_taken, technician: update.technician,
              part_name: update.part_name, spare_name: update.spare_name, spare_cost: update.spare_cost, work_description: update.work_description, work_date: update.work_date,
              restored_at: isClosed(update.status) ? new Date(update.restored_at).toISOString() : undefined,
            }), "Breakdown updated.", () => setUpdate(null))}
          >
            <Field label="Status"><select {...bind(setUpdate, update, "status")}>{STATUSES.map((s) => <option key={s}>{s}</option>)}</select></Field>
            {isClosed(update.status) && (
              <Field label="Machine restored at *"><input type="datetime-local" required max={localDateTime()} {...bind(setUpdate, update, "restored_at")} /></Field>
            )}
            <Field label={`Root cause${isClosed(update.status) ? " *" : ""}`}><textarea rows="2" required={isClosed(update.status)} {...bind(setUpdate, update, "root_cause")} /></Field>
            <Field label="Action taken"><textarea rows="2" {...bind(setUpdate, update, "action_taken")} /></Field>
            <Field label="Technician"><input {...bind(setUpdate, update, "technician")} /></Field>
            <WorkFields state={update} setter={setUpdate} bind={bind} parts={parts} />
            <button type="submit" className={`${primaryButton} w-full`} disabled={saving}>{saving ? "Saving..." : "Save"}</button>
          </form>
        </Modal>
      )}

      {repair && (
        <Modal title="Create repair ticket" onClose={() => setRepair(null)}>
          <form className="space-y-3" onSubmit={(e) => submit(e, () => api.createRepair(repair.id, repair), "Repair ticket created.", () => setRepair(null))}>
            <p className="text-sm text-gray-500">The assigned person is notified, same as with the repair request form.</p>
            <Field label="Assign to *">
              <input list="repair-assignees" required {...bind(setRepair, repair, "assigned_person")} />
              <datalist id="repair-assignees">{assignees.map((a) => <option key={a} value={a} />)}</datalist>
            </Field>
            <Field label="Issue *"><textarea rows="3" required {...bind(setRepair, repair, "issue_description")} /></Field>
            <button type="submit" className={`${primaryButton} w-full`} disabled={saving}>{saving ? "Creating..." : "Create ticket"}</button>
          </form>
        </Modal>
      )}
    </div>
  );
}
