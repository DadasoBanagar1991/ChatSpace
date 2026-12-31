import StatusPanel from "./StatusPanel.jsx";
import { authRequest, apiRequest, saveSession, clearSession } from "./api.js";
import React, { useState, useEffect, useRef } from "react";
import {
  Search,
  Send,
  Plus,
  ArrowLeft,
  MoreVertical,
  Smile,
  Paperclip,
  Sun,
  Moon,
  LogOut,
  Settings,
  Users,
  MessageCircle,
  CheckCheck,
  Trash2,
  Pencil,
  X,
  Download,
  Menu,
  CircleDashed,
  Forward,
} from "lucide-react";
const uid = () => Math.random().toString(36).slice(2) + Date.now().toString(36);
const load = (key, fallback) => {
  try {
    const v = localStorage.getItem(key);
    return v ? JSON.parse(v) : fallback;
  } catch {
    return fallback;
  }
};
const loadChats = () => {
  const saved = load("cs-chats", []);
  // Remove the original demo seed conversations once; keep user-created chats.
  const demoNames = new Set([
    "Aarav Sharma", "Priya Patel", "Rohan Mehta", "Neha Singh",
    "Vikram Rao", "Frontend Team",
  ]);
  return Array.isArray(saved)
    ? saved.filter((chat) => !["c1", "c2", "c3"].includes(chat.id) && !demoNames.has(chat.name))
    : [];
};
const contactKey = (contact) =>
  (contact.tel?.[0] || contact.email?.[0] || contact.name || "").toString().trim().toLowerCase();
