import React, { useEffect, useRef, useState } from "react";
import {
  Download,
  Gauge,
  MoreVertical,
  Pause,
  Play,
  Volume2,
  VolumeX,
  Maximize,
} from "lucide-react";

const fmt = (n) =>
  Number.isFinite(n)
    ? `${Math.floor(n / 60)}:${String(Math.floor(n % 60)).padStart(2, "0")}`
    : "0:00";

export default function StatusViewer({ status, url, onDownload }) {
  const [open, setOpen] = useState(false);
  const [speedOpen, setSpeedOpen] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [current, setCurrent] = useState(0);
  const [duration, setDuration] = useState(0);
  const [muted, setMuted] = useState(false);
  const [speed, setSpeed] = useState(1);
  const mediaRef = useRef(null);
  const isVideo = status.kind === "video";
  const isAudio = status.kind === "audio";
  const isPlayable = isVideo || isAudio;
  useEffect(() => {
    const media = mediaRef.current;
    if (media) media.playbackRate = speed;
  }, [speed, url]);
  useEffect(() => {
    const handler = (e) => {
      if (!e.target.closest?.(`[data-status-menu="${status.id}"]`))
        setOpen(false);
    };
    document.addEventListener("pointerdown", handler);
    return () => document.removeEventListener("pointerdown", handler);
  }, [status.id]);
  async function toggle() {
    const media = mediaRef.current;
    if (!media) return;
    if (media.paused) {
      try {
        await media.play();
      } catch {
        setPlaying(false);
      }
    } else media.pause();
  }
  function seek(e) {
    const media = mediaRef.current;
    if (!media || !Number.isFinite(media.duration)) return;
    media.currentTime = Number(e.target.value);
    setCurrent(media.currentTime);
  }
  const menu = (
    <div className="viewer-menu-wrap" data-status-menu={status.id}>
      <button
        type="button"
        className="viewer-dots"
        aria-label="Status options"
        aria-expanded={open}
        onClick={() => {
          setOpen((v) => !v);
          setSpeedOpen(false);
        }}
      >
        <MoreVertical size={20} />
      </button>
      {open && (
        <div className="viewer-menu" role="menu">
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              onDownload(status);
              setOpen(false);
            }}
          >
            <Download size={17} /> Download
          </button>
          {isPlayable && (
            <button
              type="button"
              role="menuitem"
              className="viewer-speed-entry"
              aria-expanded={speedOpen}
              onClick={() => setSpeedOpen((v) => !v)}
            >
              <Gauge size={17} /> Playback speed
            </button>
          )}
          {isPlayable && speedOpen && (
            <div className="viewer-speed-submenu">
              {[0.5, 1, 1.5, 2].map((rate) => (
                <button
                  type="button"
                  key={rate}
                  className={speed === rate ? "active" : ""}
                  onClick={() => {
                    setSpeed(rate);
                    setSpeedOpen(false);
                    setOpen(false);
                  }}
                >
                  {rate}x
                </button>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
  return (
    <div className={"status-viewer " + (isVideo ? "video-viewer" : "")}>
      {status.kind === "image" && url && (
        <img className="viewer-image" src={url} alt="Status" />
      )}
      {isPlayable &&
        url &&
        (isVideo ? (
          <video
            ref={mediaRef}
            className="viewer-video"
            src={url}
            playsInline
            preload="metadata"
            onLoadedMetadata={(e) =>
              setDuration(
                Number.isFinite(e.currentTarget.duration)
                  ? e.currentTarget.duration
                  : 0,
              )
            }
            onTimeUpdate={(e) => setCurrent(e.currentTarget.currentTime)}
            onPlay={() => setPlaying(true)}
            onPause={() => setPlaying(false)}
            onEnded={() => setPlaying(false)}
            onError={() => setPlaying(false)}
          />
        ) : (
          <audio
            ref={mediaRef}
            src={url}
            preload="metadata"
            onLoadedMetadata={(e) =>
              setDuration(
                Number.isFinite(e.currentTarget.duration)
                  ? e.currentTarget.duration
                  : 0,
              )
            }
            onTimeUpdate={(e) => setCurrent(e.currentTarget.currentTime)}
            onPlay={() => setPlaying(true)}
            onPause={() => setPlaying(false)}
            onEnded={() => setPlaying(false)}
          />
        ))}
      {status.kind !== "text" && !url && (
        <p className="hint">Media unavailable in this browser.</p>
      )}
      {isPlayable && url && (
        <div className="viewer-controls">
          <button
            type="button"
            aria-label={playing ? "Pause" : "Play"}
            onClick={toggle}
          >
            {playing ? <Pause size={19} /> : <Play size={19} />}
          </button>
          <span className="viewer-time">
            {fmt(current)} / {fmt(duration)}
          </span>
          <input
            type="range"
            aria-label="Seek"
            min="0"
            max={duration || 0}
            step="0.1"
            value={Math.min(current, duration || 0)}
            onChange={seek}
          />
          <button
            type="button"
            aria-label={muted ? "Unmute" : "Mute"}
            onClick={() => {
              const m = mediaRef.current;
              if (m) {
                m.muted = !m.muted;
                setMuted(m.muted);
              }
            }}
          >
            {muted ? <VolumeX size={18} /> : <Volume2 size={18} />}
          </button>
          {isVideo && (
            <button
              type="button"
              aria-label="Fullscreen"
              onClick={() => mediaRef.current?.requestFullscreen?.()}
            >
              <Maximize size={18} />
            </button>
          )}
          {menu}
        </div>
      )}
      {!isPlayable && (
        <div className="viewer-controls viewer-simple">
          <span>
            {status.kind === "image" ? "Image status" : "Text status"}
          </span>
          {menu}
        </div>
      )}
    </div>
  );
}
