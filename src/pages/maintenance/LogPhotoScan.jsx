import React, { useEffect, useRef, useState } from "react";
import { Camera, Loader2, Plus, Trash2, Upload } from "lucide-react";
import { scanLogPhoto } from "../../api/chatbotApi";
import { Field, Modal, inputClass, localDate, plainButton, primaryButton } from "./shared";

const MAX_EDGE = 2400;

/** Any photo the browser can open -> upright JPEG, small enough to upload from a phone. */
const toJpeg = async (source) => {
  const bitmap = await createImageBitmap(source).catch(() => {
    throw new Error("This photo could not be opened. Please use a JPG or PNG photo.");
  });
  const scale = Math.min(1, MAX_EDGE / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext("2d").drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  const blob = await new Promise((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.9));
  if (!blob) throw new Error("This photo could not be processed.");
  return blob;
};

const blank = () => ({ value: "", unclear: false });
const isTouchDevice = () => window.matchMedia("(pointer: coarse)").matches;

/** Live webcam view, for computers. Phones use their own camera app instead. */
const Webcam = ({ onPhoto, onError }) => {
  const video = useRef(null);
  const [ready, setReady] = useState(false);
  const fail = useRef(onError);
  fail.current = onError;

  useEffect(() => {
    let stream;
    let closed = false;
    (async () => {
      try {
        if (!navigator.mediaDevices?.getUserMedia) throw new Error("unsupported");
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: "environment", width: { ideal: 1920 }, height: { ideal: 1080 } },
        });
        if (closed) return stream.getTracks().forEach((t) => t.stop());
        video.current.srcObject = stream;
      } catch {
        if (!closed) fail.current("The camera could not be opened. Allow camera access, or upload a photo instead.");
      }
    })();
    return () => {
      closed = true;
      stream?.getTracks().forEach((t) => t.stop());
    };
  }, []);

  return (
    <div className="space-y-3">
      <video ref={video} autoPlay playsInline muted onLoadedData={() => setReady(true)} className="w-full rounded-lg bg-black" />
      <button type="button" className={`${primaryButton} w-full`} disabled={!ready} onClick={() => onPhoto(video.current)}>
        <Camera className="h-4 w-4" /> Take photo
      </button>
    </div>
  );
};

/** Input for one scanned value. Yellow until the user has corrected it. */
const Cell = ({ item, onChange, label, multiline }) => {
  const Tag = multiline ? "textarea" : "input";
  return (
    <Tag
      aria-label={item.unclear ? `${label} (please check)` : label}
      title={item.unclear ? "Not clear in the photo, please check" : undefined}
      rows={multiline ? 2 : undefined}
      className={`${inputClass} ${item.unclear ? "border-amber-400 bg-amber-100" : ""}`}
      value={item.value}
      onChange={(e) => onChange({ value: e.target.value, unclear: false })}
    />
  );
};

const RemoveButton = ({ label, onClick }) => (
  <button type="button" aria-label={label} title={label} onClick={onClick} className="shrink-0 rounded p-2 text-gray-400 hover:bg-gray-100 hover:text-red-600">
    <Trash2 className="h-4 w-4" />
  </button>
);

const ItemList = ({ title, items, onChange, multiline }) => (
  <fieldset className="min-w-0 space-y-2">
    <legend className="mb-1 text-sm font-medium text-gray-700">{title}</legend>
    {items.map((item, i) => (
      <div key={i} className="flex items-start gap-1">
        <Cell item={item} label={`${title} ${i + 1}`} multiline={multiline} onChange={(v) => onChange(items.map((x, j) => (j === i ? v : x)))} />
        <RemoveButton label={`Remove ${title} ${i + 1}`} onClick={() => onChange(items.filter((_, j) => j !== i))} />
      </div>
    ))}
    <button type="button" className="inline-flex items-center gap-1 text-sm text-blue-600 hover:underline" onClick={() => onChange([...items, blank()])}>
      <Plus className="h-4 w-4" /> Add
    </button>
  </fieldset>
);

const countUnclear = (d) => [
  d.date, d.shift, ...d.team, ...d.work_done, ...d.readings.flatMap((r) => [r.machine, ...r.values]),
].filter((x) => x.unclear).length;

