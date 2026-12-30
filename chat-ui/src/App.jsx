import StatusPanel from "./StatusPanel.jsx";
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
  const [newName, setNewName] = useState("");
  const [selected, setSelected] = useState([]);
  const [editId, setEditId] = useState(null);
  const [forwardMessage, setForwardMessage] = useState(null);
  const [attachmentUrls, setAttachmentUrls] = useState({});
  const [emoji, setEmoji] = useState(false);
  const bottom = useRef(null);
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
  const current = chats.find((c) => c.id === active);
  const ordered = [...chats].sort(
    (a, b) => (b.messages.at(-1)?.at || 0) - (a.messages.at(-1)?.at || 0),
  );
  const filtered = ordered.filter((c) => c.name.toLowerCase().includes(query.toLowerCase()));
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
  function send(e) {
    e?.preventDefault();
    if (!text.trim() || !current) return;
    const msg = { id: uid(), from: "me", text: text.trim(), at: Date.now() };
    setChats((old) =>
      old.map((c) =>
        c.id === active
          ? {
              ...c,
              messages: editId
                ? c.messages.map((m) =>
                    m.id === editId ? { ...m, text: text.trim(), edited: true } : m,
                  )
                : [...c.messages, msg],
            }
          : c,
      ),
    );
    setText("");
    setEditId(null);
    setEmoji(false);
  }
  function startChat() {
    const contact = selectedContact;
    const name = contact?.name || manualContact.trim() || newName.trim();
    if (!name) return;
    const idKey = contact ? contactKey(contact) : "";
    const existing = chats.find((c) =>
      (idKey && c.contactKey === idKey) || c.name.toLowerCase() === name.toLowerCase()
    );
    if (existing) {
      setActive(existing.id);
    } else {
      const id = uid();
      setChats((old) => [
        {
          id,
          name,
          group: false,
          avatar: name.slice(0, 2).toUpperCase(),
          color: "#638eaa",
          online: false,
          ...(contact ? { contactKey: idKey, phone: contact.tel?.[0], email: contact.email?.[0] } : {}),
          messages: [],
        },
        ...old,
      ]);
      setActive(id);
    }
    setNewName("");
    setManualContact("");
    setSelectedContact(null);
    setSelected([]);
    setModal("");
    setMobileChat(true);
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
          onSubmit={(e) => {
            e.preventDefault();
            if (draftName.trim() && draftEmail.includes("@"))
              setUser({ name: draftName.trim(), email: draftEmail.trim() });
          }}
        >
          <div className="brand-logo">
            <MessageCircle size={34} />
          </div>
          <h1>Welcome to ChatSpace</h1>
          <p>A friendly chat experience. Sign in to explore the UI demo.</p>
          <label>
            Your name
            <input
              required
              maxLength={40}
              placeholder="e.g. Alex Morgan"
              value={draftName}
              onChange={(e) => setDraftName(e.target.value)}
            />
          </label>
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
          <button className="primary" type="submit">
            Continue to chats
          </button>
          <small>Demo only: no password or real authentication yet.</small>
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
          <div className="sidebar-foot">ChatSpace UI demo • Local data only</div>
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
                        : "Last seen recently"}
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
                    setUser(null);
                    setModal("");
                    setMobileChat(false);
                  }}
                >
                  <LogOut /> Sign out
                </button>
                <p className="hint">
                  Chats stay in this browser. Sign out is for demo purposes only.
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
                      modal === "new" ? "Search imported contacts by name" : "Enter a group name"
                    }
                    value={newName}
                    onChange={(e) => setNewName(e.target.value)}
                  />
                </label>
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
                        placeholder="Or enter phone number / email"
                        aria-label="Contact phone number or email"
                      />
                    </div>
                  )}
                  {contactNotice && <p className="contact-notice">{contactNotice}</p>}
                </div>
                <button
                  className="primary"
                  disabled={modal === "group" ? (!newName.trim() || selected.length < 2) : (!newName.trim() && !manualContact.trim())}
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