const CHAT_MEDIA_DB = "chatspace-chat-media";
const CHAT_MEDIA_STORE = "attachments";
function openChatMediaDB() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(CHAT_MEDIA_DB, 1);
    request.onupgradeneeded = () => request.result.createObjectStore(CHAT_MEDIA_STORE);
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}
async function saveChatMedia(id, blob) {
  const db = await openChatMediaDB();
  try {
    await new Promise((resolve, reject) => {
      const tx = db.transaction(CHAT_MEDIA_STORE, "readwrite");
      tx.objectStore(CHAT_MEDIA_STORE).put(blob, id);
      tx.oncomplete = resolve;
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error);
    });
  } finally {
    db.close();
  }
}
async function getChatMedia(id) {
  const db = await openChatMediaDB();
  try {
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(CHAT_MEDIA_STORE, "readonly");
      const request = tx.objectStore(CHAT_MEDIA_STORE).get(id);
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
  } finally {
    db.close();
  }
}
const dataUrlToBlob = (dataUrl) => {
  const [header, body] = dataUrl.split(",");
  const mime = header.match(/data:([^;]+)/)?.[1] || "application/octet-stream";
  const binary = atob(body || "");
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return new Blob([bytes], { type: mime });
};
const time = (t) => new Date(t).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
const lastSeenLabel = (value, now = Date.now()) => {
  if (!value) return "Last seen unavailable";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "Last seen unavailable";
  const elapsed = Math.max(0, now - date.getTime());
  if (elapsed < 60_000) return "Last seen just now";
  if (elapsed < 60 * 60_000) {
    const minutes = Math.floor(elapsed / 60_000);
    return `Last seen ${minutes} ${minutes === 1 ? "minute" : "minutes"} ago`;
  }
  const today = new Date(); today.setHours(0, 0, 0, 0);
  const yesterday = new Date(today); yesterday.setDate(yesterday.getDate() - 1);
  const day = new Date(date); day.setHours(0, 0, 0, 0);
  const clock = date.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
  if (day.getTime() === today.getTime()) return `Last seen today at ${clock}`;
  if (day.getTime() === yesterday.getTime()) return `Last seen yesterday at ${clock}`;
  return `Last seen ${date.toLocaleDateString()} at ${clock}`;
};
function Avatar({ name, color = "#7a9d9d", size = 44 }) {
  return (
    <div
      className="avatar"
      style={{ background: color, width: size, height: size, fontSize: size * 0.33 }}
    >
      {name
        .split(" ")
        .map((s) => s[0])
        .slice(0, 2)
        .join("")
        .toUpperCase()}
    </div>
  );
}
export default function App() {
  const [user, setUser] = useState(() => load("cs-user", null));
  const [chats, setChats] = useState(() => loadChats());
  const [contacts, setContacts] = useState(() => load("cs-contacts", []));
  const [contactNotice, setContactNotice] = useState("");
  const [selectedContact, setSelectedContact] = useState(null);
  const [manualContact, setManualContact] = useState("");
  const [active, setActive] = useState("c1");
  const [query, setQuery] = useState("");
  const [text, setText] = useState("");
  const [theme, setTheme] = useState(() => load("cs-theme", "light"));
  const [modal, setModal] = useState("");
  const [statusOpen, setStatusOpen] = useState(false);
  const [mobileChat, setMobileChat] = useState(false);
  const [menu, setMenu] = useState(false);
  const [draftName, setDraftName] = useState("");
  const [draftEmail, setDraftEmail] = useState("");
  const [draftPassword, setDraftPassword] = useState("");
  const [authMode, setAuthMode] = useState("register");
  const [authError, setAuthError] = useState("");
  const [authBusy, setAuthBusy] = useState(false);
  const [chatError, setChatError] = useState("");
  const [registeredUsers, setRegisteredUsers] = useState([]);
  const [userSearchBusy, setUserSearchBusy] = useState(false);
  const [userSearchError, setUserSearchError] = useState("");
  const [newName, setNewName] = useState("");
  const [selected, setSelected] = useState([]);
  const [editId, setEditId] = useState(null);
  const [forwardMessage, setForwardMessage] = useState(null);
  const [attachmentUrls, setAttachmentUrls] = useState({});
  const [presenceClock, setPresenceClock] = useState(Date.now());
  const [emoji, setEmoji] = useState(false);
  const bottom = useRef(null);
  const chatsRef = useRef(chats);
  useEffect(() => { chatsRef.current = chats; }, [chats]);
  const file = useRef(null);
  const contactsFile = useRef(null);
  useEffect(() => {
    // Media bytes live in IndexedDB. Keep only message metadata in localStorage
    // so forwarding files repeatedly cannot exhaust the browser storage quota.
    const compact = chats.map((chat) => ({
      ...chat,
      messages: chat.messages.map(({ attachment, ...message }) => message),
    }));
    try {
      localStorage.setItem("cs-chats", JSON.stringify(compact));
    } catch (err) {
      if (err?.name === "QuotaExceededError") {
        // Last-resort trim for older data written by previous versions.
        const textOnly = compact.map((chat) => ({
          ...chat,
          messages: chat.messages.map((message) => ({
            id: message.id,
            from: message.from,
            text: message.text,
            at: message.at,
            edited: message.edited,
            forwarded: message.forwarded,
            originalFrom: message.originalFrom,
            mime: message.mime,
            attachmentId: message.attachmentId,
          })),
        }));
        try { localStorage.setItem("cs-chats", JSON.stringify(textOnly)); } catch { /* keep the in-memory chat usable */ }
      }
    }
  }, [chats]);
  useEffect(() => localStorage.setItem("cs-contacts", JSON.stringify(contacts)), [contacts]);
  useEffect(() => localStorage.setItem("cs-user", JSON.stringify(user)), [user]);
  useEffect(() => localStorage.setItem("cs-theme", JSON.stringify(theme)), [theme]);
  useEffect(() => {
    const timer = window.setInterval(() => setPresenceClock(Date.now()), 30000);
    return () => window.clearInterval(timer);
  }, []);
  useEffect(() => {
    let cancelled = false;
    (async () => {
      const legacy = chats.flatMap((chat) =>
        chat.messages
          .filter((message) => message.attachment?.startsWith("data:") && !message.attachmentId)
          .map((message) => ({ messageId: message.id, attachment: message.attachment })),
      );
      if (!legacy.length) return;
      const migrated = new Map();
      for (const item of legacy) {
        if (cancelled) return;
        try {
          const id = uid();
          await saveChatMedia(id, dataUrlToBlob(item.attachment));
          migrated.set(item.messageId, id);
        } catch { /* leave old in-memory data visible if migration fails */ }
      }
      if (migrated.size && !cancelled) {
        setChats((old) => old.map((chat) => ({
          ...chat,
          messages: chat.messages.map((message) =>
            migrated.has(message.id)
              ? (({ attachment, ...rest }) => ({ ...rest, attachmentId: migrated.get(message.id) }))(message)
              : message,
          ),
        })));
      }
    })();
    return () => { cancelled = true; };
  }, []);
  useEffect(() => {
    let cancelled = false;
    const created = {};
    (async () => {
      const ids = [...new Set(chats.flatMap((chat) =>
        chat.messages.map((message) => message.attachmentId).filter(Boolean),
      ))];
      for (const id of ids) {
        try {
          const blob = await getChatMedia(id);
          if (blob) created[id] = URL.createObjectURL(blob);
        } catch { /* unavailable media does not break the chat UI */ }
      }
      if (cancelled) {
        Object.values(created).forEach((url) => URL.revokeObjectURL(url));
        return;
      }
      setAttachmentUrls((old) => {
        Object.values(old).forEach((url) => URL.revokeObjectURL(url));
        return created;
      });
    })();
    return () => { cancelled = true; };
  }, [chats]);
  useEffect(() => {
    bottom.current?.scrollIntoView({ behavior: "smooth" });
  }, [active, chats, mobileChat]);
  // Search registered ChatSpace accounts as the user types in New conversation.
  useEffect(() => {
    if (modal !== "new" || !user || newName.trim().length < 2) {
      setRegisteredUsers([]);
      setUserSearchError("");
      setUserSearchBusy(false);
      return;
    }
    let cancelled = false;
    setUserSearchBusy(true);
    setUserSearchError("");
    const timer = window.setTimeout(async () => {
      try {
        const results = await apiRequest(`/users/search?q=${encodeURIComponent(newName.trim())}`);
        if (!cancelled) setRegisteredUsers(results.filter((item) => item.email?.toLowerCase() !== user.email?.toLowerCase()));
      } catch (err) {
        if (!cancelled) { setRegisteredUsers([]); setUserSearchError(err.message || "Could not search registered users."); }
      } finally {
        if (!cancelled) setUserSearchBusy(false);
      }
    }, 300);
    return () => { cancelled = true; window.clearTimeout(timer); };
  }, [modal, newName, user?.email]);
  const current = chats.find((c) => c.id === active);
  const ordered = [...chats].sort(
    (a, b) => (b.messages.at(-1)?.at || 0) - (a.messages.at(-1)?.at || 0),
  );
  const filtered = ordered.filter((c) => c.name.toLowerCase().includes(query.toLowerCase()));
  // Load server-backed conversations once after authentication. New conversations
  // and messages are delivered through the authenticated WebSocket connection.
  useEffect(() => {
    if (!user) return;
    let cancelled = false;
    (async () => {
      try {
        const items = await apiRequest("/conversations");
        if (cancelled) return;
        setChats((old) => {
          const previous = new Map(old.filter((c) => c.serverId).map((c) => [c.serverId, c]));
          const serverChats = items.map((item) => ({ ...previous.get(item.id), id: `server-${item.id}`, serverId: item.id, name: item.name, email: item.email, group: false, avatar: item.name.slice(0,2).toUpperCase(), color: "#638eaa", online: previous.get(item.id)?.online || false, lastSeenAt: previous.get(item.id)?.lastSeenAt || null, messages: previous.get(item.id)?.messages || [] }));
          return [...serverChats, ...old.filter((c) => c.group && !c.serverId)];
        });
        setActive((oldActive) => oldActive || (items[0] ? `server-${items[0].id}` : null));
        const emails = [...new Set(items.map((item) => item.email).filter(Boolean))];
        if (emails.length) {
          try {
            const statuses = await apiRequest(`/presence?emails=${encodeURIComponent(emails.join(","))}`);
            if (!cancelled) {
              const byEmail = new Map(statuses.map((status) => [status.email.toLowerCase(), status]));
              setChats((old) => old.map((chat) => {
                const status = byEmail.get(chat.email?.toLowerCase());
                return status ? { ...chat, online: status.online, lastSeenAt: status.lastSeenAt } : chat;
              }));
            }
          } catch (presenceError) { console.warn("Could not load ChatSpace presence", presenceError); }
        }
        setChatError("");
      } catch (err) { if (!cancelled) setChatError(err.message); }
    })();
    return () => { cancelled = true; };
  }, [user?.email]);

  // Fetch history when a conversation is opened; no recurring HTTP polling.
  useEffect(() => {
    if (!user || !current?.serverId) return;
    let cancelled = false;
    (async () => {
      try {
        const rows = await apiRequest(`/conversations/${current.serverId}/messages`);
        if (cancelled) return;
        const history = rows.map((m) => ({ id: String(m.id), serverId: m.id, from: m.senderEmail.toLowerCase() === user.email.toLowerCase() ? "me" : "them", text: m.text, at: new Date(m.at).getTime() }));
        setChats((old) => old.map((chat) => {
          if (chat.serverId !== current.serverId) return chat;
          const byId = new Map(history.map((m) => [String(m.serverId), m]));
          chat.messages.forEach((m) => { if (m.serverId && !byId.has(String(m.serverId))) byId.set(String(m.serverId), m); });
          return { ...chat, messages: [...byId.values()].sort((a, b) => a.at - b.at) };
        }));
        setChatError("");
      } catch (err) { if (!cancelled) setChatError(err.message); }
    })();
    return () => { cancelled = true; };
  }, [user?.email, current?.serverId]);

  // Authenticated STOMP over the browser's native WebSocket API. The server
  // pushes saved messages to both participants; there is no message polling.
  useEffect(() => {
    if (!user) return;
    const token = localStorage.getItem("cs-token");
    if (!token) return;
    let socket = null;
    let reconnectTimer = null;
    let stopped = false;
    let connected = false;
    const processEvent = async (event) => {
      const incoming = { id: String(event.id), serverId: event.id, from: event.senderEmail.toLowerCase() === user.email.toLowerCase() ? "me" : "them", text: event.text, at: new Date(event.at).getTime() };
      const known = chatsRef.current.some((chat) => chat.serverId === event.conversationId);
      if (known) {
        setChats((old) => old.map((chat) => {
          if (chat.serverId !== event.conversationId) return chat;
          const messages = chat.messages.some((m) => String(m.serverId || m.id) === String(event.id)) ? chat.messages : [...chat.messages, incoming];
          return { ...chat, messages: messages.sort((a, b) => a.at - b.at) };
        }));
      } else {
        const items = await apiRequest("/conversations");
        const match = items.find((item) => item.id === event.conversationId);
        if (match) setChats((old) => {
          const existing = old.find((chat) => chat.serverId === match.id);
          if (existing) return old.map((chat) => chat.serverId === match.id ? { ...chat, messages: chat.messages.some((m) => String(m.serverId || m.id) === String(event.id)) ? chat.messages : [...chat.messages, incoming] } : chat);
          return [{ id: `server-${match.id}`, serverId: match.id, name: match.name, email: match.email, group: false, avatar: match.name.slice(0,2).toUpperCase(), color: "#638eaa", online: false, messages: [incoming] }, ...old];
        });
      }
    };
    const connect = () => {
      if (stopped) return;
      socket = new WebSocket(import.meta.env.VITE_WS_URL || "ws://localhost:8080/ws");
      socket.onopen = () => {
        socket.send(`CONNECT\naccept-version:1.2\nheart-beat:10000,10000\nAuthorization:Bearer ${token}\n\n\0`);
      };
      socket.onmessage = (message) => {
        const frame = String(message.data);
        if (!frame.trim()) return; // STOMP heartbeat
        const separator = frame.indexOf("\n\n");
        if (separator < 0) return;
        const headers = frame.slice(0, separator).split(/\r?\n/);
        const command = headers[0];
        if (command === "CONNECTED") {
          connected = true;
          socket.send("SUBSCRIBE\nid:chatspace-messages\ndestination:/user/queue/messages\nack:auto\n\n\0");
          socket.send("SUBSCRIBE\nid:chatspace-presence\ndestination:/user/queue/presence\nack:auto\n\n\0");
          socket.send("SUBSCRIBE\nid:chatspace-statuses\ndestination:/user/queue/statuses\nack:auto\n\n\0");
          const knownEmails = [...new Set(chatsRef.current.filter((chat) => chat.serverId).map((chat) => chat.email).filter(Boolean))];
          if (knownEmails.length) {
            apiRequest(`/presence?emails=${encodeURIComponent(knownEmails.join(","))}`).then((statuses) => {
              const byEmail = new Map(statuses.map((status) => [status.email.toLowerCase(), status]));
              setChats((old) => old.map((chat) => {
                const status = byEmail.get(chat.email?.toLowerCase());
                return status ? { ...chat, online: status.online, lastSeenAt: status.lastSeenAt } : chat;
              }));
            }).catch((err) => console.warn("Could not refresh ChatSpace presence", err));
          }
          setChatError("");
        } else if (command === "MESSAGE") {
          const body = frame.slice(separator + 2).replace(/\0$/, "");
          try {
            const payload = JSON.parse(body);
            const destination = headers.find((header) => header.toLowerCase().startsWith("destination:"))?.slice("destination:".length);
            if (destination?.includes("statuses")) {
              window.dispatchEvent(new CustomEvent("chatspace-status-updated", { detail: payload }));
            } else if (destination === "/user/queue/presence") {
              setChats((old) => old.map((chat) => chat.email?.toLowerCase() === payload.email?.toLowerCase()
                ? { ...chat, online: Boolean(payload.online), lastSeenAt: payload.lastSeenAt || null }
                : chat));
            } else {
              processEvent(payload).catch((err) => console.error("Could not process live ChatSpace message", err));
            }
          } catch (err) { console.error("Invalid live ChatSpace event", err); }
        } else if (command === "ERROR") {
          setChatError("Live connection authentication failed. Please sign in again.");
          socket.close();
        }
      };
      socket.onerror = () => setChatError("Live connection unavailable. Chat messages may not update until the connection is restored.");
      socket.onclose = () => {
        connected = false;
        if (!stopped) reconnectTimer = window.setTimeout(connect, 5000);
      };
    };
    connect();
    const heartbeat = window.setInterval(() => {
      if (connected && socket?.readyState === WebSocket.OPEN) socket.send("\n");
    }, 10000);
    return () => {
      stopped = true;
      window.clearTimeout(reconnectTimer);
      window.clearInterval(heartbeat);
      if (socket?.readyState === WebSocket.OPEN) socket.close(1000, "User signed out or component unmounted");
    };
  }, [user?.email]);
  function mergeImportedContacts(imported) {
    const normalized = imported
      .map((item) => ({
        name: (item.name || item.tel?.[0] || item.email?.[0] || "Unnamed contact").trim(),
        tel: [...new Set((item.tel || []).map((value) => value.trim()).filter(Boolean))],
        email: [...new Set((item.email || []).map((value) => value.trim()).filter(Boolean))],
      }))
      .filter((item) => item.tel.length || item.email.length || item.name);
    setContacts((old) => {
      const byKey = new Map(old.map((item) => [contactKey(item), item]));
      normalized.forEach((item) => byKey.set(contactKey(item), item));
      return [...byKey.values()];
    });
    setContactNotice(`${normalized.length} contact${normalized.length === 1 ? "" : "s"} imported. Contacts are saved in this browser.`);
  }
  function parseVCard(text) {
    // vCard 3.0/4.0 line folding: continuation lines begin with a space or tab.
    const unfolded = text.replace(/\r?\n[ \t]/g, "");
    const blocks = unfolded.split(/BEGIN:VCARD/i).slice(1);
    return blocks.map((block) => {
      const lines = block.split(/\r?\n/);
      const item = { name: "", tel: [], email: [] };
      for (const line of lines) {
        const colon = line.indexOf(":");
        if (colon < 0) continue;
        const key = line.slice(0, colon).split(";")[0].toUpperCase();
        const value = line.slice(colon + 1).trim().replace(/\\n/gi, " ").replace(/\\,/g, ",").replace(/\\;/g, ";");
        if (key === "FN") item.name = value;
        else if (key === "TEL" && value) item.tel.push(value);
        else if (key === "EMAIL" && value) item.email.push(value);
      }
      if (!item.name) item.name = item.tel[0] || item.email[0] || "Unnamed contact";
      return item;
    }).filter((item) => item.tel.length || item.email.length);
  }
  async function handleContactsFile(event) {
    const pickedFile = event.target.files?.[0];
    if (!pickedFile) return;
    try {
      const imported = parseVCard(await pickedFile.text());
      if (!imported.length) {
        setContactNotice("No contacts found. Please choose a valid .vcf or .vcard export.");
      } else {
        mergeImportedContacts(imported);
      }
    } catch {
      setContactNotice("Could not read this contact file. Please try another .vcf file.");
    } finally {
      event.target.value = "";
    }
  }
  async function importDeviceContacts() {
    setContactNotice("");
    // Android's native Contact Picker is exposed only by supported browsers
    // in a secure context (HTTPS, or localhost during development).
    const secure = window.isSecureContext;
    const pickerAvailable =
      "contacts" in navigator &&
      navigator.contacts &&
      typeof navigator.contacts.select === "function";

    if (!secure) {
      setContactNotice(
        "Phone contacts require a secure HTTPS website. Open ChatSpace in Chrome on Android using its HTTPS address (not an HTTP local-network IP)."
      );
      return;
    }
    if (!pickerAvailable) {
      setContactNotice(
        "This browser does not provide the Android Contact Picker. Open this page in the latest Google Chrome on your Android phone, then tap Import device contacts."
      );
      return;
    }
    try {
      const supported = await navigator.contacts.getProperties();
      const properties = ["name", "tel", "email"].filter((key) => supported.includes(key));
      if (!properties.length) {
        setContactNotice("This browser does not expose contact fields. Update Chrome and try again.");
        return;
      }
      const picked = await navigator.contacts.select(properties, { multiple: true });
      mergeImportedContacts(picked.map((item) => ({
        name: item.name?.[0] || item.tel?.[0] || item.email?.[0] || "Unnamed contact",
        tel: item.tel || [],
        email: item.email || [],
      })));
    } catch (err) {
      if (err?.name === "AbortError") return;
      setContactNotice(
        err?.name === "SecurityError"
          ? "Contact access was blocked. Open ChatSpace in Chrome on Android over HTTPS and tap Import again."
          : "Could not open phone contacts. Check Chrome permissions and try again."
      );
    }
  }
  function addManualContact() {
    const value = manualContact.trim();
    if (!value) return;
    const email = value.includes("@") ? [value] : [];
    const tel = value.includes("@") ? [] : [value];
    const item = { name: value, email, tel };
    setContacts((old) => {
      const key = contactKey(item);
      return old.some((contact) => contactKey(contact) === key) ? old : [...old, item];
    });
    setManualContact("");
    setContactNotice("Contact added.");
  }
  async function send(e) {
    e?.preventDefault();
    if (!text.trim() || !current) return;
    if (!current.serverId) { setChatError("Start a conversation with a registered ChatSpace user's email first."); return; }
    const outgoing = text.trim();
    setText(""); setEditId(null); setEmoji(false); setChatError("");
    try {
      const saved = await apiRequest(`/conversations/${current.serverId}/messages`, { method: "POST", body: JSON.stringify({ text: outgoing }) });
      setChats((old) => old.map((c) => c.id === active ? {
        ...c,
        messages: c.messages.some((m) => String(m.serverId || m.id) === String(saved.id))
          ? c.messages
          : [...c.messages, { id: String(saved.id), serverId: saved.id, from: "me", text: saved.text, at: new Date(saved.at).getTime() }],
      } : c));
    } catch (err) { setText(outgoing); setChatError(err.message); }
  }
  async function startChat() {
    const recipientEmail = (selectedContact?.email?.[0] || manualContact.trim() || (newName.includes("@") ? newName.trim() : "")).toLowerCase();
    if (!recipientEmail || !recipientEmail.includes("@")) {
      setChatError("Enter the email address of another registered ChatSpace user."); return;
    }
    try {
      const item = await apiRequest("/conversations/direct", { method: "POST", body: JSON.stringify({ recipientEmail }) });
      const chat = { id: `server-${item.id}`, serverId: item.id, name: item.name, email: item.email, group: false, avatar: item.name.slice(0,2).toUpperCase(), color: "#638eaa", online: false, lastSeenAt: null, messages: [] };
      setChats((old) => [chat, ...old.filter((c) => c.serverId !== item.id)]);
      try {
        const statuses = await apiRequest(`/presence?emails=${encodeURIComponent(item.email)}`);
        if (statuses[0]) setChats((old) => old.map((entry) => entry.serverId === item.id
          ? { ...entry, online: statuses[0].online, lastSeenAt: statuses[0].lastSeenAt }
          : entry));
      } catch (presenceError) { console.warn("Could not load new conversation presence", presenceError); }
      setActive(chat.id); setNewName(""); setManualContact(""); setSelectedContact(null); setSelected([]); setModal(""); setMobileChat(true); setChatError("");
    } catch (err) { setChatError(err.message); }
  }
  function makeGroup() {
    if (!newName.trim() || selected.length < 2) return;
    const id = uid();
    setChats((old) => [
      {
        id,
        name: newName.trim(),
        group: true,
        avatar: "GR",
        color: "#659c92",
        online: false,
        participants: contacts.filter((contact) => selected.includes(contactKey(contact))).map((contact) => ({
          name: contact.name,
          phone: contact.tel?.[0] || "",
          email: contact.email?.[0] || "",
        })),
        messages: [],
      },
      ...old,
    ]);
    setActive(id);
    setModal("");
    setNewName("");
    setSelected([]);
    setMobileChat(true);
  }
  async function forwardToChat(targetId) {
    if (!forwardMessage || !targetId) return;
    const { attachment, ...forwardableMessage } = forwardMessage;
    let attachmentId = forwardMessage.attachmentId;
    // Upgrade older messages that stored media as large data URLs.
    if (attachment && !attachmentId && attachment.startsWith("data:")) {
      attachmentId = uid();
      try {
        await saveChatMedia(attachmentId, dataUrlToBlob(attachment));
      } catch {
        alert("Could not forward this attachment because browser storage is full.");
        return;
      }
    }
    const forwarded = {
      ...forwardableMessage,
      ...(attachmentId ? { attachmentId } : {}),
      id: uid(),
      from: "me",
      at: Date.now(),
      forwarded: true,
      originalFrom: forwardMessage.from === "me" ? user.name : current?.name || "ChatSpace user",
    };
    setChats((old) =>
      old.map((chat) =>
        chat.id === targetId
          ? { ...chat, messages: [...chat.messages, forwarded] }
          : chat,
      ),
    );
    setActive(targetId);
    setMobileChat(true);
    setForwardMessage(null);
    setModal("");
  }
  function removeMessage(id) {
    setChats((old) =>
      old.map((c) =>
        c.id === active ? { ...c, messages: c.messages.filter((m) => m.id !== id) } : c,
      ),
    );
  }
  async function attach(e) {
    const f = e.target.files?.[0];
    if (!f || !current) return;
    if (f.size > 25 * 1024 * 1024) {
      alert("Attachments must be smaller than 25 MB.");
      e.target.value = "";
      return;
    }
    const attachmentId = uid();
    try {
      await saveChatMedia(attachmentId, f);
      setChats((old) =>
        old.map((c) =>
          c.id === active
            ? {
                ...c,
                messages: [
                  ...c.messages,
                  {
                    id: uid(),
                    from: "me",
                    text: f.name,
                    attachmentId,
                    mime: f.type,
                    at: Date.now(),
                  },
                ],
              }
            : c,
        ),
      );
    } catch {
      alert("Could not save this attachment. Check available browser storage.");
    } finally {
      e.target.value = "";
    }
  }
  if (!user)
    return (
      <div className={"login " + theme}>
        <form
          className="login-card"
          onSubmit={async (e) => {
            e.preventDefault();
            setAuthError("");
            setAuthBusy(true);
            try {
              const result = await authRequest(authMode === "register" ? "/auth/register" : "/auth/login", {
                name: draftName.trim(), email: draftEmail.trim(), password: draftPassword,
              });
              saveSession(result);
              setUser(result.user);
            } catch (error) {
              setAuthError(error.message || "Unable to authenticate. Check that the backend is running.");
            } finally { setAuthBusy(false); }
          }}
        >
          <div className="brand-logo">
            <MessageCircle size={34} />
          </div>
          <h1>Welcome to ChatSpace</h1>
          <p>A friendly chat experience. Sign in to continue.</p>
          {authMode === "register" && <label>
            Your name
            <input
              required
              maxLength={40}
              placeholder="e.g. Alex Morgan"
              value={draftName}
              onChange={(e) => setDraftName(e.target.value)}
            />
          </label>}
          <label>
            Email address
            <input
              required
              type="email"
              placeholder="alex@example.com"
              value={draftEmail}
              onChange={(e) => setDraftEmail(e.target.value)}
            />
          </label>
          <label>
            Password
            <input required type="password" minLength={8} autoComplete={authMode === "register" ? "new-password" : "current-password"} placeholder="At least 8 characters" value={draftPassword} onChange={(e) => setDraftPassword(e.target.value)} />
          </label>
          {authError && <p className="contact-notice" role="alert">{authError}</p>}
          <button className="primary" type="submit" disabled={authBusy}>
            {authBusy ? "Please wait..." : authMode === "register" ? "Create account" : "Sign in"}
          </button>
          <small>{authMode === "register" ? "Already registered? " : "New to ChatSpace? "}<button type="button" className="auth-switch" onClick={() => { setAuthMode(authMode === "register" ? "login" : "register"); setAuthError(""); }}> {authMode === "register" ? "Sign in" : "Create an account"}</button></small>
        </form>
      </div>
    );
  return (
    <div className={"app " + theme}>
      <div className="shell">
        <aside className={"sidebar " + (mobileChat ? "mobile-hide" : "")}>
          <div className="sidebar-head">
            <div className="identity">
              <Avatar name={user.name} color="#008f78" size={43} />
              <div>
                <strong>Chats</strong>
                <small>{user.name}</small>
              </div>
            </div>
            <div className="actions">
              <button title="New chat" onClick={() => setModal("new")}>
                <Plus />
              </button>
              <button title="Settings" onClick={() => setModal("settings")}>
                <Settings />
              </button>
            </div>
          </div>
          <input
            ref={contactsFile}
            type="file"
            accept=".vcf,.vcard,text/vcard,text/x-vcard"
            hidden
            onChange={handleContactsFile}
            aria-label="Import contacts file"
          />
          <div className="search">
            <Search size={19} />
            <input
              aria-label="Search chats"
              placeholder="Search conversations"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </div>
          <button className="new-group" onClick={() => setModal("group")}>
            <Users size={17} /> Create new group
          </button>
          <button className="new-group" onClick={importDeviceContacts}>
            <Users size={17} /> Import device contacts
          </button>
          {contactNotice && <p className="contact-notice">{contactNotice}</p>}
          <button className="new-group status-entry" onClick={() => setStatusOpen(true)}>
            <CircleDashed size={19} /> Status updates
            <span className="status-count">Add / view</span>
          </button>
          <div className="chat-list">
            {filtered.length ? (
              filtered.map((c) => (
                <button
                  key={c.id}
                  className={"chat-row " + (active === c.id ? "selected" : "")}
                  onClick={() => {
                    setActive(c.id);
                    setMobileChat(true);
                    setMenu(false);
                  }}
                >
                  <Avatar name={c.name} color={c.color} size={49} />
                  <div className="chat-preview">
                    <div className="chat-line">
                      <strong>{c.name}</strong>
                      <time>{c.messages.length ? time(c.messages.at(-1).at) : ""}</time>
                    </div>
                    <div className="chat-line">
                      <span>{c.messages.at(-1)?.text || "Start a conversation"}</span>
                      {c.group && <Users size={14} />}
                    </div>
                  </div>
                </button>
              ))
            ) : (
              <p className="empty-list">No conversations found</p>
            )}
          </div>
          <div className="sidebar-foot">ChatSpace • Server-backed messaging</div>
        </aside>
        <main className={"main " + (!mobileChat ? "mobile-hide" : "")}>
          {current ? (
            <>
              <header className="conversation-head">
                <button
                  className="back"
                  title="Back to chats"
                  onClick={() => setMobileChat(false)}
                >
                  <ArrowLeft />
                </button>
                <Avatar name={current.name} color={current.color} />
                <div className="conversation-title">
                  <strong>{current.name}</strong>
                  <small>
                    {current.group
                      ? `${current.participants?.length || 3} participants`
                      : current.online
                        ? "Online"
                        : lastSeenLabel(current.lastSeenAt, presenceClock)}
                  </small>
                </div>
                <button title="Conversation menu" onClick={() => setMenu(!menu)}>
                  <MoreVertical />
                </button>
                {menu && (
                  <div className="dropdown">
                    <button
                      onClick={() => {
                        setChats((old) =>
                          old.map((c) => (c.id === active ? { ...c, messages: [] } : c)),
                        );
                        setMenu(false);
                      }}
                    >
                      <Trash2 size={16} /> Clear conversation
                    </button>
                    <button
                      onClick={() => {
                        setChats((old) => old.filter((c) => c.id !== active));
                        setActive(chats.find((c) => c.id !== active)?.id || null);
                        setMobileChat(false);
                        setMenu(false);
                      }}
                    >
                      <X size={16} /> Remove chat
                    </button>
                  </div>
                )}
              </header>
              <section className="messages" onClick={() => setMenu(false)}>
                {chatError && <div className="contact-notice">{chatError}</div>}
                <div className="date-label">Messages</div>
                {!current.messages.length && (
                  <div className="empty-conversation">
                    Say hello to start the conversation 👋
                  </div>
                )}
                {current.messages.map((m) => (
                  <div
                    key={m.id}
                    className={"bubble-row " + (m.from === "me" ? "mine" : "theirs")}
                  >
                    <div className="bubble">
                      {m.forwarded && <div className="forwarded-label"><Forward size={12} /> Forwarded</div>}
                      {(m.attachmentId || m.attachment) &&
                        (m.mime?.startsWith("image/") ? (
                          <img className="attachment-image" src={attachmentUrls[m.attachmentId] || m.attachment || ""} alt={m.text} />
                        ) : (
                          <a className="attachment-link" href={attachmentUrls[m.attachmentId] || m.attachment || "#"} download={m.text}>
                            <Download size={16} /> {m.text}
                          </a>
                        ))}
                      {(!(m.attachmentId || m.attachment) || m.mime?.startsWith("image/")) && (
                        <div className="bubble-text">{!m.attachment ? m.text : m.text}</div>
                      )}
                      <div className="message-meta">
                        {m.edited ? "edited · " : ""}
                        {time(m.at)}
                        {m.from === "me" && <CheckCheck size={14} />}
                      </div>
                      <div className="message-tools">
                        <button
                          title="Forward message"
                          aria-label="Forward message"
                          onClick={() => {
                            setForwardMessage(m);
                            setModal("forward");
                          }}
                        >
                          <Forward size={13} />
                        </button>
                        {m.from === "me" && (
                          <>
                            <button
                              title="Edit"
                              onClick={() => {
                                setText(m.text);
                                setEditId(m.id);
                              }}
                              disabled={!!(m.attachmentId || m.attachment)}
                            >
                              <Pencil size={13} />
                            </button>
                            <button title="Delete" onClick={() => removeMessage(m.id)}>
                              <Trash2 size={13} />
                            </button>
                          </>
                        )}
                      </div>
                    </div>
                  </div>
                ))}
                <div ref={bottom} />
              </section>
              <form className="composer" onSubmit={send}>
                <input ref={file} type="file" hidden onChange={attach} />
                <button
                  type="button"
                  title="Attach file"
                  onClick={() => file.current?.click()}
                >
                  <Paperclip />
                </button>
                <div className="emoji-wrap">
                  <button type="button" title="Emoji" onClick={() => setEmoji(!emoji)}>
                    <Smile />
                  </button>
                  {emoji && (
                    <div className="emoji-picker">
                      {[
                        "😀",
                        "😂",
                        "😍",
                        "👍",
                        "❤️",
                        "🎉",
                        "🚀",
                        "👋",
                        "😊",
                        "🔥",
                        "🙏",
                        "✅",
                      ].map((e) => (
                        <button
                          type="button"
                          key={e}
                          onClick={() => {
                            setText((t) => t + e);
                            setEmoji(false);
                          }}
                        >
                          {e}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
                <input
                  aria-label="Message"
                  placeholder={editId ? "Edit message..." : "Type a message"}
                  value={text}
                  onChange={(e) => setText(e.target.value)}
                />
                {editId && (
                  <button
                    type="button"
                    title="Cancel edit"
                    onClick={() => {
                      setEditId(null);
                      setText("");
                    }}
                  >
                    <X />
                  </button>
                )}
                <button className="send" type="submit" disabled={!text.trim()} title="Send">
                  <Send size={20} />
                </button>
              </form>
            </>
          ) : (
            <div className="welcome">
              <MessageCircle size={65} />
              <h2>ChatSpace</h2>
              <p>Select a conversation or start a new chat.</p>
              {chatError && <p className="contact-notice">{chatError}</p>}
            </div>
          )}
        </main>
      </div>
      {statusOpen && <StatusPanel user={user} onClose={() => setStatusOpen(false)} />}
      {modal && (
        <div
          className="overlay"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setModal("");
          }}
        >
          <div className="dialog">
            <div className="dialog-title">
              <h2>
                {modal === "new"
                  ? "New conversation"
                  : modal === "group"
                    ? "Create group"
                    : "Settings"}
              </h2>
              <button title="Close" onClick={() => setModal("")}>
                <X />
              </button>
            </div>
            {modal === "forward" ? (
              <>
                <p className="forward-help">Choose a person or group to forward this message to.</p>
                <div className="forward-list">
                  {chats.filter((chat) => chat.id !== active).map((chat) => (
                    <button
                      className="forward-chat-option"
                      key={chat.id}
                      onClick={() => forwardToChat(chat.id)}
                    >
                      <Avatar name={chat.name} color={chat.color} size={39} />
                      <span>
                        <strong>{chat.name}</strong>
                        <small>{chat.group ? "Group" : "Direct message"}</small>
                      </span>
                      <Forward size={17} />
                    </button>
                  ))}
                  {!chats.some((chat) => chat.id !== active) && (
                    <p className="empty-list">Create another chat or group first.</p>
                  )}
                </div>
              </>
            ) : modal === "settings" ? (
              <>
                <div className="setting-profile">
                  <Avatar name={user.name} color="#008f78" size={56} />
                  <div>
                    <strong>{user.name}</strong>
                    <small>{user.email}</small>
                  </div>
                </div>
                <button
                  className="setting-row"
                  onClick={() => setTheme(theme === "light" ? "dark" : "light")}
                >
                  {theme === "light" ? <Moon /> : <Sun />} Switch to{" "}
                  {theme === "light" ? "dark" : "light"} mode
                </button>
                <button
                  className="setting-row danger"
                  onClick={() => {
                    clearSession();
                    setUser(null);
                    setModal("");
                    setMobileChat(false);
                  }}
                >
                  <LogOut /> Sign out
                </button>
                <p className="hint">
                  Your account session has been cleared from this browser.
                </p>
              </>
            ) : (
              <>
                <label className="field-label">
                  {modal === "new" ? "Start a conversation" : "Group name"}
                  <input
                    autoFocus
                    maxLength={60}
                    placeholder={
                      modal === "new" ? "Enter registered user email" : "Enter a group name"
                    }
                    value={newName}
                    onChange={(e) => { setNewName(e.target.value); setSelectedContact(null); }}
                  />
                </label>
                {modal === "new" && (
                  <div className="suggestions">
                    <small>Registered ChatSpace users</small>
                    {userSearchBusy && <p className="hint">Searching registered users...</p>}
                    {userSearchError && <p className="contact-notice" role="alert">{userSearchError}</p>}
                    {!userSearchBusy && newName.trim().length >= 2 && !userSearchError && registeredUsers.length === 0 && (
                      <p className="hint">No matching registered users found. Check the name or email address.</p>
                    )}
                    {registeredUsers.map((person) => (
                      <button
                        type="button"
                        key={person.email}
                        className={selectedContact?.email?.[0]?.toLowerCase() === person.email?.toLowerCase() ? "contact-selected" : ""}
                        onClick={() => {
                          setSelectedContact({ name: person.name, email: [person.email], tel: [] });
                          setNewName(person.name);
                          setManualContact("");
                          setChatError("");
                        }}
                      >
                        <Avatar name={person.name} size={34} />
                        <span>{person.name}<small>{person.email}</small></span>
                      </button>
                    ))}
                  </div>
                )}
                <div className="suggestions">
                  <div className="contact-picker-actions">
                    <button type="button" onClick={importDeviceContacts}>
                      <Users size={15} /> Import from device
                    </button>
                  </div>
                  {contacts.length ? (
                    <>
                      <small>{modal === "new" ? "Imported contacts" : "Select at least two participants"}</small>
                      {contacts
                        .filter((contact) =>
                          `${contact.name} ${contact.tel?.join(" ") || ""} ${contact.email?.join(" ") || ""}`
                            .toLowerCase().includes(newName.toLowerCase())
                        )
                        .map((contact) => {
                          const key = contactKey(contact);
                          return modal === "new" ? (
                            <button
                              type="button"
                              key={key}
                              className={selectedContact && contactKey(selectedContact) === key ? "contact-selected" : ""}
                              onClick={() => {
                                setSelectedContact(contact);
                                setNewName(contact.name);
                              }}
                            >
                              <Avatar name={contact.name} size={34} />
                              <span>{contact.name}<small>{contact.tel?.[0] || contact.email?.[0] || ""}</small></span>
                            </button>
                          ) : (
                            <label className="person-option" key={key}>
                              <input
                                type="checkbox"
                                checked={selected.includes(key)}
                                onChange={() =>
                                  setSelected((old) =>
                                    old.includes(key) ? old.filter((item) => item !== key) : [...old, key]
                                  )
                                }
                              />
                              <span>{contact.name}<small>{contact.tel?.[0] || contact.email?.[0] || ""}</small></span>
                            </label>
                          );
                        })}
                    </>
                  ) : (
                    <p className="hint">No contacts imported yet. On Android, open ChatSpace in the latest Google Chrome over HTTPS, then use Import from device.</p>
                  )}
                  {modal === "new" && (
                    <div className="manual-contact-row">
                      <input
                        value={manualContact}
                        onChange={(e) => setManualContact(e.target.value)}
                        placeholder="Enter registered ChatSpace user email"
                        aria-label="Contact phone number or email"
                      />
                    </div>
                  )}
                  {contactNotice && <p className="contact-notice">{contactNotice}</p>}
                </div>
                <button
                  className="primary"
                  disabled={modal === "group" ? (!newName.trim() || selected.length < 2) : (!selectedContact?.email?.[0] && !newName.trim() && !manualContact.trim())}
                  onClick={modal === "group" ? makeGroup : startChat}
                >
                  {modal === "group" ? "Create group" : "Start chat"}
                </button>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
