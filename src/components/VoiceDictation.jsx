import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Loader2, Mic, Square } from "lucide-react";
import toast from "react-hot-toast";

import { dictateAudio } from "../api/chatbotApi";

// "Speak to type" for every text box in the app.
// When a text field gets focus, a small mic button appears at its right edge.
// Tap it, speak (Hindi or English), tap again: the words are typed into the field
// at the cursor - Hindi in Devanagari, English in English.
// Works with React-controlled inputs (the value is set the way a keystroke would).
// A field can opt out with the attribute data-no-dictation.

const MAX_RECORDING_SECONDS = 60;
const MIN_RECORDING_MS = 600;
const RECORDING_TYPES = ["audio/webm;codecs=opus", "audio/webm", "audio/mp4", "audio/ogg;codecs=opus"];
const TEXT_INPUT_TYPES = ["", "text", "search"];
const BUTTON_SIZE = 28;

const isDictationField = (el) => {
    if (!el || el.disabled || el.readOnly) return false;
    if (el.closest?.("[data-no-dictation]")) return false;
    if (el.tagName === "TEXTAREA") return true;
    if (el.tagName !== "INPUT") return false;
    return TEXT_INPUT_TYPES.includes((el.getAttribute("type") || "").toLowerCase());
};

const isLoggedIn = () => {
    try {
        return Boolean(localStorage.getItem("session_id"));
    } catch {
        return false;
    }
};

// Sets the value like real typing, so React's onChange runs and state updates.
const insertText = (el, text) => {
    const value = el.value || "";
    const start = el.selectionStart ?? value.length;
    const end = el.selectionEnd ?? value.length;
    const before = value.slice(0, start);
    const after = value.slice(end);
    const spacer = before && !/\s$/.test(before) ? " " : "";
    const inserted = `${spacer}${text}`;
    const next = before + inserted + after;

    const proto = el.tagName === "TEXTAREA" ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
    Object.getOwnPropertyDescriptor(proto, "value").set.call(el, next);
    el.dispatchEvent(new Event("input", { bubbles: true }));

    el.focus();
    const caret = before.length + inserted.length;
    try {
        el.setSelectionRange(caret, caret);
    } catch {
        // some input types do not support selection; the text is still inserted
    }
};

const micErrorMessage = (err) => {
    if (err?.name === "NotAllowedError" || err?.name === "SecurityError") {
        return "माइक की अनुमति नहीं मिली। ब्राउज़र में माइक को Allow करें। (Microphone permission denied.)";
    }
    if (err?.name === "NotFoundError") {
        return "कोई माइक नहीं मिला। (No microphone found.)";
    }
    return err?.message || "माइक शुरू नहीं हो पाया। (Could not start the mic.)";
};

