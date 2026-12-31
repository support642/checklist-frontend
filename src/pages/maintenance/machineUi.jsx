import React from "react";
import { Wrench } from "lucide-react";

export const COLORS = ["#0284c7", "#f59e0b", "#10b981", "#60a5fa", "#8b5cf6", "#ef4444", "#14b8a6", "#ec4899"];

/** "2026-12-29" -> "29 Dec 2026". */
export const shortDate = (v) => {
  if (!v) return "—";
  const d = new Date(String(v).length === 10 ? `${v}T00:00:00` : v);
  return d.toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" });
};

export const Card = ({ title, note, children }) => (
  <section className="rounded-xl border border-gray-100 bg-white p-4 shadow-sm">
    <div className="mb-3 flex items-center justify-between gap-2">
      <h2 className="font-bold text-gray-800">{title}</h2>
      {note && <span className="rounded-full bg-red-100 px-2 py-0.5 text-xs font-semibold text-red-700">{note}</span>}
    </div>
    {children}
  </section>
);

export const Empty = ({ children }) => <p className="py-10 text-center text-sm text-gray-400">{children}</p>;

export const MachinePhoto = ({ url, name, className = "h-14 w-14" }) => (url
  ? <img src={url} alt={name} loading="lazy" className={`${className} rounded-lg object-cover`} />
  : <span className={`${className} flex items-center justify-center rounded-lg bg-gray-100 text-gray-300`}><Wrench className="h-5 w-5" /></span>);

const PILLS = {
  green: "bg-green-100 text-green-700", amber: "bg-amber-100 text-amber-700", red: "bg-red-100 text-red-700",
  blue: "bg-blue-100 text-blue-700", gray: "bg-gray-100 text-gray-500",
};
export const Pill = ({ tone = "gray", children }) => (
  <span className={`whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-semibold ${PILLS[tone]}`}>{children}</span>
);
export const statusTone = (s) => ({ Running: "green", Completed: "green", Approved: "green", "Under Maintenance": "blue", Scheduled: "blue", "Under Repair": "amber", Pending: "amber", Stopped: "red", Overdue: "red" }[s] || "gray");