const Review = ({ data, setData }) => {
  const set = (patch) => setData({ ...data, ...patch });
  const setRow = (i, patch) => set({ readings: data.readings.map((r, j) => (j === i ? { ...r, ...patch } : r)) });
  const unclear = countUnclear(data);
  const yellow = (item) => `${inputClass} ${item.unclear ? "border-amber-400 bg-amber-100" : ""}`;

  return (
    <div className="space-y-5">
      <p role="status" className={`rounded-lg px-3 py-2 text-sm ${unclear ? "bg-amber-50 text-amber-800" : "bg-green-50 text-green-800"}`}>
        {unclear ? `${unclear} yellow ${unclear === 1 ? "box needs" : "boxes need"} checking. ` : "Nothing is marked unclear. "}
        Compare every number with the photo.
      </p>

      <div className="grid grid-cols-2 gap-3">
        <Field label="Date">
          <input type="date" max={localDate()} className={yellow(data.date)} value={data.date.value} onChange={(e) => set({ date: { value: e.target.value, unclear: false } })} />
        </Field>
        <Field label="Shift">
          <select className={yellow(data.shift)} value={data.shift.value} onChange={(e) => set({ shift: { value: e.target.value, unclear: false } })}>
            <option value="">Select...</option>
            {["General", "A", "B", "C"].map((s) => <option key={s}>{s}</option>)}
          </select>
        </Field>
      </div>

      {data.reading_columns.length > 0 && (
        <div>
          <p className="mb-1 text-sm font-medium text-gray-700">Machine readings</p>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="text-xs uppercase text-gray-500">
                <tr>{["Machine", ...data.reading_columns, ""].map((c, i) => <th key={i} className="whitespace-nowrap px-1 py-2">{c}</th>)}</tr>
              </thead>
              <tbody>
                {data.readings.map((row, i) => (
                  <tr key={i}>
                    <td className="min-w-[8rem] p-1"><Cell item={row.machine} label={`Machine ${i + 1}`} onChange={(machine) => setRow(i, { machine })} /></td>
                    {row.values.map((v, k) => (
                      <td key={k} className="min-w-[6rem] p-1">
                        <Cell item={v} label={`${row.machine.value} ${data.reading_columns[k]}`} onChange={(x) => setRow(i, { values: row.values.map((y, n) => (n === k ? x : y)) })} />
                      </td>
                    ))}
                    <td><RemoveButton label={`Remove row ${i + 1}`} onClick={() => set({ readings: data.readings.filter((_, j) => j !== i) })} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <button
            type="button" className="mt-1 inline-flex items-center gap-1 text-sm text-blue-600 hover:underline"
            onClick={() => set({ readings: [...data.readings, { machine: blank(), values: data.reading_columns.map(blank) }] })}
          >
            <Plus className="h-4 w-4" /> Add machine
          </button>
        </div>
      )}

      <ItemList title="Team" items={data.team} onChange={(team) => set({ team })} />
      <ItemList title="Work done" multiline items={data.work_done} onChange={(work_done) => set({ work_done })} />
      <Field label="Other notes">
        <textarea rows="2" className={inputClass} value={data.other_notes} onChange={(e) => set({ other_notes: e.target.value })} />
      </Field>
    </div>
  );
};

export default function LogPhotoScan({ onClose }) {
  const [step, setStep] = useState("choose"); // choose | webcam | reading | review
  const [error, setError] = useState("");
  const [preview, setPreview] = useState("");
  const [data, setData] = useState(null);
  const cameraInput = useRef(null);
  const fileInput = useRef(null);
  const open = useRef(true);

  useEffect(() => {
    open.current = true;
    return () => { open.current = false; };
  }, []);
  useEffect(() => () => { if (preview) URL.revokeObjectURL(preview); }, [preview]);

  const read = async (source) => {
    setError("");
    try {
      const photo = await toJpeg(source);
      if (!open.current) return;
      setPreview(URL.createObjectURL(photo));
      setStep("reading");
      const result = await scanLogPhoto(photo);
      if (!open.current) return;
      setData(result);
      setStep("review");
    } catch (e) {
      if (!open.current) return;
      setError(e.message);
      setStep("choose");
    }
  };

  const onFile = (event) => {
    const file = event.target.files[0];
    event.target.value = ""; // so the same photo can be chosen again
    if (file) read(file);
  };

  const close = () => {
    if (data && !window.confirm("Close without saving? The scanned data will be lost.")) return;
    onClose();
  };

  return (
    <Modal title="Scan log page" wide={step === "review"} onClose={close}>
      <input ref={cameraInput} type="file" accept="image/*" capture="environment" hidden onChange={onFile} />
      <input ref={fileInput} type="file" accept="image/*" hidden onChange={onFile} />

      {error && <p role="alert" className="mb-3 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}

      {step === "choose" && (
        <div className="space-y-3">
          <p className="text-sm text-gray-500">Take a clear photo of the full page, in good light and without shadows.</p>
          <div className="grid grid-cols-2 gap-3">
            <button type="button" className={`${primaryButton} py-6`} onClick={() => { setError(""); if (isTouchDevice()) cameraInput.current.click(); else setStep("webcam"); }}>
              <Camera className="h-5 w-5" /> Camera
            </button>
            <button type="button" className={`${plainButton} py-6`} onClick={() => fileInput.current.click()}>
              <Upload className="h-5 w-5" /> Upload photo
            </button>
          </div>
        </div>
      )}

      {step === "webcam" && <Webcam onPhoto={read} onError={(message) => { setError(message); setStep("choose"); }} />}

      {step === "reading" && (
        <div className="space-y-3 text-center">
          <img src={preview} alt="Selected log page" className="mx-auto max-h-[50vh] rounded-lg" />
          <p role="status" className="inline-flex items-center gap-2 text-sm text-gray-600"><Loader2 className="h-4 w-4 animate-spin" /> Reading the page...</p>
        </div>
      )}

      {step === "review" && (
        <>
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
            <a href={preview} target="_blank" rel="noreferrer" title="Open the full photo" className="self-start lg:sticky lg:top-0">
              <img src={preview} alt="Scanned log page" className="max-h-[40vh] w-full rounded-lg object-contain lg:max-h-[80vh]" />
            </a>
            <Review data={data} setData={setData} />
          </div>
          <div className="mt-5 flex flex-wrap items-center justify-end gap-3 border-t border-gray-100 pt-4">
            <p className="mr-auto text-sm text-gray-500">Trial version: saving is not available yet.</p>
            <button type="button" className={plainButton} onClick={() => { setData(null); setStep("choose"); }}>Scan another page</button>
            <button type="button" className={primaryButton} disabled>Save</button>
          </div>
        </>
      )}
    </Modal>
  );
}
