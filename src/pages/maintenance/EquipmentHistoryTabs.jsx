import React, { useState } from "react";
import EquipmentRegister from "./EquipmentRegister";
import EquipmentHistory from "../admin/EquipmentHistory";

const TABS = [
  { key: "register", label: "Division Register" },
  { key: "machines", label: "Machine History" },
];

/** Equipment History: the division wise part register, plus the existing machine level history. */
export default function EquipmentHistoryTabs() {
  const [tab, setTab] = useState("register");
  return (
    <div className="space-y-4">
      <div className="flex gap-1 border-b border-gray-200" role="tablist">
        {TABS.map((t) => (
          <button
            key={t.key} type="button" role="tab" aria-selected={tab === t.key} onClick={() => setTab(t.key)}
            className={`-mb-px border-b-2 px-4 py-2 text-sm font-semibold ${tab === t.key ? "border-blue-600 text-blue-700" : "border-transparent text-gray-500 hover:text-gray-700"}`}
          >
            {t.label}
          </button>
        ))}
      </div>
      {tab === "register" ? <EquipmentRegister /> : <EquipmentHistory />}
    </div>
  );
}
