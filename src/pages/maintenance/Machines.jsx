import React, { useEffect, useState } from "react";
import { Link, useLocation, useSearchParams } from "react-router-dom";
import toast from "react-hot-toast";
import { FileText, Plus } from "lucide-react";
import * as api from "../../redux/api/equipmentOpsApi";
import EquipmentMasterModal from "../../components/modals/EquipmentMasterModal";
import { PageHeader, Pager, Table, distinct, inputClass, isManager, primaryButton, sameText } from "./shared";
import { MachinePhoto, Pill, shortDate, statusTone } from "./machineUi";

const PAGE = 50;

export default function Machines() {
  const { state } = useLocation();
  const [params] = useSearchParams();
  const division = params.get("division") || "all";
  const [machines, setMachines] = useState(null);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [department, setDepartment] = useState("all");
  const [status, setStatus] = useState("all");
  const [page, setPage] = useState(1);
  const [adding, setAdding] = useState(false);

  const load = () => api.getMachineList().then((r) => setMachines(r.data)).catch((e) => { setError(e.message); toast.error(e.message); });
  useEffect(() => { load(); }, []);
  useEffect(() => { setPage(1); }, [search, department, status, division]);

  const q = search.trim().toLowerCase();
  const shown = (machines || []).filter((m) =>
    (division === "all" || sameText(m.division, division)) &&
    (department === "all" || sameText(m.department, department)) &&
    (status === "all" || m.status === status) &&
    (!q || [m.equipment_name, m.equipment_id, m.division, ...m.parts].join(" ").toLowerCase().includes(q)));

  return (
    <div className="space-y-4">
      <PageHeader title="Machines" subtitle={division === "all" ? "Equipment master list" : division}>
        {division !== "all" && <Link className="text-blue-600" state={state} to="/maintenance/machines">All divisions</Link>}
        {isManager() && <button type="button" className={primaryButton} onClick={() => setAdding(true)}><Plus className="h-4 w-4" />Add machine</button>}
      </PageHeader>

      <div className="grid gap-2 sm:grid-cols-[1fr_14rem_12rem]">
        <input className={inputClass} placeholder="Search machines, parts..." aria-label="Search" value={search} onChange={(e) => setSearch(e.target.value)} />
        <select className={inputClass} aria-label="Department" value={department} onChange={(e) => setDepartment(e.target.value)}>
          <option value="all">All departments</option>
          {distinct(machines || [], "department").map((d) => <option key={d}>{d}</option>)}
        </select>
        <select className={inputClass} aria-label="Status" value={status} onChange={(e) => setStatus(e.target.value)}>
          <option value="all">All status</option>
          {distinct(machines || [], "status").map((s) => <option key={s}>{s}</option>)}
        </select>
      </div>

      <Table
        headers={["Action", "Image", "Machine name", "Department", "Part names", "Status", "Task assignment", "Next maintenance", "Repair count", "Health"]}
        empty={error || (machines ? "No machines found." : "Loading machines...")}
        rows={shown.slice((page - 1) * PAGE, page * PAGE).map((m) => ({
          key: m.id,
          cells: [
            <Link to={`/maintenance/machines/${m.id}`} aria-label={`Open ${m.equipment_name}`} title="Open machine" className="inline-block rounded p-1 text-blue-600 hover:bg-blue-50"><FileText className="h-5 w-5" /></Link>,
            <MachinePhoto url={m.image_url} name={m.equipment_name} />,
            <><p className="font-semibold">{m.equipment_name}</p><p className="text-xs text-gray-500">{m.equipment_id}</p></>,
            <><p>{m.department || "—"}</p><p className="text-xs text-gray-400">{m.division}</p></>,
            <div className="flex max-w-xs flex-wrap gap-1">
              {m.parts.slice(0, 6).map((p) => <Pill key={p} tone="blue">{p}</Pill>)}
              {m.parts.length > 6 && <Pill>+{m.parts.length - 6}</Pill>}
              {!m.parts.length && "—"}
            </div>,
            <Pill tone={statusTone(m.status)}>{m.status || "—"}</Pill>,
            <Pill tone={m.assigned ? "green" : "gray"}>{m.assigned ? "Assigned" : "Unassigned"}</Pill>,
            <><p className="whitespace-nowrap">{shortDate(m.next_due)}</p><p className="whitespace-nowrap text-xs text-gray-400">Last: {shortDate(m.last_done)}</p></>,
            m.repair_count,
            m.score === null ? <span className="text-gray-400">No data</span> : <Pill tone={m.score >= 70 ? "green" : m.score >= 50 ? "amber" : "red"}>{m.score}%</Pill>,
          ],
        }))}
      />
      <Pager page={page} total={shown.length} pageSize={PAGE} onPage={setPage} />

      {adding && <EquipmentMasterModal isOpen onClose={() => { setAdding(false); load(); }} onSuccess={load} />}
    </div>
  );
}
