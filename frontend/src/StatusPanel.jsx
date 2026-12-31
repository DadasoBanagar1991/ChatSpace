import StatusViewer from "./StatusViewer.jsx";
import React, { useEffect, useRef, useState } from "react";
import {
  X,
  Trash2,
  Mic,
  Video,
  Square,
  Upload,
  Download,
  MoreVertical,
} from "lucide-react";

const DB_NAME = "chatspace-status-media";
const STORE = "items";
const LIMIT_MS = 5 * 60 * 1000;
const MAX_FILE_BYTES = 100 * 1024 * 1024;
const openDB = () =>
  new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, 1);
    request.onupgradeneeded = () => request.result.createObjectStore(STORE);
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
async function dbAction(mode, action) {
  const db = await openDB();
  try {
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE, mode);
      const request = action(tx.objectStore(STORE));
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
      tx.oncomplete = () => db.close();
    });
  } catch (err) {
    db.close();
    throw err;
  }
}
const saveBlob = (id, blob) => dbAction("readwrite", (s) => s.put(blob, id));
const getBlob = (id) => dbAction("readonly", (s) => s.get(id));
const deleteBlob = (id) => dbAction("readwrite", (s) => s.delete(id));
const key = () => `${Date.now()}-${Math.random().toString(36).slice(2)}`;
const isExpired = (s) => Date.now() - s.at >= 86400000;
const fileKind = (file) =>
  file.type.startsWith("image/")
    ? "image"
    : file.type.startsWith("video/")
      ? "video"
      : file.type.startsWith("audio/")
        ? "audio"
        : null;
const API_BASE = import.meta.env.VITE_API_BASE_URL || "http://localhost:8080/api";
const statusRequest = async (path, options = {}) => {
  const token = localStorage.getItem("cs-token");
  const response = await fetch(`${API_BASE}${path}`, { ...options, headers: { ...(token ? { Authorization: `Bearer ${token}` } : {}), ...(options.headers || {}) } });
  if (!response.ok) { const payload = await response.json().catch(() => ({})); throw new Error(payload.message || `Status request failed (${response.status})`); }
  return response.status === 204 ? null : response.json();
};
const duration = (ms) =>
  `${String(Math.floor(ms / 60000)).padStart(2, "0")}:${String(Math.floor(ms / 1000) % 60).padStart(2, "0")}`;

