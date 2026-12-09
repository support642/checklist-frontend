import React, { useEffect, useState } from "react";
import toast from "react-hot-toast";
import * as api from "../../redux/api/equipmentOpsApi";
import { DivisionTabs, PageHeader, Stat, Table, distinct, inputClass, sameText } from "./shared";

const BANDS = { Healthy: "bg-green-100 text-green-700", Moderate: "bg-amber-100 text-amber-700", "High Risk": "bg-red-100 text-red-700", "No data": "bg-gray-100 text-gray-500" };

export default function MachineHealth() {
  const [machines, setMachines] = useState([]);
  const [band, setBand] = useState("all");
  const [division, setDivision] = useState("all");

  useEffect(() => { api.getHealth().then((r) => setMachines(r.data)).catch((e) => toast.error(e.message)); }, []);

  const inDivision = machines.filter((m) => division === "all" || sameText(m.division, division));
  const shown = inDivision.filter((m) => band === "all" || m.band === band);

  return (
    <div className="space-y-4">
      <PageHeader title="Machine Health" subtitle="Rule based indicator from breakdowns, overdue tasks, temperature and runtime. Not a prediction.">
        <select className={inputClass} aria-label="Health band" value={band} onChange={(e) => setBand(e.target.value)}>
          <option value="all">All machines</option>
          {Object.keys(BANDS).map((b) => <option key={b}>{b}</option>)}
        </select>
      </PageHeader>

      <DivisionTabs divisions={distinct(machines.map((m) => ({ d: m.division })), "d")} value={division} onChange={setDivision} />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {Object.keys(BANDS).map((b) => <Stat key={b} label={b} value={inDivision.filter((m) => m.band === b).length} />)}
      </div>

      <Table
        headers={["Machine", "Division / Department", "Criticality", "Parts past life", "Score", "Health", "Alerts"]}
        empty="No machines found."
        rows={shown.map((m) => ({
          key: m.id,
          cells: [
            `${m.equipment_name} (${m.equipment_id})`,
            [m.division, m.department].filter(Boolean).join(" / ") || "—",
            m.criticality || "—",
            m.expired_parts ? <span className="font-semibold text-red-700">{m.expired_parts}</span> : "—",
            m.score ?? "—",
            <span className={`whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-semibold ${BANDS[m.band]}`}>{m.band}</span>,
            m.alerts.length ? m.alerts.map((a) => <p key={a}>{a}</p>) : "—",
          ],
        }))}
      />
    </div>
  );
}
