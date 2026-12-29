import React, { useCallback, useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import toast from "react-hot-toast";
import { ArrowLeft, Download, Pencil, Trash2, Upload } from "lucide-react";
import { Bar, BarChart, CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import * as api from "../../redux/api/equipmentOpsApi";
import { hasModifyAccess } from "../../utils/permissionUtils";
import { Field, Modal, Stat, Table, formatDateTime, inputClass, isManager, localDate, money, orNA, plainButton, primaryButton } from "./shared";
import { Card, Empty, MachinePhoto, Pill, shortDate, statusTone } from "./machineUi";

const TABS = ["Overview", "Maintenance", "Repair History", "Purchases & Assets", "Documents", "Analytics"];
const EDIT_FIELDS = [
  ["serial_no", "Serial number"], ["model", "Model"], ["manufacturer", "Manufacturer"], ["machine_area", "Location"],
  ["purchase_date", "Purchase date", "date"], ["installation_date", "Installation date", "date"],
  ["purchase_price", "Purchase price (₹)", "number"], ["vendor", "Vendor"], ["warranty_until", "Warranty until", "date"],
];

const Row = ({ label, value }) => (
  <div className="flex justify-between gap-4 py-1.5 text-sm">
    <dt className="text-gray-500">{label}</dt>
    <dd className="text-right font-semibold text-gray-900">{value || value === 0 ? value : "—"}</dd>
  </div>
);

const years = (date) => (date ? `${Math.max(0, (Date.now() - new Date(date)) / 31557600000).toFixed(1)} years` : null);
const sizeLabel = (bytes) => (bytes >= 1048576 ? `${(bytes / 1048576).toFixed(1)} MB` : `${Math.ceil(bytes / 1024)} KB`);

export default function MachineDetail() {
  const { id } = useParams();
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [tab, setTab] = useState(TABS[0]);
  const [edit, setEdit] = useState(null);
  const [purchase, setPurchase] = useState(null);
  const [busy, setBusy] = useState(false);
  const canModify = hasModifyAccess("equipment_history");
  const canManage = canModify && isManager();

  const load = useCallback(() => api.getMachineDetail(id).then(setData).catch((e) => { setError(e.message); toast.error(e.message); }), [id]);
  useEffect(() => { setData(null); setError(""); load(); }, [load]);

  const run = async (action, done) => {
    setBusy(true);
    try {
      await action();
      toast.success(done);
      await load();
      return true;
    } catch (e) {
      toast.error(e.message);
      return false;
    } finally {
      setBusy(false);
    }
  };

  const pick = (label, accept, send) => (
    <label className={`${primaryButton} cursor-pointer ${busy ? "pointer-events-none opacity-50" : ""}`}>
      <Upload className="h-4 w-4" />{label}
      <input type="file" accept={accept} className="sr-only" disabled={busy}
        onChange={(e) => { const file = e.target.files[0]; e.target.value = ""; if (file) run(() => send(file), "Uploaded."); }} />
    </label>
  );

  if (!data) return <Empty>{error || "Loading machine..."}</Empty>;
  const { machine: m, health, schedule, costs, analytics } = data;
  const total = (costs.purchase_price || 0) + costs.store + costs.repair + costs.spare;
  const ratio = costs.purchase_price ? (costs.repair / costs.purchase_price) * 100 : null;

  const startEdit = () => setEdit({
    ...Object.fromEntries(EDIT_FIELDS.map(([k]) => [k, m[k] ?? ""])),
    status: m.status || "Running", specifications: m.specifications || "",
  });
  const saveEdit = async (e) => {
    e.preventDefault();
    if (await run(() => api.updateMachine(id, edit), "Machine updated.")) setEdit(null);
  };
  const savePurchase = async (e) => {
    e.preventDefault();
    if (await run(() => api.addPurchase(id, purchase), "Purchase added.")) setPurchase(null);
  };
  const remove = (action, what) => window.confirm(`Remove ${what}?`) && run(action, "Removed.");
  const trash = (onClick, label) => (
    <button type="button" aria-label={label} title={label} disabled={busy} onClick={onClick} className="rounded p-1 text-red-600 hover:bg-red-50"><Trash2 className="h-4 w-4" /></button>
  );

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <Link to="/maintenance/machines" className="inline-flex items-center gap-1 text-sm font-semibold text-blue-600"><ArrowLeft className="h-4 w-4" />Back to Machines</Link>
        <h1 className="text-xl font-bold text-gray-900">{m.equipment_name}</h1>
        <span className="text-sm text-gray-400">{m.equipment_id}</span>
        <div className="ml-auto flex items-center gap-2">
          <Pill tone={statusTone(m.status)}>{m.status || "—"}</Pill>
          {canManage && <button type="button" className={plainButton} onClick={startEdit}><Pencil className="h-4 w-4" />Edit</button>}
        </div>
      </div>

      <div className="flex gap-1 overflow-x-auto overflow-y-hidden border-b border-gray-200" role="tablist">
        {TABS.map((t) => (
          <button key={t} type="button" role="tab" aria-selected={tab === t} onClick={() => setTab(t)}
            className={`-mb-px whitespace-nowrap border-b-2 px-4 py-2 text-sm font-semibold ${tab === t ? "border-blue-600 text-blue-700" : "border-transparent text-gray-500 hover:text-gray-700"}`}>
            {t}
          </button>
        ))}
      </div>

      {tab === "Overview" && (
        <>
          <div className="grid gap-4 lg:grid-cols-3">
            <Card title="Machine Information">
              <div className="mb-2 flex items-center gap-3">
                <MachinePhoto url={m.image_url} name={m.equipment_name} className="h-20 w-20" />
                {canManage && pick("Photo", "image/png,image/jpeg,image/webp", (f) => api.uploadMachineImage(id, f))}
              </div>
              <dl>
                <Row label="Serial number" value={m.serial_no} />
                <Row label="Model" value={m.model} />
                <Row label="Manufacturer" value={m.manufacturer} />
                <Row label="Division" value={m.machine_division} />
                <Row label="Department" value={m.machine_department} />
                <Row label="Location" value={m.machine_area} />
              </dl>
            </Card>
            <Card title="Purchase Details">
              <dl>
                <Row label="Purchase date" value={m.purchase_date && shortDate(m.purchase_date)} />
                <Row label="Purchase price" value={costs.purchase_price !== null && money(costs.purchase_price)} />
                <Row label="Vendor" value={m.vendor} />
                <Row label="Warranty until" value={m.warranty_until && shortDate(m.warranty_until)} />
                <Row label="Installation date" value={m.installation_date && shortDate(m.installation_date)} />
                <Row label="Asset age" value={years(m.purchase_date || m.installation_date)} />
              </dl>
            </Card>
            <Card title="Health & Maintenance">
              <dl>
                <Row label="Health score" value={health.score === null ? "No data" : `${health.score}%`} />
                <Row label="Last maintenance" value={schedule.last_done && shortDate(schedule.last_done)} />
                <Row label="Next maintenance" value={schedule.next_due && shortDate(schedule.next_due)} />
                <Row label="Schedule" value={schedule.frequencies} />
                <Row label="Total repairs" value={data.repairs.length} />
                <Row label="Total repair cost" value={money(costs.repair)} />
              </dl>
              {health.alerts.map((a) => <p key={a} className="mt-1 text-xs text-red-600">{a}</p>)}
            </Card>
          </div>
          <Card title="Specifications">
            {m.specifications ? <p className="whitespace-pre-line text-sm text-gray-700">{m.specifications}</p> : <Empty>No specifications added. Use Edit to add them.</Empty>}
          </Card>
          <Card title="Latest Temperature Readings">
            {data.temperatures.length ? (
              <div className="h-56">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={data.temperatures}>
                    <CartesianGrid strokeDasharray="3 3" />
                    <XAxis dataKey="date" tickFormatter={shortDate} tick={{ fontSize: 11 }} />
                    <YAxis unit="°" tick={{ fontSize: 11 }} />
                    <Tooltip labelFormatter={shortDate} />
                    <Line dataKey="temperature" name="Temperature °C" stroke="#0284c7" strokeWidth={2} />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            ) : <Empty>No temperature entered in the Daily Machine Log.</Empty>}
          </Card>
        </>
      )}

      {tab === "Maintenance" && (
        <>
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-bold">Maintenance Schedule</h2>
            <Link to="/dashboard/assign-task" className={primaryButton}>Schedule Maintenance</Link>
          </div>
          <div className="max-h-[32rem] overflow-y-auto">
            <Table
              headers={["Task", "Type", "Due date", "Status", "Assigned to"]}
              empty="No maintenance tasks for this machine."
              rows={data.tasks.slice(0, 300).map((t) => ({
                key: t.id,
                cells: [t.task || "—", t.frequency || "—",
                  <>{shortDate(t.due)}{t.done && <p className="text-xs text-green-600">Completed: {shortDate(t.done)}</p>}</>,
                  <Pill tone={statusTone(t.status)}>{t.status}</Pill>, t.assigned_to || "—"],
              }))}
            />
          </div>
          {data.tasks.length > 300 && <p className="text-xs text-gray-400">Showing the latest 300 of {data.tasks.length} tasks.</p>}
          <Card title="Parts of this machine">
            {m.parts.length ? <div className="flex flex-wrap gap-2">{m.parts.map((p) => <Pill key={p} tone="blue">{p}</Pill>)}</div> : <Empty>No parts listed.</Empty>}
          </Card>
        </>
      )}

      {tab === "Repair History" && (
        <>
          <h2 className="font-bold">Repair Tickets</h2>
          <Table
            headers={["Date", "Issue", "Part replaced", "Assigned to", "Vendor", "Bill", "Status"]}
            empty="No repair tickets linked to this machine."
            rows={data.repairs.map((r) => ({
              key: r.id,
              cells: [shortDate(r.created_at), r.issue_description || "—", r.part_replaced || "—", r.assigned_person || "—",
                r.vendor_name || "—", r.bill_amount || "—", <Pill tone={statusTone(r.status)}>{r.status || "—"}</Pill>],
            }))}
          />
          <h2 className="font-bold">Breakdowns</h2>
          <Table
            headers={["Failed at", "Restored at", "Type", "Severity", "Root cause", "Action taken", "Status"]}
            empty="No breakdowns logged."
            rows={data.breakdowns.map((b) => ({
              key: b.id,
              cells: [formatDateTime(b.failed_at), formatDateTime(b.restored_at), b.failure_type, b.severity, b.root_cause || "—", b.action_taken || "—", b.status],
            }))}
          />
        </>
      )}

      {tab === "Purchases & Assets" && (
        <>
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-bold">Cost Summary</h2>
            {canModify && <button type="button" className={primaryButton} onClick={() => setPurchase({ purchase_date: localDate(), quantity: 1, unit_price: "", item_name: "", category: "", vendor: "", po_number: "" })}>New Purchase</button>}
          </div>
          <Table
            headers={["Category", "Amount", "Percentage"]}
            empty="No cost recorded."
            rows={[["Machine purchase", costs.purchase_price || 0], ["Store purchases", costs.store], ["Repair costs", costs.repair], ["Spare costs", costs.spare], ["Total investment", total]]
              .map(([name, value]) => ({ key: name, cells: [name, money(value), total ? `${((value / total) * 100).toFixed(1)}%` : "—"] }))}
          />
          <h2 className="font-bold">Purchases</h2>
          <Table
            headers={["PO number", "Date", "Vendor", "Item", "Category", "Qty × Price", "Total", ""]}
            empty="No purchases added."
            rows={data.purchases.map((p) => ({
              key: p.id,
              cells: [p.po_number || "—", shortDate(p.purchase_date), p.vendor || "—", p.item_name, p.category || "—",
                `${Number(p.quantity)} × ${money(p.unit_price)}`, money(p.quantity * p.unit_price),
                canManage && trash(() => remove(() => api.removePurchase(id, p.id), p.item_name), "Remove purchase")],
            }))}
          />
        </>
      )}

      {tab === "Documents" && (
        <>
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-bold">Documents</h2>
            {canModify && pick("Upload Document", ".pdf,.doc,.docx,.xls,.xlsx,.csv,.txt,.png,.jpg,.jpeg,.webp", (f) => api.addDocument(id, f))}
          </div>
          <Table
            headers={["Name", "Size", "Uploaded by", "Date", "Actions"]}
            empty="No documents uploaded."
            rows={data.documents.map((d) => ({
              key: d.id,
              cells: [d.file_name, sizeLabel(d.file_size), d.uploaded_by, shortDate(d.created_at),
                <div className="flex items-center gap-2">
                  <a href={d.file_url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-blue-600"><Download className="h-4 w-4" />Open</a>
                  {canManage && trash(() => remove(() => api.removeDocument(id, d.id), d.file_name), "Remove document")}
                </div>],
            }))}
          />
        </>
      )}

      {tab === "Analytics" && (
        <>
          <div className="grid gap-4 lg:grid-cols-2">
            <Card title="Yearly Repair Costs">
              {analytics.yearly.length ? (
                <div className="h-56">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={analytics.yearly}>
                      <CartesianGrid strokeDasharray="3 3" vertical={false} />
                      <XAxis dataKey="year" /><YAxis width={70} />
                      <Tooltip formatter={(v) => money(v)} />
                      <Bar dataKey="cost" name="Repair cost" fill="#0284c7" />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              ) : <Empty>No approved repair bills.</Empty>}
            </Card>
            <Card title="Cost Analysis">
              <div className="grid grid-cols-2 gap-3">
                <Stat label="Purchase price" value={costs.purchase_price === null ? "N/A" : money(costs.purchase_price)} />
                <Stat label="Total repair cost" value={money(costs.repair)} />
              </div>
              <div className="mt-3"><Stat label="Repair to purchase ratio" value={ratio === null ? "N/A" : `${ratio.toFixed(1)}%`} /></div>
            </Card>
          </div>
          <Card title="Failure Analysis (last 12 months)">
            <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
              <Stat label="Average repair time" value={orNA(analytics.mttr_hours, " h")} />
              <Stat label="Total downtime" value={`${analytics.downtime_hours} h`} />
              <Stat label="Production loss" value={money(analytics.production_loss)} note={analytics.unpriced_breakdowns ? `${analytics.unpriced_breakdowns} breakdown(s) without hourly cost` : ""} />
              <Stat label="Availability" value={orNA(analytics.availability_percent, "%")} />
            </div>
            <p className="mt-3 text-sm font-semibold text-gray-600">Most common issues (all time)</p>
            {analytics.issues.length
              ? <ol className="list-decimal pl-5 text-sm">{analytics.issues.map((i) => <li key={i.name}>{i.name} ({i.count} times)</li>)}</ol>
              : <p className="text-sm text-gray-400">No breakdowns logged.</p>}
          </Card>
          <Card title="Maintenance Compliance">
            <Row label="Tasks completed or overdue" value={analytics.tasks_due} />
            <Row label="Completed on time" value={analytics.tasks_due ? `${analytics.tasks_on_time} (${((analytics.tasks_on_time / analytics.tasks_due) * 100).toFixed(1)}%)` : "N/A"} />
          </Card>
        </>
      )}

      {edit && (
        <Modal title="Edit machine" onClose={() => setEdit(null)}>
          <form onSubmit={saveEdit} className="space-y-3">
            <Field label="Status">
              <select className={inputClass} value={edit.status} onChange={(e) => setEdit({ ...edit, status: e.target.value })}>
                {[...new Set([edit.status, "Running", "Under Maintenance", "Under Repair", "Stopped"])].map((s) => <option key={s}>{s}</option>)}
              </select>
            </Field>
            {EDIT_FIELDS.map(([key, label, type = "text"]) => (
              <Field key={key} label={label}>
                <input className={inputClass} type={type} min={type === "number" ? 0 : undefined} step={type === "number" ? "any" : undefined} value={edit[key]} onChange={(e) => setEdit({ ...edit, [key]: e.target.value })} />
              </Field>
            ))}
            <Field label="Specifications (one per line)">
              <textarea className={inputClass} rows={4} value={edit.specifications} onChange={(e) => setEdit({ ...edit, specifications: e.target.value })} />
            </Field>
            <button type="submit" className={`${primaryButton} w-full`} disabled={busy}>Save</button>
          </form>
        </Modal>
      )}

      {purchase && (
        <Modal title="New purchase" onClose={() => setPurchase(null)}>
          <form onSubmit={savePurchase} className="space-y-3">
            {[["item_name", "Item name", "text", true], ["category", "Category"], ["quantity", "Quantity", "number", true], ["unit_price", "Unit price (₹)", "number", true],
              ["purchase_date", "Purchase date", "date", true], ["vendor", "Vendor"], ["po_number", "PO number"]].map(([key, label, type = "text", required]) => (
              <Field key={key} label={label}>
                <input className={inputClass} type={type} required={required} min={type === "number" ? 0 : undefined} step={type === "number" ? "any" : undefined} value={purchase[key]} onChange={(e) => setPurchase({ ...purchase, [key]: e.target.value })} />
              </Field>
            ))}
            <button type="submit" className={`${primaryButton} w-full`} disabled={busy}>Save</button>
          </form>
        </Modal>
      )}
    </div>
  );
}