export default function StatusPanel({ onClose, user }) {
  const [statuses, setStatuses] = useState(() => {
    try {
      return JSON.parse(
        localStorage.getItem("cs-media-statuses") || "[]",
      ).filter((s) => !isExpired(s));
    } catch {
      return [];
    }
  });
  const [caption, setCaption] = useState("");
  const [source, setSource] = useState("me");
  const [contactName, setContactName] = useState("");
  const [playbackSpeed, setPlaybackSpeed] = useState(1);
  const [media, setMedia] = useState(null);
  const [videoQuality, setVideoQuality] = useState("1080p");
  const [qualityBusy, setQualityBusy] = useState(false);
  useEffect(() => {
    document
      .querySelectorAll(".media-preview audio, .media-preview video")
      .forEach((el) => {
        el.playbackRate = playbackSpeed;
      });
  }, [playbackSpeed, media, statuses]);
  const [preview, setPreview] = useState("");
  const [urls, setUrls] = useState({});
  const [recording, setRecording] = useState(null);
  const [elapsed, setElapsed] = useState(0);
  const [error, setError] = useState("");
  const recorder = useRef(null);
  const stream = useRef(null);
  const chunks = useRef([]);
  const timer = useRef(null);
  const started = useRef(0);
  const fileRef = useRef(null);
  const previewRef = useRef("");
  const urlsRef = useRef({});
  const mounted = useRef(true);

  useEffect(() => {
    localStorage.setItem("cs-media-statuses", JSON.stringify(statuses));
  }, [statuses]);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      if (recorder.current?.state === "recording") recorder.current.stop();
      stream.current?.getTracks().forEach((t) => t.stop());
      clearInterval(timer.current);
      if (previewRef.current) URL.revokeObjectURL(previewRef.current);
      Object.values(urlsRef.current).forEach((u) => URL.revokeObjectURL(u));
    };
  }, []);
  const loadSharedStatuses = async () => {
    try {
      const items = await statusRequest("/statuses");
      setStatuses(items.map((s) => ({ id: String(s.id), at: new Date(s.at).getTime(), kind: s.kind, text: s.text || "", owner: s.ownerName, ownerEmail: s.ownerEmail, mine: s.mine, mime: s.mimeType || "" })));
      setError("");
    } catch (err) { setError(err.message || "Could not load shared statuses."); }
  };
  useEffect(() => {
    loadSharedStatuses();
    const refresh = () => loadSharedStatuses();
    window.addEventListener("chatspace-status-updated", refresh);
    return () => window.removeEventListener("chatspace-status-updated", refresh);
  }, []);
  useEffect(() => {
    let cancelled = false;
    (async () => {
      const fresh = {};
      const mediaStatuses = statuses.filter((s) => s.kind !== "text");
      await Promise.all(mediaStatuses.map(async (s) => {
        try {
          const token = localStorage.getItem("cs-token");
          const response = await fetch(`${API_BASE}/statuses/${s.id}/media`, {
            headers: token ? { Authorization: `Bearer ${token}` } : {},
            cache: "no-store",
          });
          if (!response.ok) {
            const detail = await response.text().catch(() => "");
            throw new Error(detail || `HTTP ${response.status}`);
          }
          const blob = await response.blob();
          if (!blob.size) throw new Error("The server returned an empty media file.");
          // Prefer the media type stored by the server; fall back to the status kind.
          const expectedType = s.kind === "video" ? "video/webm" : s.kind === "audio" ? "audio/webm" : "image/jpeg";
          const playableBlob = blob.type && blob.type !== "application/octet-stream"
            ? blob
            : new Blob([blob], { type: expectedType });
          fresh[s.id] = URL.createObjectURL(playableBlob);
        } catch (err) {
          console.warn(`Unable to load status media ${s.id}:`, err);
        }
      }));
      if (cancelled) {
        Object.values(fresh).forEach(URL.revokeObjectURL);
        return;
      }
      Object.values(urlsRef.current).forEach((u) => URL.revokeObjectURL(u));
      urlsRef.current = fresh;
      setUrls(fresh);
    })();
    return () => {
      cancelled = true;
    };
  }, [statuses]);
  async function convertVideoQuality(blob, quality) {
    if (quality === "original") return blob;
    if (!window.MediaRecorder || !HTMLCanvasElement.prototype.captureStream) {
      throw new Error("This browser cannot convert video quality. Choose Original or use a supported browser.");
    }
    const sourceUrl = URL.createObjectURL(blob);
    const video = document.createElement("video");
    video.src = sourceUrl;
    video.playsInline = true;
    video.preload = "auto";
    video.muted = true;

    try {
      await new Promise((resolve, reject) => {
        video.onloadedmetadata = resolve;
        video.onerror = () => reject(new Error("Could not load the selected video."));
      });
      await new Promise((resolve, reject) => {
        if (video.readyState >= 2) return resolve();
        video.onloadeddata = resolve;
        video.onerror = () => reject(new Error("Could not decode the selected video."));
      });

      const sourceWidth = video.videoWidth;
      const sourceHeight = video.videoHeight;
      const targetHeight = quality === "720p" ? 720 : 1080;
      // Never upscale a smaller source; preserve its aspect ratio.
      const outputHeight = Math.min(sourceHeight, targetHeight);
      const outputWidth = Math.round((sourceWidth * outputHeight / sourceHeight) / 2) * 2;
      const canvas = document.createElement("canvas");
      canvas.width = Math.max(2, outputWidth);
      canvas.height = Math.max(2, Math.round(outputHeight / 2) * 2);
      const ctx = canvas.getContext("2d");
      if (!ctx) throw new Error("Video conversion is not supported by this browser.");

      const videoStream = canvas.captureStream(30);
      const capture = video.captureStream?.() || video.mozCaptureStream?.();
      if (capture) {
        capture.getAudioTracks().forEach((track) => videoStream.addTrack(track));
      }
      const types = ["video/webm;codecs=vp9,opus", "video/webm;codecs=vp8,opus", "video/webm"];
      const mimeType = types.find((type) => MediaRecorder.isTypeSupported(type));
      const recorder = new MediaRecorder(videoStream, {
        ...(mimeType ? { mimeType } : {}),
        videoBitsPerSecond: quality === "720p" ? 2_500_000 : 5_000_000,
        audioBitsPerSecond: 128_000,
      });
      const chunks = [];
      recorder.ondataavailable = (event) => {
        if (event.data?.size) chunks.push(event.data);
      };
      const finished = new Promise((resolve, reject) => {
        recorder.onstop = () => resolve(new Blob(chunks, { type: recorder.mimeType || "video/webm" }));
        recorder.onerror = () => reject(new Error("Video quality conversion failed."));
      });

      await video.play();
      recorder.start(250);
      const draw = () => {
        if (video.paused || video.ended) return;
        ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
        requestAnimationFrame(draw);
      };
      draw();
      await new Promise((resolve) => {
        video.onended = resolve;
        // Some browsers don't dispatch ended after a seek at the exact end.
        if (video.ended) resolve();
      });
      if (recorder.state !== "inactive") recorder.stop();
      const converted = await finished;
      videoStream.getTracks().forEach((track) => track.stop());
      if (!converted.size) throw new Error("The converted video is empty.");
      return converted;
    } finally {
      video.pause();
      URL.revokeObjectURL(sourceUrl);
    }
  }

  async function changeVideoQuality(nextQuality) {
    setVideoQuality(nextQuality);
    if (!media || media.kind !== "video" || nextQuality === "original") return;
    setQualityBusy(true);
    setError("");
    try {
      const converted = await convertVideoQuality(media.blob, nextQuality);
      setSelected(converted, "video");
    } catch (err) {
      setError(err?.message || "Could not apply the selected video quality.");
      setVideoQuality("original");
    } finally {
      setQualityBusy(false);
    }
  }

  function chooseMedia(file) {
    setError("");
    if (!file) return;
    const kind = fileKind(file);
    if (!kind) {
      setError("Choose an image, audio or video file.");
      return;
    }
    if (file.size > MAX_FILE_BYTES) {
      setError("File is larger than the 100 MB demo limit.");
      return;
    }
    if (kind === "video" || kind === "audio") {
      const temp = URL.createObjectURL(file);
      const element = document.createElement(kind);
      element.preload = "metadata";
      element.onloadedmetadata = () => {
        URL.revokeObjectURL(temp);
        if (!Number.isFinite(element.duration) || element.duration > 300.1) {
          setError("Audio and video statuses must be 5 minutes or shorter.");
          return;
        }
        setSelected(file, kind);
      };
      element.onerror = () => {
        URL.revokeObjectURL(temp);
        setError("Could not read media duration.");
      };
      element.src = temp;
    } else setSelected(file, kind);
  }
  function setSelected(blob, kind) {
    if (previewRef.current) URL.revokeObjectURL(previewRef.current);
    const url = URL.createObjectURL(blob);
    previewRef.current = url;
    setMedia({ blob, kind });
    if (kind === "video") setVideoQuality("original");
    setQualityBusy(false);
    setPreview(url);
  }
  function clearSelected() {
    if (previewRef.current) URL.revokeObjectURL(previewRef.current);
    previewRef.current = "";
    setMedia(null);
    setVideoQuality("1080p");
    setQualityBusy(false);
    setPreview("");
  }
  async function startRecording(kind) {
    setError("");
    if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder) {
      setError("Recording is not supported in this browser.");
      return;
    }
    try {
      // Video recording is HD-only: request at least 1280x720 and prefer
      // 1920x1080 when the camera supports it. Do not silently record SD.
      const s = await navigator.mediaDevices.getUserMedia(
        kind === "video"
          ? {
              audio: true,
              video: {
                width: { min: 1280, ideal: 1920 },
                height: { min: 720, ideal: 1080 },
                frameRate: { ideal: 30, max: 30 },
              },
            }
          : { audio: true },
      );
      if (!mounted.current) {
        s.getTracks().forEach((t) => t.stop());
        return;
      }
      stream.current = s;
      const options =
        kind === "video"
          ? ["video/webm;codecs=vp8,opus", "video/webm", "video/mp4"]
          : ["audio/webm;codecs=opus", "audio/webm", "audio/mp4"];
      const mimeType = options.find((t) => MediaRecorder.isTypeSupported(t));
      const recorderOptions =
        kind === "video"
          ? {
              ...(mimeType ? { mimeType } : {}),
              videoBitsPerSecond: 5_000_000,
              audioBitsPerSecond: 128_000,
            }
          : mimeType
            ? { mimeType }
            : undefined;
      const r = new MediaRecorder(s, recorderOptions);
      recorder.current = r;
      chunks.current = [];
      r.ondataavailable = (e) => {
        if (e.data.size) chunks.current.push(e.data);
      };
      r.onstop = () => {
        clearInterval(timer.current);
        s.getTracks().forEach((t) => t.stop());
        stream.current = null;
        if (mounted.current && chunks.current.length)
          setSelected(
            new Blob(chunks.current, {
              type:
                r.mimeType || (kind === "video" ? "video/webm" : "audio/webm"),
            }),
            kind,
          );
        if (mounted.current) setRecording(null);
      };
      r.onerror = () => setError("Recording failed. Please try again.");
      r.start(1000);
      started.current = Date.now();
      setElapsed(0);
      setRecording(kind);
      timer.current = setInterval(() => {
        const ms = Date.now() - started.current;
        setElapsed(Math.min(ms, LIMIT_MS));
        if (ms >= LIMIT_MS && recorder.current?.state === "recording")
          recorder.current.stop();
      }, 250);
    } catch (err) {
      if (kind === "video" && ["OverconstrainedError", "ConstraintNotSatisfiedError"].includes(err?.name)) {
        setError("HD recording requires a camera that supports at least 1280×720. Your camera may not support HD mode.");
      } else {
        setError(
          "Camera or microphone permission was denied or the device is unavailable.",
        );
      }
    }
  }
  function stopRecording() {
    if (recorder.current?.state === "recording") recorder.current.stop();
  }
  async function post(e) {
    e.preventDefault();
    if (!caption.trim() && !media) return;
    try {
      const form = new FormData();
      form.append("text", caption.trim());
      if (media) {
        form.append("kind", media.kind);
        const mime = media.blob.type || "";
        const extension = mime.includes("mp4") ? "mp4" : mime.includes("quicktime") ? "mov" : mime.includes("ogg") ? "ogv" : mime.includes("png") ? "png" : mime.includes("webp") ? "webp" : media.kind === "image" ? "jpg" : "webm";
        form.append("media", media.blob, `status.${extension}`);
      }
      await statusRequest("/statuses", { method: "POST", body: form });
      await loadSharedStatuses();
      setCaption(""); setSource("me"); setContactName(""); clearSelected(); setError("");
    } catch (err) { setError(err.message || "Unable to publish status to ChatSpace."); }
  }
  function downloadSelected() {
    if (!media?.blob) return;
    const type = media.blob.type;
    const ext =
      media.kind === "image"
        ? type.includes("png")
          ? "png"
          : type.includes("webp")
            ? "webp"
            : "jpg"
        : media.kind === "video"
          ? type.includes("mp4")
            ? "mp4"
            : "webm"
          : type.includes("mp4")
            ? "m4a"
            : "webm";
    const url = URL.createObjectURL(media.blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `chatspace-${media.kind}-${Date.now()}.${ext}`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 30000);
  }
  async function downloadStatus(status) {
    try {
      let blob;
      if (status.kind === "text")
        blob = new Blob([status.text], { type: "text/plain;charset=utf-8" });
      else {
        const token = localStorage.getItem("cs-token");
        const response = await fetch(`${API_BASE}/statuses/${status.id}/media`, { headers: token ? { Authorization: `Bearer ${token}` } : {} });
        if (!response.ok) throw new Error("Status media is unavailable.");
        blob = await response.blob();
      }
      if (!blob) {
        setError("This status media is no longer available locally.");
        return;
      }
      const ext =
        status.kind === "text"
          ? "txt"
          : status.kind === "image"
            ? blob.type.includes("png")
              ? "png"
              : blob.type.includes("webp")
                ? "webp"
                : "jpg"
            : status.kind === "video"
              ? blob.type.includes("mp4")
                ? "mp4"
                : "webm"
              : blob.type.includes("mp4")
                ? "m4a"
                : "webm";
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `chatspace-status-${status.id}.${ext}`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 30000);
      setError("");
    } catch (err) {
      setError(err?.message || "Could not download this status.");
    }
  }
  async function remove(id) {
    try { await statusRequest(`/statuses/${id}`, { method: "DELETE" }); setStatuses((old) => old.filter((s) => s.id !== id)); }
    catch (err) { setError(err.message || "Could not delete status."); }
  }
  return (
    <div
      className="overlay"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget && !recording) onClose();
      }}
    >
      <div
        className="dialog status-dialog status-media-dialog"
        role="dialog"
        aria-modal="true"
        aria-label="Status updates"
      >
        <div className="dialog-title">
          <h2>Status updates</h2>
          <button
            type="button"
            title="Close"
            disabled={!!recording}
            onClick={onClose}
          >
            <X />
          </button>
        </div>
        <p className="hint">
          Share text, images, voice, audio or video. Audio and video are limited
          to 5 minutes. Statuses expire after 24 hours.
        </p>
        <form className="status-form" onSubmit={post}>
