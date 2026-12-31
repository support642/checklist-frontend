import { authFetch } from "../../utils/authFetch";

const BASE = `${import.meta.env.VITE_API_BASE_URL || "http://localhost:5050/api"}/equipment-ops`;

const request = async (path, { method = "GET", query, body } = {}) => {
  const params = new URLSearchParams(Object.entries(query || {}).filter(([, v]) => v !== "" && v !== undefined && v !== "all"));
  const response = await authFetch(`${BASE}${path}${params.size ? `?${params}` : ""}`, {
    method,
    body: body instanceof FormData ? body : body ? JSON.stringify(body) : undefined,
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok || !data.success) throw new Error(data.message || data.error || "Request failed.");
  return data;
};

export const getMachines = () => request("/machines");
export const saveLimits = (id, body) => request(`/machines/${id}/limits`, { method: "PUT", body });
export const getLogs = (query) => request("/logs", { query });
export const getLogSummary = (query) => request("/logs/summary", { query });
export const createLog = (body) => request("/logs", { method: "POST", body });
export const updateLog = (id, body) => request(`/logs/${id}`, { method: "PUT", body });
export const getBreakdowns = (query) => request("/breakdowns", { query });
export const getAssignees = () => request("/assignees");
export const createBreakdown = (body) => request("/breakdowns", { method: "POST", body });
export const updateBreakdown = (id, body) => request(`/breakdowns/${id}`, { method: "PUT", body });
export const createRepair = (id, body) => request(`/breakdowns/${id}/repair`, { method: "POST", body });
export const getReports = (query) => request("/reports", { query });
export const getHealth = () => request("/health");

export const getRegister = (query) => request("/register", { query });
export const createRegisterRow = (body) => request("/register", { method: "POST", body });
export const updateRegisterRow = (id, body) => request(`/register/${id}`, { method: "PUT", body });
export const deleteRegisterRow = (id) => request(`/register/${id}`, { method: "DELETE" });
export const importRegister = (rows, dryRun) => request("/register/import", { method: "POST", body: { rows, dryRun } });

export const getDashboard = (query) => request("/dashboard", { query });
export const getMachineList = () => request("/machine-pages");
export const getMachineDetail = (id) => request(`/machine-pages/${id}`);
export const updateMachine = (id, body) => request(`/machine-pages/${id}`, { method: "PUT", body });
const fileBody = (file) => { const form = new FormData(); form.append("file", file); return form; };
export const uploadMachineImage = (id, file) => request(`/machine-pages/${id}/image`, { method: "POST", body: fileBody(file) });
export const addDocument = (id, file) => request(`/machine-pages/${id}/documents`, { method: "POST", body: fileBody(file) });
export const removeDocument = (id, rowId) => request(`/machine-pages/${id}/documents/${rowId}`, { method: "DELETE" });
export const addPurchase = (id, body) => request(`/machine-pages/${id}/purchases`, { method: "POST", body });
export const removePurchase = (id, rowId) => request(`/machine-pages/${id}/purchases/${rowId}`, { method: "DELETE" });