const VoiceDictation = () => {
    const [target, setTarget] = useState(null);       // the focused text field
    const [position, setPosition] = useState(null);   // { top, left } of the button
    const [recording, setRecording] = useState(false);
    const [seconds, setSeconds] = useState(0);
    const [working, setWorking] = useState(false);    // converting speech to text

    const busyRef = useRef(false);
    const targetRef = useRef(null);
    const recorderRef = useRef(null);
    const streamRef = useRef(null);
    const chunksRef = useRef([]);
    const startedAtRef = useRef(0);
    const timerRef = useRef(null);

    busyRef.current = recording || working;
    targetRef.current = target;

    // ---- which field, and where to draw the button ----
    const place = useCallback((el) => {
        if (!el || !el.isConnected) {
            setPosition(null);
            return;
        }
        const rect = el.getBoundingClientRect();
        if (rect.width === 0 && rect.height === 0) {
            setPosition(null);
            return;
        }
        const isTextarea = el.tagName === "TEXTAREA";
        const rowHeight = isTextarea ? Math.min(rect.height, 36) : rect.height;
        setPosition({
            top: rect.top + Math.max(2, (rowHeight - BUTTON_SIZE) / 2),
            left: rect.right - BUTTON_SIZE - 4
        });
    }, []);

    useEffect(() => {
        const onFocusIn = (e) => {
            if (busyRef.current) return; // keep the field that is being dictated into
            if (isLoggedIn() && isDictationField(e.target)) {
                setTarget(e.target);
                place(e.target);
            } else {
                setTarget(null);
            }
        };

        const onFocusOut = () => {
            // Wait a moment: focus may be moving to another field.
            setTimeout(() => {
                if (busyRef.current) return;
                const active = document.activeElement;
                if (!isDictationField(active)) setTarget(null);
            }, 150);
        };

        document.addEventListener("focusin", onFocusIn);
        document.addEventListener("focusout", onFocusOut);
        return () => {
            document.removeEventListener("focusin", onFocusIn);
            document.removeEventListener("focusout", onFocusOut);
        };
    }, [place]);

    // Follow the field when the page scrolls, resizes or a modal animates.
    useEffect(() => {
        if (!target) return undefined;
        const update = () => place(targetRef.current);
        window.addEventListener("scroll", update, true);
        window.addEventListener("resize", update);
        const interval = setInterval(update, 400);
        return () => {
            window.removeEventListener("scroll", update, true);
            window.removeEventListener("resize", update);
            clearInterval(interval);
        };
    }, [target, place]);

    // ---- recording ----
    const releaseMic = useCallback(() => {
        clearInterval(timerRef.current);
        timerRef.current = null;
        streamRef.current?.getTracks().forEach((t) => t.stop());
        streamRef.current = null;
    }, []);

    const stopRecording = useCallback(() => {
        const recorder = recorderRef.current;
        if (recorder && recorder.state !== "inactive") recorder.stop();
    }, []);

    const startRecording = async () => {
        if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === "undefined") {
            toast.error("यह ब्राउज़र आवाज़ रिकॉर्ड नहीं कर सकता। (This browser cannot record audio.)");
            return;
        }

        const field = targetRef.current;
        if (!field) return;

        try {
            const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
            streamRef.current = stream;

            const mimeType = RECORDING_TYPES.find((t) => MediaRecorder.isTypeSupported?.(t));
            const recorder = new MediaRecorder(stream, mimeType ? { mimeType } : undefined);
            recorderRef.current = recorder;
            chunksRef.current = [];

            recorder.ondataavailable = (e) => {
                if (e.data?.size) chunksRef.current.push(e.data);
            };

            recorder.onstop = async () => {
                releaseMic();
                setRecording(false);

                const duration = Date.now() - startedAtRef.current;
                const blob = new Blob(chunksRef.current, { type: recorder.mimeType || mimeType || "audio/webm" });
                chunksRef.current = [];

                if (duration < MIN_RECORDING_MS || blob.size === 0) {
                    toast("थोड़ा लंबा बोलिए। (Please speak a little longer.)");
                    return;
                }

                setWorking(true);
                try {
                    const text = await dictateAudio(blob);
                    if (text && field.isConnected) {
                        insertText(field, text);
                    } else if (!text) {
                        toast.error("आवाज़ समझ नहीं आई, दोबारा बोलिए। (Could not understand, please try again.)");
                    }
                } catch (err) {
                    toast.error(err?.message || "आवाज़ को टेक्स्ट में नहीं बदल पाए। (Speech to text failed.)");
                } finally {
                    setWorking(false);
                }
            };

            startedAtRef.current = Date.now();
            setSeconds(0);
            recorder.start();
            setRecording(true);

            timerRef.current = setInterval(() => {
                const elapsed = Math.floor((Date.now() - startedAtRef.current) / 1000);
                setSeconds(elapsed);
                if (elapsed >= MAX_RECORDING_SECONDS) stopRecording();
            }, 250);
        } catch (err) {
            releaseMic();
            setRecording(false);
            toast.error(micErrorMessage(err));
        }
    };

    // Stop the mic if the component goes away (logout / page change).
    useEffect(() => () => {
        const recorder = recorderRef.current;
        if (recorder && recorder.state !== "inactive") {
            recorder.onstop = null;
            recorder.stop();
        }
        releaseMic();
    }, [releaseMic]);

    if (!import.meta.env.VITE_CHATBOT_API_BASE_URL || !target || !position) return null;

    const label = recording
        ? "रोकें (Stop)"
        : working
            ? "लिख रहा है... (Typing...)"
            : "बोलकर लिखें (Speak to type)";

    return createPortal(
        <div
            style={{ position: "fixed", top: position.top, left: position.left, zIndex: 10000 }}
            className="flex items-center gap-1"
        >
            {recording && (
                <span
                    className="absolute right-full mr-1 whitespace-nowrap rounded-full bg-red-600 px-2 py-0.5 text-[11px] font-medium text-white shadow"
                >
                    ● {seconds}s
                </span>
            )}
            <button
                type="button"
                title={label}
                aria-label={label}
                // Keep focus (and the cursor position) in the text field.
                onMouseDown={(e) => e.preventDefault()}
                onClick={recording ? stopRecording : startRecording}
                disabled={working}
                style={{ width: BUTTON_SIZE, height: BUTTON_SIZE }}
                className={`flex items-center justify-center rounded-full text-white shadow-md transition ${
                    recording
                        ? "bg-red-600 animate-pulse"
                        : working
                            ? "bg-gray-400 cursor-wait"
                            : "bg-indigo-600 hover:bg-indigo-700"
                }`}
            >
                {working ? (
                    <Loader2 size={15} className="animate-spin" />
                ) : recording ? (
                    <Square size={12} fill="currentColor" />
                ) : (
                    <Mic size={15} />
                )}
            </button>
        </div>,
        document.body
    );
};

export default VoiceDictation;