<div className="status-source"><label>Posting as</label><strong>{user.name}</strong></div>
          <textarea
            aria-label="Status caption"
            maxLength={250}
            placeholder="What's on your mind? Add a caption..."
            value={caption}
            onChange={(e) => setCaption(e.target.value)}
          />
          <input
            type="file"
            ref={fileRef}
            hidden
            accept="image/*,audio/*,video/*"
            onChange={(e) => {
              chooseMedia(e.target.files?.[0]);
              e.target.value = "";
            }}
          />
          <div className="status-media-actions">
            <button
              type="button"
              disabled={!!recording}
              onClick={() => fileRef.current?.click()}
            >
              <Upload size={17} /> Upload image/audio/video
            </button>
            <button
              type="button"
              disabled={!!recording}
              onClick={() => startRecording("audio")}
            >
              <Mic size={17} /> Record voice
            </button>
            <button
              type="button"
              disabled={!!recording}
              onClick={() => startRecording("video")}
            >
              <Video size={17} /> Record video
            </button>
            <span className="video-quality-chip" title="Choose video quality after selecting or recording a video">
              Video quality can be changed before posting
            </span>
          </div>
          {recording && (
            <div className="recording-banner">
              <span>
                ● Recording {recording}: {duration(elapsed)} / 05:00
                {recording === "video" && <small className="recording-quality">HD quality · up to 1080p</small>}
              </span>
              <button type="button" onClick={stopRecording}>
                <Square size={15} /> Stop
              </button>
            </div>
          )}
          {media && (
            <div className="media-preview">
              <div className="media-preview-title">
                Ready to post{" "}
                <button type="button" onClick={clearSelected}>
                  Remove
                </button>
              </div>
              {media.kind === "image" ? (
                <img src={preview} alt="Status preview" />
              ) : media.kind === "video" ? (
                <video controls src={preview} />
              ) : (
                <audio controls src={preview} />
              )}
              {media.kind === "video" && (
                <div className="video-quality-controls">
                  <label htmlFor="status-video-quality">Video quality</label>
                  <select
                    id="status-video-quality"
                    value={videoQuality}
                    disabled={qualityBusy || !!recording}
                    onChange={(e) => changeVideoQuality(e.target.value)}
                  >
                    <option value="original">Original quality</option>
                    <option value="720p">HD · 720p</option>
                    <option value="1080p">Full HD · 1080p</option>
                  </select>
                  {qualityBusy && <span className="quality-processing">Applying quality…</span>}
                </div>
              )}
              <div className="status-playback-tools">
                <button type="button" onClick={downloadSelected} disabled={qualityBusy}>
                  <Download size={17} /> Download
                </button>
                {media.kind !== "image" && (
                  <label>
                    Playback speed
                    <select
                      aria-label="Preview playback speed"
                      value={playbackSpeed}
                      onChange={(e) => setPlaybackSpeed(Number(e.target.value))}
                    >
                      {[0.5, 1, 1.5, 2].map((rate) => (
                        <option key={rate} value={rate}>
                          {rate}x
                        </option>
                      ))}
                    </select>
                  </label>
                )}
              </div>
            </div>
          )}
          {error && (
            <p className="status-error" role="alert">
              {error}
            </p>
          )}
          <button
            className="primary"
            type="submit"
            disabled={
              !!recording ||
              qualityBusy ||
              (!caption.trim() && !media)
            }
          >
            Post status
          </button>
        </form>
        <h3>My status and Recent updates</h3>
        {statuses.filter((s) => !isExpired(s)).length === 0 && (
          <p className="hint">No active status. Add your first update!</p>
        )}
        {statuses
          .filter((s) => !isExpired(s))
          .map((s) => (
            <article className="status-card" key={s.id}>
              <div className="status-preview">
                <strong>
                  {s.ownerEmail?.toLowerCase() === user.email?.toLowerCase() ? "My status" : (s.owner || "ChatSpace contact")}
                </strong>
                <small>{new Date(s.at).toLocaleString()}</small>
              </div>
              {s.text && <p>{s.text}</p>}
              <StatusViewer
                status={s}
                url={urls[s.id]}
                onDownload={downloadStatus}
              />
              <div className="status-card-actions">
                <button
                  type="button"
                  className="status-card-download"
                  onClick={() => downloadStatus(s)}
                >
                  <Download size={16} /> Download status
                </button>
                {s.mine && <button type="button" className="status-delete" onClick={() => remove(s.id)}><Trash2 size={16} /> Delete</button>}
              </div>
            </article>
          ))}
        <p className="hint">Recent updates from your ChatSpace contacts appear here automatically. Statuses expire after 24 hours. Allow camera/microphone access when prompted.</p>
      </div>
    </div>
  );
}
