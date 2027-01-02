import React, { useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { getDashboard } from "../../redux/api/equipmentOpsApi";
import { Pager, Table, PageHeader } from "./shared";
import { shortDate } from "./machineUi";
import EquipmentRegister from "./EquipmentRegister";
import EquipmentHistory from "../admin/EquipmentHistory";

const TABS = [
  { key: "register", label: "Division Register" },
  { key: "machines", label: "Machine History" },
];

/** Equipment History: the division wise part register, plus the existing machine level history. */
export default function EquipmentHistoryTabs() {
  const kpi = useLocation().state?.maintenanceKpi;
  const tabs = kpi ? [...TABS, { key: "tasks", label: "Maintenance Tasks" }] : TABS;
  const [tab, setTab] = useState(kpi ? "tasks" : "register");
  return (
    <div className="space-y-4">
      <div className="flex gap-1 border-b border-gray-200" role="tablist">
        {tabs.map((t) => (
          <button
            key={t.key} type="button" role="tab" aria-selected={tab === t.key} onClick={() => setTab(t.key)}
            className={`-mb-px border-b-2 px-4 py-2 text-sm font-semibold ${tab === t.key ? "border-blue-600 text-blue-700" : "border-transparent text-gray-500 hover:text-gray-700"}`}
          >
            {t.label}
          </button>
        ))}
      </div>
      {tab === "tasks" ? <TaskHistory filters={kpi} /> : tab === "register" ? <EquipmentRegister /> : <EquipmentHistory />}
    </div>
  );
}

function TaskHistory({ filters }) {
  const [page, setPage] = useState(1);
  const [rows, setRows] = useState(null);
  const [error, setError] = useState("");
  React.useEffect(() => {
    let active = true;
    getDashboard({ period: filters.period, division: filters.division, detail: "total" })
      .then((data) => active && setRows(data.rows))
      .catch((e) => active && setError(e.message));
    return () => { active = false; };
  }, [filters]);

  if (!rows) return <p>{error || "Loading tasks..."}</p>;
  return <>
    <PageHeader title={`Maintenance Tasks (${rows.length})`}
      subtitle={`${filters.division === "all" ? "All divisions" : filters.division} · ${shortDate(filters.from)} to ${shortDate(filters.to)}`} />
    <Table headers={["Machine", "Task", "Assigned to", "Due", "Completed", "Status"]}
      empty="No matching tasks in this period."
      rows={rows.slice((page - 1) * 50, page * 50).map((r) => ({
        key: r.id,
        cells: [<Link className="text-blue-600 hover:underline" to={`/maintenance/machines/${r.machine_id}`}>{r.machine}</Link>,
          r.task_description, r.name || "—", shortDate(r.due), shortDate(r.done), <span className="capitalize">{r.state}</span>],
      }))} />
    <Pager page={page} total={rows.length} pageSize={50} onPage={setPage} />
  </>;
}
