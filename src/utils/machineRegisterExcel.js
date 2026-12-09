// Reads and writes the "Machine Name Division Wise" Excel report. exceljs is loaded only when needed.

// Report column -> register field. Running Hours and Asset Life Left are worked out by the system, so they are not read.
const READ = {
  division: "division", dept: "department", machinename: "machine_name", machinearea: "machine_area",
  partequipmentname: "part_name", installationdate: "installation_date", user: "user_name", breakdowntime: "breakdown_time",
  changedsparenamemake: "spare_name", sparecostrs: "spare_cost", assetlife: "asset_life_years", pmschedule: "pm_schedule",
  workdescription: "work_description", workdate: "work_date",
};

export const COLUMNS = [
  ["Division", "division", 16], ["Dept.", "department", 15], ["Machine Name", "machine_name", 36], ["Machine area", "machine_area", 28],
  ["Part / equipment Name", "part_name", 38], ["Installation Date", "installation_date", 16], ["Running Hours", "running_hours", 28],
  ["User", "user_name", 20], ["Breakdown Time", "breakdown_time", 16], ["Changed Spare Name/Make", "spare_name", 26],
  ["Spare Cost Rs.", "spare_cost", 14], ["Asset Life", "asset_life_years", 11], ["Asset Life Left", "asset_life_left", 28],
  ["PM Schedule", "pm_schedule", 16], ["Work Description", "work_description", 28], ["Work date", "work_date", 14],
];

const headerKey = (v) => String(v ?? "").toLowerCase().replace(/[^a-z]/g, "");

const plain = (cell) => {
  let v = cell?.value;
  if (v && typeof v === "object" && !(v instanceof Date)) {
    if ("result" in v) v = v.result;
    else if (v.richText) v = v.richText.map((t) => t.text).join("");
    else if (v.text !== undefined) v = v.text;
    else if (v.error) v = null;
  }
  if (v instanceof Date) return v.toISOString().slice(0, 10);
  return v ?? "";
};

/** Reads every sheet. Rows that appear on several sheets (a division sheet is part of the combined sheet) are kept once. */
export const readReport = async (file) => {
  const { default: ExcelJS } = await import("exceljs");
  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.load(await file.arrayBuffer());

  const kept = new Map();
  const sheets = [];
  workbook.eachSheet((sheet) => {
    let headerRow = null;
    const fields = {};
    for (let r = 1; r <= Math.min(sheet.rowCount, 6) && !headerRow; r++) {
      const found = {};
      sheet.getRow(r).eachCell((cell, col) => { const f = READ[headerKey(plain(cell))]; if (f) found[col] = f; });
      if (Object.values(found).includes("machine_name") && Object.values(found).includes("division")) { headerRow = r; Object.assign(fields, found); }
    }
    if (!headerRow) return;

    const local = new Map();
    let count = 0;
    for (let r = headerRow + 1; r <= sheet.rowCount; r++) {
      const row = {};
      for (const [col, field] of Object.entries(fields)) row[field] = plain(sheet.getRow(r).getCell(Number(col)));
      if (!String(row.machine_name ?? "").trim()) continue;
      const key = JSON.stringify(Object.keys(READ).map((k) => String(row[READ[k]] ?? "").trim().toLowerCase()));
      const entry = local.get(key) || { row, n: 0 };
      entry.n += 1;
      local.set(key, entry);
      count += 1;
    }
    for (const [key, { row, n }] of local) {
      const have = kept.get(key);
      if (!have) kept.set(key, { row, n });
      else have.n = Math.max(have.n, n);
    }
    sheets.push({ name: sheet.name, rows: count });
  });

  const rows = [];
  for (const { row, n } of kept.values()) for (let i = 0; i < n; i++) rows.push(row);
  return { rows, sheets };
};

const toDate = (iso) => (iso ? new Date(`${iso}T00:00:00Z`) : null);

/** One sheet with every row, then one sheet per division, same columns as the original report. */
export const writeReport = async (rows, divisions) => {
  const { default: ExcelJS } = await import("exceljs");
  const workbook = new ExcelJS.Workbook();
  const used = new Set();
  const addSheet = (name, data) => {
    let safe = name.replace(/[\\/?*[\]:]/g, " ").trim().slice(0, 31) || "Sheet";
    while (used.has(safe.toLowerCase())) safe = `${safe.slice(0, 28)} ${used.size}`;
    used.add(safe.toLowerCase());
    const sheet = workbook.addWorksheet(safe, { views: [{ state: "frozen", ySplit: 1 }] });
    sheet.columns = COLUMNS.map(([header, key, width]) => ({ header, key, width }));
    sheet.getRow(1).font = { bold: true };
    sheet.getRow(1).alignment = { wrapText: true, vertical: "middle" };
    sheet.getRow(1).fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFDCE6F1" } };
    for (const r of data) {
      sheet.addRow({
        ...r,
        installation_date: toDate(r.installation_date), work_date: toDate(r.work_date),
        running_hours: r.running_hours || "", asset_life_left: r.asset_life_left || "",
      });
    }
    for (const key of ["installation_date", "work_date"]) sheet.getColumn(key).numFmt = "dd-mm-yyyy";
  };
  addSheet("Machine", rows);
  for (const name of divisions) addSheet(name, rows.filter((r) => (r.division || "").trim().toLowerCase() === name.trim().toLowerCase()));
  return new Blob([await workbook.xlsx.writeBuffer()], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" });
};
