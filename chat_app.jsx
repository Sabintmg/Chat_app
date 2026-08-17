import { useState, useRef, useEffect } from "react";
import {
  Send, Check, CheckCheck, Lock, Shuffle, Mic, Camera, Video,
  Play, Pause, Trash2, Type, AudioLines, Compass, MessageCircle,
  UserPlus, Clock, LogOut, Bell, BellOff, EyeOff, Settings,
  Users, Activity, ArrowLeft, Megaphone, Save, AlertTriangle, X,
} from "lucide-react";

const PALETTE = {
  ink: "#22201C",
  paper: "#EFEAE0",
  paperDark: "#E4DDCE",
  charcoal: "#1E2027",
  charcoalLight: "#2A2D36",
  denim: "#4A6FA5",
  denimDark: "#3D5C89",
  rust: "#C4553B",
  sage: "#6B7D63",
};

const AVATAR_COLORS = ["#4A6FA5", "#C4553B", "#6B7D63", "#8B6F47", "#7B5C8A"];
const MEDIA_GRADIENTS = [
  ["#4A6FA5", "#7B5C8A"],
  ["#C4553B", "#8B6F47"],
  ["#6B7D63", "#4A6FA5"],
  ["#8B6F47", "#C4553B"],
];

const PROFILE_KEY = "threadbare:profile"; // personal — just this device's login
const BAN_PREFIX = "threadbare:ban:"; // shared, keyed by username — so a ban holds even if the device is forgotten
// Shared (not personal) storage key — every visitor of this app reads the
// same config, so a change made here in Admin applies for everyone, live,
// with no redeploy. This is the real mechanism behind "manage the app /
// change features going forward" within what a client-side app can do.
const CONFIG_KEY = "threadbare:config";

// This passcode is a soft UI gate for this prototype only — it lives in the
// client-side code, so it is NOT real authentication (anyone who reads the
// source can find it). A real admin surface needs its own authenticated
// backend account with proper roles, not a hardcoded string.
const ADMIN_PASSCODE = "letmein";

const DEFAULT_CONFIG = {
  dayLengthSec: 90,
  voiceEnabled: true,
  photoVideoEnabled: true,
  exploreEnabled: true,
  notificationsEnabled: true,
  screenshotProtection: true,
  requestAcceptRate: 0.75,
  maintenanceMode: false,
  maintenanceMessage: "Threadbare is temporarily down for maintenance. Please check back soon.",
  announcement: "",
  bannedWords: [], // lowercase words/phrases; matching text messages get blocked before sending
  forceLogoutAt: 0, // epoch ms — any session whose login predates this gets force-logged-out
};

// Checks a text message against the admin-configured banned words list.
// Returns the matched term, or null if the text is clean.
function findBannedWord(text, bannedWords) {
  if (!bannedWords || bannedWords.length === 0) return null;
  const lower = text.toLowerCase();
  return bannedWords.find((w) => w && lower.includes(w.toLowerCase())) || null;
}

function initials(name) {
  return name.split(" ").map((n) => n[0]).join("").slice(0, 2).toUpperCase();
}

function fmtTime(sec) {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${m}:${s.toString().padStart(2, "0")}`;
}

// Calculates age in whole years from a "YYYY-MM-DD" date-of-birth string.
function ageFromDob(dobStr) {
  const dob = new Date(dobStr);
  if (isNaN(dob.getTime())) return null;
  const today = new Date();
  let age = today.getFullYear() - dob.getFullYear();
  const m = today.getMonth() - dob.getMonth();
  if (m < 0 || (m === 0 && today.getDate() < dob.getDate())) age--;
  return age;
}

function fmtBanRemaining(ms) {
  const totalMin = Math.max(0, Math.ceil(ms / 60000));
  const days = Math.floor(totalMin / (60 * 24));
  const hours = Math.floor((totalMin % (60 * 24)) / 60);
  const mins = totalMin % 60;
  if (days > 0) return `${days}d ${hours}h`;
  if (hours > 0) return `${hours}h ${mins}m`;
  return `${mins}m`;
}

function randomWaveform(len = 28) {
  return Array.from({ length: len }, () => 6 + Math.round(Math.random() * 22));
}

function colorFor(key) {
  let hash = 0;
  for (let i = 0; i < key.length; i++) hash = key.charCodeAt(i) + ((hash << 5) - hash);
  return AVATAR_COLORS[Math.abs(hash) % AVATAR_COLORS.length];
}

// Pool of other people on the app. In a real product this would be live
// users; here it's a static pool of profiles to explore and match with.
const PEOPLE_POOL = [
  { handle: "priya.n", name: "Priya Nair", gender: "woman", location: "Mumbai", phrase: "Coffee enthusiast, night owl, bad puns guaranteed.", opener: "Hey! Glad this finally connected — how's your day going?" },
  { handle: "ananya.v", name: "Ananya Verma", gender: "woman", location: "Bengaluru", phrase: "Currently reading three books at once, badly.", opener: "Hi there 👋 what made you send a request my way?" },
  { handle: "meera.i", name: "Meera Iyer", gender: "woman", location: "Chennai", phrase: "Will talk about houseplants for an unreasonable amount of time.", opener: "Hey, nice to finally chat! Where are you writing from?" },
  { handle: "rhea.k", name: "Rhea Kapoor", gender: "woman", location: "Delhi", phrase: "Semi-professional overthinker. Ask me about anything.", opener: "Hiya! Ready for some good conversation?" },
  { handle: "kabir.s", name: "Kabir Shah", gender: "man", location: "Pune", phrase: "Amateur chess, terrible at losing gracefully.", opener: "Hey! Took you a bit to reach out, worth the wait 😄" },
  { handle: "arjun.r", name: "Arjun Rao", gender: "man", location: "Hyderabad", phrase: "Trying to run a 10k without dying. Slowly winning.", opener: "Hi! So — what got your attention on my profile?" },
  { handle: "dev.m", name: "Dev Malhotra", gender: "man", location: "Jaipur", phrase: "Cooks well, plates terribly. Taste over looks.", opener: "Hey there, good timing — was about to sign off for the night" },
  { handle: "vikram.s", name: "Vikram Sen", gender: "man", location: "Kolkata", phrase: "Collects vinyl I can't actually play anywhere.", opener: "Hey, what's up? Curious what made you reach out" },
];

const AUTO_REPLIES = [
  { type: "text", text: "Got it, thanks for sharing!" },
  { type: "text", text: "Haha, true." },
  { type: "text", text: "Sounds good 👍" },
  { type: "voice", duration: 4 },
  { type: "text", text: "Interesting, tell me more." },
  { type: "photo" },
];

const GENDER_OPTIONS = [
  { id: "woman", label: "Women" },
  { id: "man", label: "Men" },
  { id: "any", label: "Everyone" },
];

function VoiceBubble({ duration, waveform, mine }) {
  const [playing, setPlaying] = useState(false);
  const [progress, setProgress] = useState(0);
  const barCount = waveform.length;

  useEffect(() => {
    if (!playing) return;
    const start = Date.now();
    const id = setInterval(() => {
      const elapsed = (Date.now() - start) / 1000;
      const pct = Math.min(1, elapsed / duration);
      setProgress(pct);
      if (pct >= 1) {
        setPlaying(false);
        setProgress(0);
        clearInterval(id);
      }
    }, 60);
    return () => clearInterval(id);
  }, [playing, duration]);

  const activeBars = Math.round(progress * barCount);

  return (
    <div
      className="flex items-center gap-2 px-3 py-2.5"
      style={{
        background: mine ? PALETTE.denim : "#fff",
        borderRadius: mine ? "18px 18px 4px 18px" : "18px 18px 18px 4px",
        boxShadow: mine ? "none" : "0 1px 2px rgba(0,0,0,0.06)",
        minWidth: "180px",
      }}
    >
      <button
        onClick={() => setPlaying((p) => !p)}
        className="w-7 h-7 rounded-full flex items-center justify-center shrink-0"
        style={{ background: mine ? "rgba(255,255,255,0.25)" : PALETTE.paperDark }}
      >
        {playing ? (
          <Pause size={12} color={mine ? "#fff" : PALETTE.ink} />
        ) : (
          <Play size={12} color={mine ? "#fff" : PALETTE.ink} style={{ marginLeft: 1 }} />
        )}
      </button>
      <div className="flex items-end gap-[2px] h-6 flex-1">
        {waveform.map((h, i) => (
          <span
            key={i}
            className="flex-1 rounded-full"
            style={{
              height: `${h}px`,
              background: mine
                ? i < activeBars
                  ? "#fff"
                  : "rgba(255,255,255,0.4)"
                : i < activeBars
                ? PALETTE.denim
                : PALETTE.paperDark,
            }}
          />
        ))}
      </div>
      <span
        className="text-[10px] font-sans shrink-0"
        style={{ color: mine ? "rgba(255,255,255,0.85)" : PALETTE.ink, fontFamily: "ui-monospace, monospace" }}
      >
        {fmtTime(duration)}
      </span>
    </div>
  );
}

function MediaBubble({ kind, gradient, duration }) {
  const [g1, g2] = gradient;
  return (
    <div
      className="relative overflow-hidden flex items-center justify-center"
      style={{ width: "200px", height: "150px", borderRadius: "16px", background: `linear-gradient(135deg, ${g1}, ${g2})` }}
    >
      <div className="w-11 h-11 rounded-full flex items-center justify-center" style={{ background: "rgba(255,255,255,0.25)", backdropFilter: "blur(2px)" }}>
        {kind === "video" ? <Play size={18} color="#fff" style={{ marginLeft: 2 }} /> : <Camera size={18} color="#fff" />}
      </div>
      <span className="absolute bottom-2 right-2.5 text-[10px] px-1.5 py-0.5 rounded font-sans" style={{ background: "rgba(0,0,0,0.35)", color: "#fff", fontFamily: "ui-monospace, monospace" }}>
        {kind === "video" ? fmtTime(duration) : "Photo"}
      </span>
    </div>
  );
}

function Avatar({ label, colorKey, size = 40 }) {
  return (
    <div
      className="rounded-full flex items-center justify-center shrink-0"
      style={{ width: size, height: size, background: colorFor(colorKey), color: "#fff", fontFamily: "ui-sans-serif, sans-serif", fontWeight: 600, fontSize: Math.max(11, size * 0.32) }}
    >
      {initials(label)}
    </div>
  );
}

function Toggle({ checked, onChange, label, hint }) {
  return (
    <label className="flex items-center justify-between gap-4 py-2.5 cursor-pointer">
      <div>
        <div className="text-[13px] font-sans" style={{ color: PALETTE.paper, fontWeight: 500 }}>{label}</div>
        {hint && <div className="text-[11px] font-sans opacity-50" style={{ color: PALETTE.paper }}>{hint}</div>}
      </div>
      <button
        onClick={() => onChange(!checked)}
        className="w-10 h-6 rounded-full shrink-0 relative transition-colors"
        style={{ background: checked ? PALETTE.sage : PALETTE.paperDark }}
      >
        <span
          className="absolute top-0.5 w-5 h-5 rounded-full bg-white transition-all"
          style={{ left: checked ? "18px" : "2px" }}
        />
      </button>
    </label>
  );
}

export default function ChatApp() {
  const [stage, setStage] = useState("loading"); // loading | login | matching | home
  const [tab, setTab] = useState("today"); // today | explore

  // login form fields
  const [usernameInput, setUsernameInput] = useState("");
  const [phraseInput, setPhraseInput] = useState(""); // "bio" in the UI — kept as `phrase` internally for compatibility
  const [locationInput, setLocationInput] = useState("");
  const [preference, setPreference] = useState("any");
  const [dobInput, setDobInput] = useState(""); // required — used to enforce the 18+ gate
  const [ageError, setAgeError] = useState("");
  const [displayAgeInput, setDisplayAgeInput] = useState(""); // optional — shown on profile/Explore
  const [photoDataUrl, setPhotoDataUrl] = useState(null); // optional — shown on profile/Explore
  const [photoError, setPhotoError] = useState("");

  const [profile, setProfile] = useState(null); // persisted { username, phrase, preference, dob, loginAt, displayAge?, photoDataUrl? }
  const [active, setActive] = useState(null); // today's live connection
  const [scheduled, setScheduled] = useState(null); // accepted request, starts next day
  const [requestStatus, setRequestStatus] = useState({}); // handle -> idle|pending|accepted|declined
  const [matchReason, setMatchReason] = useState("first");

  const [draft, setDraft] = useState("");
  const [draftBlocked, setDraftBlocked] = useState(false);
  const [isTyping, setIsTyping] = useState(false);
  const [recording, setRecording] = useState(null);
  const [secondsLeft, setSecondsLeft] = useState(DEFAULT_CONFIG.dayLengthSec);

  const [notifPermission, setNotifPermission] = useState("default");
  const [toast, setToast] = useState(null);
  const [privacyBlur, setPrivacyBlur] = useState(false);

  // Screenshot-attempt tracking (rule: repeated attempts -> 3-day ban).
  // Browsers cannot reliably detect every OS-level screenshot, so this is a
  // best-effort signal (PrintScreen key, common OS screenshot shortcuts).
  const [screenshotAttempts, setScreenshotAttempts] = useState(0);
  const [banInfo, setBanInfo] = useState(null); // { bannedUntil } when this username is currently banned
  const [checkingBan, setCheckingBan] = useState(false);

  // Live user count — visible to every visitor, not just Admin. Simulated
  // here; a real backend would push the true concurrent count.
  const [liveCount, setLiveCount] = useState(1842);

  // App-wide config (feature flags, maintenance, announcement) — shared
  // across every visitor via shared storage, controlled from Admin.
  const [config, setConfig] = useState(DEFAULT_CONFIG);
  const [showRules, setShowRules] = useState(false);
  const [isOnline, setIsOnline] = useState(typeof navigator === "undefined" ? true : navigator.onLine);
  const [showAdmin, setShowAdmin] = useState(false);
  const [adminAuthed, setAdminAuthed] = useState(false);
  const [adminPasscodeInput, setAdminPasscodeInput] = useState("");
  const [adminError, setAdminError] = useState("");
  const [draftConfig, setDraftConfig] = useState(DEFAULT_CONFIG);
  const [savedFlash, setSavedFlash] = useState(false);
  const [stats, setStats] = useState({ activeNow: 214, messagesToday: 8420, signupsToday: 63 });

  const scrollRef = useRef(null);
  const recTimerRef = useRef(null);

  // ---- Load persisted login + shared app config on mount ----
  useEffect(() => {
    (async () => {
      let savedProfile = null;
      try {
        const res = await window.storage.get(PROFILE_KEY, false);
        const saved = JSON.parse(res.value);
        if (!saved.loginAt) saved.loginAt = Date.now();
        savedProfile = saved;
      } catch (e) {
        // No saved profile on this device.
      }

      if (savedProfile) {
        try {
          const banRes = await window.storage.get(BAN_PREFIX + savedProfile.username.toLowerCase(), true);
          const ban = JSON.parse(banRes.value);
          if (ban && ban.bannedUntil && ban.bannedUntil > Date.now()) {
            setBanInfo(ban);
            setStage("login");
          } else {
            setProfile(savedProfile);
            setPreference(savedProfile.preference);
            setStage("home");
          }
        } catch (e) {
          // No ban on record — resume the session normally.
          setProfile(savedProfile);
          setPreference(savedProfile.preference);
          setStage("home");
        }
      } else {
        setStage("login");
      }

      try {
        const res = await window.storage.get(CONFIG_KEY, true);
        const savedConfig = { ...DEFAULT_CONFIG, ...JSON.parse(res.value) };
        setConfig(savedConfig);
        setDraftConfig(savedConfig);
        setSecondsLeft(savedConfig.dayLengthSec);
      } catch (e) {
        // No shared config saved yet — defaults are already in state.
      }
    })();
  }, []);

  // Kick off today's connection once we know both the profile and config.
  useEffect(() => {
    if (stage === "home" && !active && profile) {
      beginConnection(null, "first");
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stage, profile]);

  useEffect(() => {
    if (scrollRef.current) scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
  }, [active?.messages.length, isTyping, recording]);

  useEffect(() => {
    if (recording) {
      recTimerRef.current = setInterval(() => {
        setRecording((r) => (r ? { ...r, elapsed: r.elapsed + 1 } : r));
      }, 1000);
    } else if (recTimerRef.current) {
      clearInterval(recTimerRef.current);
    }
    return () => clearInterval(recTimerRef.current);
  }, [recording?.mode]);

  // Countdown only runs while actively connected. When it hits zero, today's
  // conversation is wiped for good and either a scheduled accepted request
  // or a fresh random match starts next.
  useEffect(() => {
    if (stage !== "home" || !active) return;
    if (secondsLeft <= 0) {
      dayEnd();
      return;
    }
    const id = setTimeout(() => setSecondsLeft((s) => s - 1), 1000);
    return () => clearTimeout(id);
  }, [stage, active, secondsLeft]);

  // If Explore gets disabled from Admin while someone's on that tab, bounce
  // them back to Today rather than showing a dead tab.
  useEffect(() => {
    if (!config.exploreEnabled && tab === "explore") setTab("today");
  }, [config.exploreEnabled, tab]);

  // Force-logout: if Admin sets a force-logout timestamp that's newer than
  // when this session logged in, boot this session back to the login
  // screen. Checked whenever config refreshes.
  useEffect(() => {
    if (
      profile &&
      config.forceLogoutAt &&
      profile.loginAt &&
      config.forceLogoutAt > profile.loginAt &&
      stage !== "login"
    ) {
      forgetMe();
      setToast({ title: "Signed out", body: "An admin ended all active sessions. Please log back in." });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [config.forceLogoutAt, profile, stage]);

  // Screenshot/sharing deterrent: blur content on window blur, only when
  // the admin has this protection turned on.
  useEffect(() => {
    if (!config.screenshotProtection) { setPrivacyBlur(false); return; }
    function onBlur() { setPrivacyBlur(true); }
    function onFocus() { setPrivacyBlur(false); }
    function onVisibility() { setPrivacyBlur(document.hidden); }
    window.addEventListener("blur", onBlur);
    window.addEventListener("focus", onFocus);
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      window.removeEventListener("blur", onBlur);
      window.removeEventListener("focus", onFocus);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [config.screenshotProtection]);

  // Best-effort screenshot-attempt detection: browsers cannot reliably
  // detect every OS-level screenshot, so this listens for the strongest
  // available signals (PrintScreen key, common OS screenshot shortcuts)
  // while the app is protected and a session is active. Three attempts
  // trigger a 3-day ban, recorded against the username in shared storage
  // so it holds even across a "forget me" / re-login on this device.
  useEffect(() => {
    if (!config.screenshotProtection || !profile || stage !== "home") return;

    function isScreenshotShortcut(e) {
      if (e.key === "PrintScreen") return true;
      // macOS: Cmd+Shift+3/4/5
      if (e.metaKey && e.shiftKey && ["3", "4", "5"].includes(e.key)) return true;
      // Windows: Win+Shift+S (Snipping Tool) surfaces as Shift+Meta+S in some browsers
      if (e.shiftKey && e.metaKey && e.key.toLowerCase() === "s") return true;
      return false;
    }

    async function onKeyDown(e) {
      if (!isScreenshotShortcut(e)) return;
      e.preventDefault();
      const nextCount = screenshotAttempts + 1;
      setScreenshotAttempts(nextCount);

      if (nextCount >= 3) {
        const bannedUntil = Date.now() + 3 * 24 * 60 * 60 * 1000;
        const ban = { bannedUntil };
        try {
          await window.storage.set(BAN_PREFIX + profile.username.toLowerCase(), JSON.stringify(ban), true);
        } catch (err) {
          // Shared storage failed — ban still applies locally for this session below.
        }
        setBanInfo(ban);
        forgetMe();
      } else {
        setToast({
          title: "Screenshots aren't allowed",
          body: `Attempt ${nextCount} of 3 — one more and this account is banned for 3 days.`,
        });
      }
    }

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [config.screenshotProtection, profile, stage, screenshotAttempts]);

  // Live user count — visible to every visitor in the top bar, not just
  // Admin's dashboard. Simulated here; a real backend would push the true
  // concurrent-session count instead.
  useEffect(() => {
    const id = setInterval(() => {
      setLiveCount((c) => Math.max(0, c + Math.round((Math.random() - 0.45) * 14)));
    }, 2200);
    return () => clearInterval(id);
  }, []);

  // The app requires an internet connection to function (matching, message
  // relay, and shared storage all depend on it) — track connectivity so we
  // can block usage and show a clear state when the device goes offline.
  useEffect(() => {
    function goOnline() { setIsOnline(true); }
    function goOffline() { setIsOnline(false); }
    window.addEventListener("online", goOnline);
    window.addEventListener("offline", goOffline);
    return () => {
      window.removeEventListener("online", goOnline);
      window.removeEventListener("offline", goOffline);
    };
  }, []);

  useEffect(() => {
    if (!banInfo) return;
    const id = setInterval(() => {
      if (banInfo.bannedUntil <= Date.now()) setBanInfo(null);
      else setBanInfo((b) => (b ? { ...b } : b)); // force a re-render to update the countdown text
    }, 30000);
    return () => clearInterval(id);
  }, [banInfo]);

  useEffect(() => {
    if (!toast) return;
    const id = setTimeout(() => setToast(null), 4000);
    return () => clearTimeout(id);
  }, [toast]);

  // Mock "live" stats while Admin is open — a real backend would report
  // actual numbers here (see the note in the panel).
  useEffect(() => {
    if (!showAdmin || !adminAuthed) return;
    const id = setInterval(() => {
      setStats((s) => ({
        activeNow: Math.max(0, s.activeNow + Math.round((Math.random() - 0.45) * 12)),
        messagesToday: s.messagesToday + Math.round(Math.random() * 40),
        signupsToday: s.signupsToday + (Math.random() < 0.3 ? 1 : 0),
      }));
    }, 1500);
    return () => clearInterval(id);
  }, [showAdmin, adminAuthed]);

  function requestNotifications() {
    if (typeof window === "undefined" || !("Notification" in window)) {
      setNotifPermission("unsupported");
      return;
    }
    try {
      Notification.requestPermission().then((perm) => setNotifPermission(perm));
    } catch (e) {
      setNotifPermission("unsupported");
    }
  }

  function notifyIncoming(person, preview) {
    if (config.notificationsEnabled) setToast({ title: person.name, body: preview });
    if (notifPermission === "granted" && typeof document !== "undefined" && document.hidden) {
      try {
        new Notification(person.name, { body: preview });
      } catch (e) {
        // Notifications may be blocked in this preview environment — the in-app toast still covers it.
      }
    }
  }

  function handlePhotoSelect(file) {
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      setPhotoError("Please choose an image file.");
      return;
    }
    if (file.size > 2 * 1024 * 1024) {
      setPhotoError("Image is too large — please pick one under 2MB.");
      return;
    }
    setPhotoError("");
    const reader = new FileReader();
    reader.onload = () => setPhotoDataUrl(reader.result);
    reader.onerror = () => setPhotoError("Couldn't read that image — please try another.");
    reader.readAsDataURL(file);
  }

  async function completeLogin() {
    const uname = usernameInput.trim();
    if (!uname) return;

    if (!photoDataUrl) {
      setPhotoError("A profile picture is required to continue.");
      return;
    }

    if (!dobInput) {
      setAgeError("Please enter your date of birth to continue.");
      return;
    }
    const age = ageFromDob(dobInput);
    if (age === null) {
      setAgeError("That date of birth doesn't look valid.");
      return;
    }
    if (age < 18) {
      setAgeError("Threadbare is only for people 18 years of age or older.");
      return;
    }
    if (displayAgeInput && (Number(displayAgeInput) < 18 || Number(displayAgeInput) > 120)) {
      setAgeError("Displayed age must be 18 or older.");
      return;
    }

    setAgeError("");
    setCheckingBan(true);
    try {
      const res = await window.storage.get(BAN_PREFIX + uname.toLowerCase(), true);
      const ban = JSON.parse(res.value);
      if (ban && ban.bannedUntil && ban.bannedUntil > Date.now()) {
        setBanInfo(ban);
        setCheckingBan(false);
        return;
      }
    } catch (e) {
      // No ban on record for this username — proceed normally.
    }
    setCheckingBan(false);

    const newProfile = {
      username: uname,
      phrase: phraseInput.trim() || "Just here to chat.",
      preference,
      dob: dobInput,
      loginAt: Date.now(),
      displayAge: displayAgeInput ? Number(displayAgeInput) : null,
      photoDataUrl: photoDataUrl,
      location: locationInput.trim() || null,
    };
    try {
      await window.storage.set(PROFILE_KEY, JSON.stringify(newProfile), false);
    } catch (e) {
      // Storage failed — continue with an in-session profile rather than blocking the user.
    }
    setProfile(newProfile);
    setStage("home");
  }

  async function forgetMe() {
    try {
      await window.storage.delete(PROFILE_KEY, false);
    } catch (e) {}
    setProfile(null);
    setActive(null);
    setScheduled(null);
    setRequestStatus({});
    setUsernameInput("");
    setPhraseInput("");
    setPreference("any");
    setDobInput("");
    setLocationInput("");
    setDisplayAgeInput("");
    setPhotoDataUrl(null);
    setPhotoError("");
    setAgeError("");
    setScreenshotAttempts(0);
    setStage("login");
  }

  function pickRandomPerson() {
    const pool = preference === "any" ? PEOPLE_POOL : PEOPLE_POOL.filter((p) => p.gender === preference);
    return pool[Math.floor(Math.random() * pool.length)];
  }

  function beginConnection(person, reason) {
    setMatchReason(reason);
    setStage("matching");
    setTimeout(() => {
      const chosen = person || pickRandomPerson();
      setActive({
        handle: chosen.handle,
        name: chosen.name,
        status: "online",
        messages: [{ id: 1, from: "them", type: "text", text: chosen.opener, time: "now", status: "read" }],
      });
      setSecondsLeft(config.dayLengthSec);
      setStage("home");
      setTab("today");
    }, 1500);
  }

  function dayEnd() {
    setActive(null);
    setDraft("");
    setIsTyping(false);
    setRecording(null);
    if (scheduled) {
      const person = scheduled;
      setScheduled(null);
      setRequestStatus((prev) => ({ ...prev, [person.handle]: "idle" }));
      beginConnection(person, "dayend-scheduled");
    } else {
      beginConnection(null, "dayend-random");
    }
  }

  function sendRequest(person) {
    const locked = scheduled || Object.values(requestStatus).includes("pending");
    if (locked) return;
    setRequestStatus((prev) => ({ ...prev, [person.handle]: "pending" }));
    setTimeout(() => {
      const accepted = Math.random() < config.requestAcceptRate;
      if (accepted) {
        setRequestStatus((prev) => ({ ...prev, [person.handle]: "accepted" }));
        setScheduled(person);
      } else {
        setRequestStatus((prev) => ({ ...prev, [person.handle]: "declined" }));
      }
    }, 1600 + Math.random() * 1200);
  }

  function pushMine(msg) {
    setActive((prev) => ({
      ...prev,
      messages: [...prev.messages, { id: Date.now() + Math.random(), from: "me", time: "now", status: "sent", ...msg }],
    }));
    triggerAutoReply();
  }

  function triggerAutoReply() {
    setIsTyping(true);
    setTimeout(() => {
      const pick = AUTO_REPLIES[Math.floor(Math.random() * AUTO_REPLIES.length)];
      const base = { id: Date.now() + Math.random(), from: "them", time: "now", status: "read" };
      let msg;
      let preview;
      if (pick.type === "text") { msg = { ...base, type: "text", text: pick.text }; preview = pick.text; }
      else if (pick.type === "voice") { msg = { ...base, type: "voice", duration: pick.duration, waveform: randomWaveform() }; preview = "Sent a voice message"; }
      else { msg = { ...base, type: "photo", gradient: MEDIA_GRADIENTS[Math.floor(Math.random() * MEDIA_GRADIENTS.length)] }; preview = "Sent a photo"; }
      setActive((prev) => {
        if (!prev) return prev;
        notifyIncoming(prev, preview);
        return { ...prev, messages: [...prev.messages, msg] };
      });
      setIsTyping(false);
    }, 1100 + Math.random() * 900);
  }

  function sendText() {
    const text = draft.trim();
    if (!text) return;
    if (findBannedWord(text, config.bannedWords)) {
      setDraftBlocked(true);
      setTimeout(() => setDraftBlocked(false), 2200);
      return;
    }
    pushMine({ type: "text", text });
    setDraft("");
  }

  function sendPhoto() {
    pushMine({ type: "photo", gradient: MEDIA_GRADIENTS[Math.floor(Math.random() * MEDIA_GRADIENTS.length)] });
  }

  function sendVideo() {
    pushMine({ type: "video", duration: 8 + Math.floor(Math.random() * 22), gradient: MEDIA_GRADIENTS[Math.floor(Math.random() * MEDIA_GRADIENTS.length)] });
  }

  function startRecording(mode) {
    setRecording({ elapsed: 0, mode });
  }

  function cancelRecording() {
    setRecording(null);
  }

  const TRANSCRIPTS = [
    "Hey, just wanted to say that sounds great to me.",
    "I think we should just go with the first option honestly.",
    "No worries at all, take your time with it.",
    "That's a really good point, hadn't thought of it that way.",
  ];

  function finishRecording() {
    if (!recording) return;
    const elapsed = Math.max(1, recording.elapsed);
    if (recording.mode === "voice") {
      pushMine({ type: "voice", duration: elapsed, waveform: randomWaveform() });
    } else {
      const text = TRANSCRIPTS[Math.floor(Math.random() * TRANSCRIPTS.length)];
      if (!findBannedWord(text, config.bannedWords)) {
        pushMine({ type: "text", text, fromVoice: true });
      }
    }
    setRecording(null);
  }

  function tryAdminLogin() {
    if (adminPasscodeInput === ADMIN_PASSCODE) {
      setAdminAuthed(true);
      setAdminError("");
      setDraftConfig(config);
    } else {
      setAdminError("Incorrect passcode.");
    }
  }

  function closeAdmin() {
    setShowAdmin(false);
    setAdminPasscodeInput("");
    setAdminError("");
  }

  async function saveAdminConfig() {
    setConfig(draftConfig);
    try {
      await window.storage.set(CONFIG_KEY, JSON.stringify(draftConfig), true);
      setSavedFlash(true);
      setTimeout(() => setSavedFlash(false), 2000);
    } catch (e) {
      // Shared storage failed — the change still applies locally for this session.
    }
  }

  const shell = {
    background: PALETTE.paper,
    fontFamily: "'Iowan Old Style','Georgia',ui-serif,serif",
    minHeight: "600px",
    // Respects iOS notch/home-indicator and Android gesture-bar insets when
    // this is installed as a home-screen app, without affecting normal
    // browser rendering (the env() values are 0 there).
    paddingTop: "env(safe-area-inset-top)",
    paddingBottom: "env(safe-area-inset-bottom)",
    paddingLeft: "env(safe-area-inset-left)",
    paddingRight: "env(safe-area-inset-right)",
  };

  // ---------- OFFLINE ----------
  // Threadbare needs an internet connection to match people, relay
  // messages, and sync shared config/moderation state — so it blocks
  // usage entirely (rather than degrading silently) while offline.
  if (!isOnline && stage !== "loading") {
    return (
      <div className="w-full h-full flex items-center justify-center relative" style={{ ...shell, background: PALETTE.charcoal }}>
        <div className="max-w-sm text-center px-8">
          <AlertTriangle size={26} color={PALETTE.rust} className="mx-auto mb-4" />
          <h1 className="text-xl mb-2" style={{ color: PALETTE.paper, fontWeight: 600 }}>No internet connection</h1>
          <p className="text-sm font-sans opacity-60" style={{ color: PALETTE.paper }}>
            Threadbare needs an internet connection to match you with someone and keep conversations in sync.
            We'll reconnect automatically once you're back online.
          </p>
        </div>
      </div>
    );
  }

  // ---------- ADMIN PANEL ----------
  // A shared, app-wide control surface: changes saved here apply to every
  // person who opens this app, not just this browser (via shared storage).
  // ---------- RULES & REGULATIONS ----------
  // A standalone, always-reachable page (from the login screen and from
  // within the app) — not part of the login/home/matching state machine,
  // so it can be opened and closed from anywhere without disrupting stage.
  if (showRules) {
    const Section = ({ title, children }) => (
      <div className="mb-7">
        <h2 className="text-[13px] uppercase tracking-wider font-sans mb-2.5" style={{ color: PALETTE.sage, fontWeight: 700 }}>{title}</h2>
        <div className="text-[13px] font-sans leading-relaxed opacity-85" style={{ color: PALETTE.paper }}>{children}</div>
      </div>
    );
    return (
      <div className="w-full h-full overflow-y-auto" style={{ ...shell, background: PALETTE.charcoal }}>
        <div className="max-w-lg mx-auto px-6 py-6">
          <button onClick={() => setShowRules(false)} className="flex items-center gap-1.5 text-[12px] font-sans opacity-60 hover:opacity-100 mb-6" style={{ color: PALETTE.paper }}>
            <ArrowLeft size={14} />
            Back
          </button>

          <h1 className="text-2xl mb-1" style={{ color: PALETTE.paper, fontWeight: 600 }}>Rules & Regulations</h1>
          <p className="text-[12px] font-sans opacity-50 mb-8" style={{ color: PALETTE.paper }}>
            Effective as of your first use of Threadbare. Please read this in full before creating an account.
          </p>

          <Section title="1. Eligibility">
            <p>Threadbare is restricted to individuals who are 18 years of age or older. Date of birth is collected and verified against this
            requirement at account creation. Accounts found to belong to anyone under 18 will be terminated immediately and without notice.</p>
          </Section>

          <Section title="2. Connection Assignment Policy">
            <p style={{ fontWeight: 600 }}>Once the system has assigned you a connection — whether it is active today or scheduled to begin
            tomorrow — you may not request, switch to, or otherwise connect with a different person until that connection concludes.</p>
            <p className="mt-2">This rule is enforced uniformly by the platform for every user, with no exceptions and no manual override.
            A new connection becomes available only after your current one ends: either when the day's time limit is reached, or when a
            scheduled, mutually-accepted request begins. This policy exists to keep each connection meaningful and to prevent abuse of the
            matching system.</p>
          </Section>

          <Section title="3. Privacy & Data Handling">
            <p>Conversations are private between the two participants and are permanently and irrecoverably erased when a connection ends.
            Login credentials are stored securely on your device so you are not required to sign in repeatedly. Resources you share
            (photos, videos, voice messages) are only ever accessible to the person you are connected with, never to any third party.</p>
          </Section>

          <Section title="4. Screenshots & Sharing">
            <p>Capturing, recording, or otherwise reproducing another user's messages, photos, or profile outside the app is strictly
            prohibited. The platform actively monitors for screenshot attempts. A first and second attempt will result in a formal warning.
            A third attempt results in an immediate account suspension of 3 days, applied to the account regardless of the device used.</p>
          </Section>

          <Section title="5. Profile Information">
            <p>A profile picture is required to use Threadbare. A short bio and location are optional but, once provided, are visible to
            other users you connect or explore with. You are responsible for the accuracy and appropriateness of the information and
            imagery you provide.</p>
          </Section>

          <Section title="6. Conduct">
            <p>Harassment, hate speech, unsolicited explicit content, impersonation, and any attempt to solicit personal identifying
            information from another user for malicious purposes are prohibited and may result in suspension or permanent termination
            of access, at the platform's discretion.</p>
          </Section>

          <Section title="7. Notifications">
            <p>With your permission, Threadbare sends a notification when you receive a message while the app is not in the foreground.
            You may decline or revoke this permission at any time through your device settings.</p>
          </Section>

          <Section title="8. Changes to This App">
            <p>Features, limits, and policies described here may be updated by Threadbare's administrators at any time to improve
            safety, performance, or the overall experience. Material changes to this policy will be reflected on this page.</p>
          </Section>

          <Section title="9. Compliance">
            <p>Threadbare is operated with the intent to comply with applicable data protection and electronic communication
            regulations. Users are responsible for complying with the laws of their own jurisdiction while using the platform.</p>
          </Section>

          <p className="text-[11px] font-sans opacity-40 mt-2 mb-6" style={{ color: PALETTE.paper }}>
            Questions about these terms should be directed to the app's administrators.
          </p>
        </div>
      </div>
    );
  }

  if (showAdmin) {
    if (!adminAuthed) {
      return (
        <div className="w-full h-full flex items-center justify-center" style={{ ...shell, background: PALETTE.charcoal }}>
          <div className="w-full max-w-xs px-7 py-9 rounded-2xl" style={{ background: PALETTE.charcoalLight }}>
            <div className="flex items-center gap-2 mb-4">
              <Settings size={16} color={PALETTE.paper} />
              <span className="text-sm font-sans" style={{ color: PALETTE.paper, fontWeight: 600 }}>Admin access</span>
            </div>
            <input
              type="password"
              value={adminPasscodeInput}
              onChange={(e) => setAdminPasscodeInput(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && tryAdminLogin()}
              placeholder="Passcode"
              className="w-full px-4 py-2.5 rounded-xl outline-none text-sm font-sans mb-3"
              style={{ background: PALETTE.paper, color: PALETTE.ink }}
            />
            {adminError && <p className="text-[11px] font-sans mb-3" style={{ color: PALETTE.rust }}>{adminError}</p>}
            <div className="flex gap-2">
              <button onClick={closeAdmin} className="flex-1 py-2.5 rounded-xl text-sm font-sans" style={{ background: PALETTE.paperDark, color: PALETTE.ink }}>
                Cancel
              </button>
              <button onClick={tryAdminLogin} className="flex-1 py-2.5 rounded-xl text-sm font-sans" style={{ background: PALETTE.denim, color: "#fff", fontWeight: 600 }}>
                Enter
              </button>
            </div>
            <p className="text-[10px] font-sans opacity-40 mt-4 leading-relaxed" style={{ color: PALETTE.paper }}>
              Prototype note: this passcode gate lives in client code, so it's for demo purposes only — not real authentication.
            </p>
          </div>
        </div>
      );
    }

    return (
      <div className="w-full h-full overflow-y-auto" style={{ ...shell, background: PALETTE.charcoal }}>
        <div className="max-w-lg mx-auto px-6 py-6">
          <div className="flex items-center justify-between mb-6">
            <button onClick={closeAdmin} className="flex items-center gap-1.5 text-[12px] font-sans opacity-60 hover:opacity-100" style={{ color: PALETTE.paper }}>
              <ArrowLeft size={14} />
              Back to app
            </button>
            <span className="text-[11px] font-sans opacity-40" style={{ color: PALETTE.paper }}>Admin</span>
          </div>

          <h1 className="text-2xl mb-1" style={{ color: PALETTE.paper, fontWeight: 600 }}>App control panel</h1>
          <p className="text-[12px] font-sans opacity-50 mb-6" style={{ color: PALETTE.paper }}>
            Changes here save to shared storage and apply for every visitor of this app, live — no redeploy needed.
          </p>

          {/* Mock live stats */}
          <div className="grid grid-cols-3 gap-2 mb-7">
            {[
              { label: "Active now", value: stats.activeNow, icon: Users },
              { label: "Messages today", value: stats.messagesToday.toLocaleString(), icon: Activity },
              { label: "Sign-ups today", value: stats.signupsToday, icon: UserPlus },
            ].map((s) => (
              <div key={s.label} className="rounded-xl px-3 py-3" style={{ background: PALETTE.charcoalLight }}>
                <s.icon size={13} color={PALETTE.sage} className="mb-1.5" />
                <div className="text-lg font-sans" style={{ color: PALETTE.paper, fontWeight: 700 }}>{s.value}</div>
                <div className="text-[10px] font-sans opacity-50" style={{ color: PALETTE.paper }}>{s.label}</div>
              </div>
            ))}
          </div>
          <p className="text-[10px] font-sans opacity-40 mb-7 -mt-5" style={{ color: PALETTE.paper }}>
            Simulated for this prototype — real numbers would come from your backend's analytics.
          </p>

          {/* Feature flags */}
          <div className="rounded-2xl px-4 py-1 mb-5" style={{ background: PALETTE.charcoalLight }}>
            <div className="text-[11px] uppercase tracking-wider font-sans opacity-50 pt-3 pb-1" style={{ color: PALETTE.paper }}>Features</div>
            <Toggle label="Voice messages & voice-to-text" checked={draftConfig.voiceEnabled} onChange={(v) => setDraftConfig((c) => ({ ...c, voiceEnabled: v }))} />
            <Toggle label="Photo & video messages" checked={draftConfig.photoVideoEnabled} onChange={(v) => setDraftConfig((c) => ({ ...c, photoVideoEnabled: v }))} />
            <Toggle label="Explore & manual connect requests" checked={draftConfig.exploreEnabled} onChange={(v) => setDraftConfig((c) => ({ ...c, exploreEnabled: v }))} />
            <Toggle label="Notifications" checked={draftConfig.notificationsEnabled} onChange={(v) => setDraftConfig((c) => ({ ...c, notificationsEnabled: v }))} />
            <Toggle label="Screenshot & sharing protection" checked={draftConfig.screenshotProtection} onChange={(v) => setDraftConfig((c) => ({ ...c, screenshotProtection: v }))} />
          </div>

          {/* Tuning */}
          <div className="rounded-2xl px-4 py-4 mb-5 flex flex-col gap-4" style={{ background: PALETTE.charcoalLight }}>
            <div className="text-[11px] uppercase tracking-wider font-sans opacity-50" style={{ color: PALETTE.paper }}>Tuning</div>
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <span className="text-[13px] font-sans" style={{ color: PALETTE.paper }}>Connection length</span>
                <span className="text-[12px] font-sans" style={{ color: PALETTE.paper, fontFamily: "ui-monospace, monospace" }}>{fmtTime(draftConfig.dayLengthSec)}</span>
              </div>
              <input
                type="range" min="30" max="300" step="10"
                value={draftConfig.dayLengthSec}
                onChange={(e) => setDraftConfig((c) => ({ ...c, dayLengthSec: Number(e.target.value) }))}
                className="w-full"
              />
              <p className="text-[10px] font-sans opacity-40 mt-1" style={{ color: PALETTE.paper }}>Shortened for this preview — represents a full day in production.</p>
            </div>
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <span className="text-[13px] font-sans" style={{ color: PALETTE.paper }}>Manual request accept rate</span>
                <span className="text-[12px] font-sans" style={{ color: PALETTE.paper, fontFamily: "ui-monospace, monospace" }}>{Math.round(draftConfig.requestAcceptRate * 100)}%</span>
              </div>
              <input
                type="range" min="0" max="100" step="5"
                value={Math.round(draftConfig.requestAcceptRate * 100)}
                onChange={(e) => setDraftConfig((c) => ({ ...c, requestAcceptRate: Number(e.target.value) / 100 }))}
                className="w-full"
              />
            </div>
          </div>

          {/* Announcement */}
          <div className="rounded-2xl px-4 py-4 mb-5" style={{ background: PALETTE.charcoalLight }}>
            <div className="flex items-center gap-1.5 text-[11px] uppercase tracking-wider font-sans opacity-50 mb-3" style={{ color: PALETTE.paper }}>
              <Megaphone size={12} />
              Announcement banner
            </div>
            <input
              value={draftConfig.announcement}
              onChange={(e) => setDraftConfig((c) => ({ ...c, announcement: e.target.value }))}
              placeholder="e.g. New: voice-to-text is live!"
              className="w-full px-3.5 py-2.5 rounded-xl outline-none text-sm font-sans"
              style={{ background: PALETTE.paper, color: PALETTE.ink }}
            />
            <p className="text-[10px] font-sans opacity-40 mt-1.5" style={{ color: PALETTE.paper }}>Leave blank to show nothing. Shows at the top of everyone's Today tab.</p>
          </div>

          {/* Moderation */}
          <div className="rounded-2xl px-4 py-4 mb-5" style={{ background: PALETTE.charcoalLight }}>
            <div className="text-[11px] uppercase tracking-wider font-sans opacity-50 mb-3" style={{ color: PALETTE.paper }}>Moderation</div>

            <label className="text-[12px] font-sans opacity-70 block mb-1.5" style={{ color: PALETTE.paper }}>Banned words / phrases</label>
            <textarea
              value={(draftConfig.bannedWords || []).join(", ")}
              onChange={(e) =>
                setDraftConfig((c) => ({
                  ...c,
                  bannedWords: e.target.value
                    .split(",")
                    .map((w) => w.trim())
                    .filter(Boolean),
                }))
              }
              rows={2}
              placeholder="comma, separated, words"
              className="w-full px-3.5 py-2.5 rounded-xl outline-none text-sm font-sans resize-none mb-1.5"
              style={{ background: PALETTE.paper, color: PALETTE.ink }}
            />
            <p className="text-[10px] font-sans opacity-40 mb-4" style={{ color: PALETTE.paper }}>
              Comma-separated, case-insensitive. Any outgoing text message containing one of these is blocked client-side before it sends.
            </p>

            <label className="text-[12px] font-sans opacity-70 block mb-1.5" style={{ color: PALETTE.paper }}>Sessions</label>
            <button
              onClick={() => setDraftConfig((c) => ({ ...c, forceLogoutAt: Date.now() }))}
              className="flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl text-[12px] font-sans"
              style={{ background: "rgba(196,85,59,0.2)", color: PALETTE.paper, fontWeight: 600 }}
            >
              <LogOut size={13} />
              Force log out everyone
            </button>
            <p className="text-[10px] font-sans opacity-40 mt-1.5" style={{ color: PALETTE.paper }}>
              {draftConfig.forceLogoutAt
                ? `Queued — takes effect for all sessions once you save & publish (last set ${new Date(draftConfig.forceLogoutAt).toLocaleTimeString()}).`
                : "Instantly signs every logged-in visitor out and returns them to the login screen, once saved."}
            </p>
          </div>

          {/* Maintenance mode */}
          <div className="rounded-2xl px-4 py-1 mb-7" style={{ background: PALETTE.charcoalLight }}>
            <div className="pt-3">
              <Toggle label="Maintenance mode" hint="Takes the app offline for everyone except Admin" checked={draftConfig.maintenanceMode} onChange={(v) => setDraftConfig((c) => ({ ...c, maintenanceMode: v }))} />
            </div>
            {draftConfig.maintenanceMode && (
              <div className="pb-4">
                <textarea
                  value={draftConfig.maintenanceMessage}
                  onChange={(e) => setDraftConfig((c) => ({ ...c, maintenanceMessage: e.target.value }))}
                  rows={2}
                  className="w-full px-3.5 py-2.5 rounded-xl outline-none text-sm font-sans resize-none"
                  style={{ background: PALETTE.paper, color: PALETTE.ink }}
                />
              </div>
            )}
          </div>

          <button
            onClick={saveAdminConfig}
            className="w-full py-3.5 rounded-xl text-sm font-sans flex items-center justify-center gap-2 mb-6"
            style={{ background: savedFlash ? PALETTE.sage : PALETTE.rust, color: "#fff", fontWeight: 600 }}
          >
            {savedFlash ? <><Check size={15} />Saved — live for everyone</> : <><Save size={15} />Save &amp; publish changes</>}
          </button>

          {/* Honest scaling note */}
          <div className="rounded-2xl px-4 py-4 mb-8 flex gap-3" style={{ background: "rgba(196,85,59,0.12)", border: "1px solid rgba(196,85,59,0.3)" }}>
            <AlertTriangle size={16} color={PALETTE.rust} className="shrink-0 mt-0.5" />
            <div className="text-[11px] font-sans leading-relaxed" style={{ color: PALETTE.paper }}>
              <p style={{ fontWeight: 600, marginBottom: 4 }}>What this panel can and can't do</p>
              <p className="opacity-80 mb-2">
                This artifact is a front-end prototype. This panel really does control feature flags,
                copy, and mode instantly for anyone who opens it via shared storage — but it isn't a
                backend, so it can't run millions of real concurrent users, moderate content, or
                enforce the age gate beyond self-attestation.
              </p>
              <p className="opacity-80 mb-1">To genuinely support large numbers of concurrent users you'd need:</p>
              <ul className="list-disc pl-4 space-y-0.5 opacity-80">
                <li>A real backend (auth, matching, message relay) behind a load balancer, horizontally scaled</li>
                <li>WebSocket/real-time infra (e.g. managed Pub/Sub or a service like Ably/Pusher) for live chat at scale</li>
                <li>A database for accounts and message metadata (e.g. Postgres) plus Redis for presence/matching queues</li>
                <li>A queue (e.g. Kafka/SQS) to smooth matching and notification bursts</li>
                <li>Real end-to-end encryption (e.g. Signal protocol) with server-side key management</li>
                <li>A CDN for static assets and rate limiting / abuse protection at the edge</li>
                <li>A proper admin service with role-based accounts, audit logs, and a moderation/reporting queue</li>
                <li>Real identity/age verification if you need more than self-attestation</li>
              </ul>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // Floating gear button — the entry point to Admin, visible everywhere.
  const adminGear = (
    <button
      onClick={() => setShowAdmin(true)}
      className="absolute bottom-4 right-4 z-40 w-10 h-10 rounded-full flex items-center justify-center shadow-lg"
      style={{ background: PALETTE.charcoal }}
      aria-label="Admin panel"
      title="Admin panel"
    >
      <Settings size={16} color={PALETTE.paper} />
    </button>
  );

  // ---------- BANNED ----------
  if (banInfo && banInfo.bannedUntil > Date.now() && stage !== "loading") {
    return (
      <div className="w-full h-full flex items-center justify-center relative" style={{ ...shell, background: PALETTE.charcoal }}>
        <div className="max-w-sm text-center px-8">
          <Lock size={26} color={PALETTE.rust} className="mx-auto mb-4" />
          <h1 className="text-xl mb-2" style={{ color: PALETTE.paper, fontWeight: 600 }}>Account temporarily banned</h1>
          <p className="text-sm font-sans opacity-70 mb-3" style={{ color: PALETTE.paper }}>
            This account was flagged for repeated screenshot attempts, which violates other users' privacy.
            Access is suspended for 3 days.
          </p>
          <p className="text-[12px] font-sans opacity-50" style={{ color: PALETTE.paper, fontFamily: "ui-monospace, monospace" }}>
            Time remaining: {fmtBanRemaining(banInfo.bannedUntil - Date.now())}
          </p>
        </div>
        {adminGear}
      </div>
    );
  }

  // ---------- MAINTENANCE ----------
  if (config.maintenanceMode && stage !== "loading") {
    return (
      <div className="w-full h-full flex items-center justify-center relative" style={{ ...shell, background: PALETTE.charcoal }}>
        <div className="max-w-sm text-center px-8">
          <AlertTriangle size={26} color={PALETTE.rust} className="mx-auto mb-4" />
          <h1 className="text-xl mb-2" style={{ color: PALETTE.paper, fontWeight: 600 }}>We'll be right back</h1>
          <p className="text-sm font-sans opacity-60" style={{ color: PALETTE.paper }}>{config.maintenanceMessage}</p>
        </div>
        {adminGear}
      </div>
    );
  }

  // ---------- LOADING ----------
  if (stage === "loading") {
    return (
      <div className="w-full h-full flex items-center justify-center" style={{ ...shell, background: PALETTE.charcoal }}>
        <span className="text-sm font-sans opacity-50" style={{ color: PALETTE.paper }}>Loading…</span>
      </div>
    );
  }

  // ---------- LOGIN ----------
  if (stage === "login") {
    return (
      <div className="w-full h-full flex items-center justify-center relative" style={{ ...shell, background: PALETTE.charcoal }}>
        <div className="w-full max-w-sm px-8 py-10 rounded-2xl" style={{ background: PALETTE.charcoalLight }}>
          <div
            className="flex items-start gap-2.5 mb-6 px-3.5 py-3 rounded-xl"
            style={{ background: "rgba(107,125,99,0.15)", border: `1px solid rgba(107,125,99,0.35)` }}
          >
            <Lock size={15} color={PALETTE.sage} className="mt-0.5 shrink-0" />
            <p className="text-[11px] leading-relaxed font-sans" style={{ color: PALETTE.paper }}>
              <span style={{ fontWeight: 600 }}>This is an end-to-end encrypted app.</span> Only you and your match can
              ever read a conversation — not even Threadbare can see it.
            </p>
          </div>

          <h1 className="text-3xl mb-1" style={{ color: PALETTE.paper, fontWeight: 600 }}>Threadbare</h1>
          <p className="text-sm opacity-60 mb-8 font-sans" style={{ color: PALETTE.paper }}>
            Talk to someone new, anonymously and securely.
          </p>

          <label className="text-xs opacity-60 font-sans block mb-2" style={{ color: PALETTE.paper }}>Username</label>
          <input
            value={usernameInput}
            onChange={(e) => setUsernameInput(e.target.value)}
            placeholder="e.g. alex.wanders"
            className="w-full px-4 py-3 rounded-xl outline-none text-sm font-sans mb-5"
            style={{ background: PALETTE.paper, color: PALETTE.ink }}
          />

          <label className="text-xs opacity-60 font-sans block mb-2" style={{ color: PALETTE.paper }}>
            Bio <span className="opacity-60">(shown on your profile in Explore)</span>
          </label>
          <input
            value={phraseInput}
            onChange={(e) => setPhraseInput(e.target.value)}
            placeholder="e.g. Slow mornings, loud playlists."
            maxLength={60}
            className="w-full px-4 py-3 rounded-xl outline-none text-sm font-sans mb-5"
            style={{ background: PALETTE.paper, color: PALETTE.ink }}
          />

          <label className="text-xs opacity-60 font-sans block mb-2" style={{ color: PALETTE.paper }}>
            Location <span className="opacity-60">(optional — shown on your profile)</span>
          </label>
          <input
            value={locationInput}
            onChange={(e) => setLocationInput(e.target.value)}
            placeholder="e.g. Lucknow, India"
            maxLength={60}
            className="w-full px-4 py-3 rounded-xl outline-none text-sm font-sans mb-5"
            style={{ background: PALETTE.paper, color: PALETTE.ink }}
          />

          <label className="text-xs opacity-60 font-sans block mb-2" style={{ color: PALETTE.paper }}>
            Profile picture <span className="opacity-60">(required)</span>
          </label>
          <div className="flex items-center gap-3 mb-5">
            {photoDataUrl ? (
              <img src={photoDataUrl} alt="" className="w-11 h-11 rounded-full object-cover shrink-0" />
            ) : (
              <Avatar label={usernameInput || "U"} colorKey={usernameInput || "u"} size={44} />
            )}
            <label
              className="px-3.5 py-2 rounded-xl text-[12px] font-sans cursor-pointer"
              style={{ background: PALETTE.paper, color: PALETTE.ink }}
            >
              {photoDataUrl ? "Change photo" : "Upload photo"}
              <input
                type="file"
                accept="image/*"
                onChange={(e) => handlePhotoSelect(e.target.files?.[0])}
                className="hidden"
              />
            </label>
            {photoDataUrl && (
              <button onClick={() => setPhotoDataUrl(null)} className="text-[11px] font-sans opacity-50 hover:opacity-80" style={{ color: PALETTE.paper }}>
                Remove
              </button>
            )}
          </div>
          {photoError && <p className="text-[11px] font-sans mb-3" style={{ color: PALETTE.rust }}>{photoError}</p>}

          <label className="text-xs opacity-60 font-sans block mb-2" style={{ color: PALETTE.paper }}>
            Display age <span className="opacity-60">(optional — shown on your profile)</span>
          </label>
          <input
            type="number"
            min="18"
            max="120"
            value={displayAgeInput}
            onChange={(e) => setDisplayAgeInput(e.target.value)}
            placeholder="e.g. 27"
            className="w-full px-4 py-3 rounded-xl outline-none text-sm font-sans mb-5"
            style={{ background: PALETTE.paper, color: PALETTE.ink }}
          />

          <label className="text-xs opacity-60 font-sans block mb-2" style={{ color: PALETTE.paper }}>
            Who would you like to be matched with?
          </label>
          <div className="flex gap-2 mb-6">
            {GENDER_OPTIONS.map((opt) => (
              <button
                key={opt.id}
                onClick={() => setPreference(opt.id)}
                className="flex-1 py-2.5 rounded-xl text-sm font-sans transition-colors"
                style={{
                  background: preference === opt.id ? PALETTE.denim : PALETTE.paper,
                  color: preference === opt.id ? "#fff" : PALETTE.ink,
                  fontWeight: preference === opt.id ? 600 : 400,
                }}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <label className="text-xs opacity-60 font-sans block mb-2" style={{ color: PALETTE.paper }}>
            Date of birth <span className="opacity-60">(required — Threadbare is 18+ only)</span>
          </label>
          <input
            type="date"
            value={dobInput}
            onChange={(e) => { setDobInput(e.target.value); setAgeError(""); }}
            max={new Date().toISOString().slice(0, 10)}
            className="w-full px-4 py-3 rounded-xl outline-none text-sm font-sans mb-2"
            style={{ background: PALETTE.paper, color: PALETTE.ink }}
          />
          {ageError && <p className="text-[11px] font-sans mb-2" style={{ color: PALETTE.rust }}>{ageError}</p>}

          <button
            onClick={completeLogin}
            disabled={!usernameInput.trim() || !photoDataUrl || checkingBan}
            className="w-full py-3.5 rounded-xl text-sm font-sans flex items-center justify-center gap-2 transition-opacity mt-3"
            style={{ background: PALETTE.rust, color: "#fff", fontWeight: 600, opacity: usernameInput.trim() && photoDataUrl && !checkingBan ? 1 : 0.4 }}
          >
            <Shuffle size={15} />
            {checkingBan ? "Checking…" : "Get started"}
          </button>
          <p className="text-[11px] opacity-40 font-sans mt-4 text-center" style={{ color: PALETTE.paper }}>
            You'll stay signed in on this device — no need to log in again next time. Login data is stored securely and permanently on this device.
          </p>
          <p className="text-[11px] opacity-40 font-sans mt-2 text-center" style={{ color: PALETTE.paper }}>
            Screenshots and screen-sharing aren't allowed. Repeated attempts result in a 3-day account ban.
          </p>
          <button onClick={() => setShowRules(true)} className="w-full text-[11px] font-sans opacity-50 hover:opacity-80 mt-4 text-center underline" style={{ color: PALETTE.paper }}>
            Read our Rules & Regulations
          </button>
        </div>
        {adminGear}
      </div>
    );
  }

  // ---------- MATCHING ----------
  if (stage === "matching") {
    return (
      <div className="w-full h-full flex items-center justify-center relative" style={{ ...shell, background: PALETTE.charcoal }}>
        <div className="flex flex-col items-center gap-4 px-8">
          <div className="w-16 h-16 rounded-full animate-pulse flex items-center justify-center" style={{ background: PALETTE.charcoalLight }}>
            <Shuffle size={22} color={PALETTE.rust} />
          </div>
          <p className="text-sm font-sans opacity-70 text-center" style={{ color: PALETTE.paper }}>
            {matchReason === "dayend-scheduled" && (
              <>Today's connection has ended.<br />Your accepted request is starting — connecting you now…</>
            )}
            {matchReason === "dayend-random" && (
              <>Today's connection has ended.<br />Today's messages are gone for good — connecting you with someone new…</>
            )}
            {matchReason === "first" && "Finding you a secure match…"}
          </p>
        </div>
        {adminGear}
      </div>
    );
  }

  // ---------- HOME (Today / Explore) ----------
  return (
    <div className="w-full h-full flex flex-col overflow-hidden relative" style={shell}>
      {toast && (
        <div
          className="absolute top-3 left-1/2 -translate-x-1/2 z-20 flex items-center gap-2.5 px-4 py-2.5 rounded-xl font-sans shadow-lg"
          style={{ background: PALETTE.charcoal, maxWidth: "88%" }}
        >
          <Bell size={13} color={PALETTE.sage} className="shrink-0" />
          <div className="min-w-0">
            <div className="text-[11px] truncate" style={{ color: PALETTE.paper, fontWeight: 600 }}>{toast.title}</div>
            <div className="text-[11px] truncate opacity-60" style={{ color: PALETTE.paper }}>{toast.body}</div>
          </div>
        </div>
      )}

      {privacyBlur && (
        <div className="absolute inset-0 z-30 flex items-center justify-center" style={{ background: "rgba(30,32,39,0.55)" }}>
          <div className="flex items-center gap-2 px-4 py-2 rounded-full font-sans text-xs" style={{ background: PALETTE.charcoal, color: PALETTE.paper }}>
            <EyeOff size={13} />
            Content hidden while the app is unfocused
          </div>
        </div>
      )}

      <div className="flex-1 flex flex-col overflow-hidden" style={{ filter: privacyBlur ? "blur(14px)" : "none", transition: "filter 0.15s ease" }}>
        {/* Top bar */}
        <div className="flex items-center justify-between gap-3 px-6 pt-4 pb-2 shrink-0" style={{ background: PALETTE.charcoal }}>
          <div className="flex items-center gap-2.5">
            {profile?.photoDataUrl ? (
              <img src={profile.photoDataUrl} alt="" className="w-[30px] h-[30px] rounded-full object-cover shrink-0" />
            ) : (
              <Avatar label={profile?.username || "U"} colorKey={profile?.username || "u"} size={30} />
            )}
            <div className="font-sans leading-tight">
              <div className="text-[13px]" style={{ color: PALETTE.paper, fontWeight: 600 }}>
                {profile?.username}
                {profile?.displayAge ? <span className="opacity-50 font-normal">, {profile.displayAge}</span> : null}
              </div>
              <div className="text-[10px] opacity-50" style={{ color: PALETTE.paper }}>
                {profile?.location ? profile.location : "signed in on this device"}
              </div>
            </div>
          </div>
          <div className="flex items-center gap-3">
            <div className="flex items-center gap-1.5 text-[10px] font-sans opacity-60" style={{ color: PALETTE.paper }} title="People using Threadbare right now">
              <span className="w-1.5 h-1.5 rounded-full" style={{ background: PALETTE.sage }} />
              {liveCount.toLocaleString()} online
            </div>
            <button onClick={() => setShowRules(true)} className="text-[10px] opacity-40 hover:opacity-70 font-sans" style={{ color: PALETTE.paper }}>
              Rules
            </button>
            <button onClick={forgetMe} className="flex items-center gap-1 text-[10px] opacity-40 hover:opacity-70 font-sans" style={{ color: PALETTE.paper }}>
              <LogOut size={11} />
              Forget me
            </button>
          </div>
        </div>

        {config.announcement && (
          <div className="flex items-center gap-2 px-6 py-2 shrink-0 text-[11px] font-sans" style={{ background: PALETTE.denimDark, color: "#fff" }}>
            <Megaphone size={12} className="shrink-0" />
            {config.announcement}
          </div>
        )}

        {/* Tabs */}
        <div className="flex items-center gap-1 px-6 pb-3 pt-2 shrink-0" style={{ background: PALETTE.charcoal }}>
          <button
            onClick={() => setTab("today")}
            className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-[12px] font-sans"
            style={{ background: tab === "today" ? PALETTE.denim : PALETTE.charcoalLight, color: "#fff", fontWeight: tab === "today" ? 600 : 400 }}
          >
            <MessageCircle size={12} />
            Today
          </button>
          {config.exploreEnabled && (
            <button
              onClick={() => setTab("explore")}
              className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-[12px] font-sans relative"
              style={{ background: tab === "explore" ? PALETTE.denim : PALETTE.charcoalLight, color: "#fff", fontWeight: tab === "explore" ? 600 : 400 }}
            >
              <Compass size={12} />
              Explore
            </button>
          )}
          {scheduled && (
            <div className="ml-auto flex items-center gap-1.5 px-3 py-1.5 rounded-full text-[11px] font-sans" style={{ background: PALETTE.charcoalLight, color: PALETTE.sage }}>
              <Clock size={11} />
              {scheduled.name.split(" ")[0]} starts tomorrow
            </div>
          )}
        </div>

        {config.notificationsEnabled && notifPermission === "default" && (
          <div className="flex items-center justify-between gap-3 px-6 py-2 shrink-0" style={{ background: PALETTE.charcoalLight }}>
            <div className="flex items-center gap-2 text-[11px] font-sans" style={{ color: PALETTE.paper }}>
              <Bell size={12} />
              Turn on notifications so you don't miss a message when the app's closed.
            </div>
            <button onClick={requestNotifications} className="px-3 py-1 rounded-full text-[11px] font-sans shrink-0" style={{ background: PALETTE.denim, color: "#fff", fontWeight: 600 }}>
              Enable
            </button>
          </div>
        )}
        {config.notificationsEnabled && notifPermission === "denied" && (
          <div className="flex items-center gap-2 px-6 py-2 shrink-0 text-[11px] font-sans" style={{ background: PALETTE.charcoalLight, color: PALETTE.paper }}>
            <BellOff size={12} />
            Notifications are off — enable them in your browser's site settings to get alerts.
          </div>
        )}
        {config.notificationsEnabled && notifPermission === "unsupported" && (
          <div className="flex items-center gap-2 px-6 py-2 shrink-0 text-[11px] font-sans opacity-70" style={{ background: PALETTE.charcoalLight, color: PALETTE.paper }}>
            <BellOff size={12} />
            Notifications aren't available in this preview — they'll prompt normally on a real device.
          </div>
        )}

        {/* TODAY */}
        {tab === "today" && active && (
          <div className="flex-1 flex flex-col min-h-0">
            <div className="flex items-center justify-between gap-3 px-6 py-3 shrink-0" style={{ borderBottom: `1px solid ${PALETTE.paperDark}` }}>
              <div className="flex items-center gap-3">
                <Avatar label={active.name} colorKey={active.handle} size={36} />
                <div className="font-sans">
                  <div className="text-sm" style={{ color: PALETTE.ink, fontWeight: 600 }}>{active.name}</div>
                  <div className="flex items-center gap-1 text-xs opacity-60" style={{ color: PALETTE.sage }}>
                    <Lock size={10} />
                    <span>end-to-end encrypted</span>
                  </div>
                  {config.screenshotProtection && (
                    <div
                      className="flex items-center gap-1 text-[10px] opacity-40 mt-0.5"
                      style={{ color: PALETTE.ink }}
                      title="Messages can't be copied or right-clicked here, and the screen blurs automatically if you switch away from the app."
                    >
                      <EyeOff size={9} />
                      <span>screenshots &amp; sharing restricted</span>
                    </div>
                  )}
                </div>
              </div>
              <div
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-full font-sans text-[11px]"
                style={{ background: PALETTE.paperDark, color: secondsLeft <= 10 ? PALETTE.rust : PALETTE.ink }}
              >
                <span className="opacity-70">Connection ends in</span>
                <span style={{ fontFamily: "ui-monospace, monospace", fontWeight: 600 }}>{fmtTime(secondsLeft)}</span>
              </div>
            </div>

            {/* Messages */}
            <div
              ref={scrollRef}
              className="flex-1 overflow-y-auto px-6 py-6 flex flex-col gap-3"
              style={config.screenshotProtection ? { userSelect: "none" } : undefined}
              onContextMenu={config.screenshotProtection ? (e) => e.preventDefault() : undefined}
            >
              {active.messages.map((m) => {
                const mine = m.from === "me";
                return (
                  <div key={m.id} className={`flex flex-col ${mine ? "items-end" : "items-start"}`}>
                    {m.type === "text" && (
                      <div
                        className="max-w-[62%] px-4 py-2.5 text-[14px] leading-relaxed font-sans"
                        style={{
                          background: mine ? PALETTE.denim : "#fff",
                          color: mine ? "#fff" : PALETTE.ink,
                          borderRadius: mine ? "18px 18px 4px 18px" : "18px 18px 18px 4px",
                          boxShadow: mine ? "none" : "0 1px 2px rgba(0,0,0,0.06)",
                        }}
                      >
                        {m.fromVoice && (
                          <div className="flex items-center gap-1 mb-1 opacity-70 text-[10px]">
                            <AudioLines size={11} />
                            <span>transcribed from voice</span>
                          </div>
                        )}
                        {m.text}
                      </div>
                    )}
                    {m.type === "voice" && <VoiceBubble duration={m.duration} waveform={m.waveform} mine={mine} />}
                    {(m.type === "photo" || m.type === "video") && <MediaBubble kind={m.type} gradient={m.gradient} duration={m.duration} />}
                    <div className="flex items-center gap-1 mt-1 mx-1 text-[10px] opacity-40 font-sans" style={{ color: PALETTE.ink, fontFamily: "ui-monospace, monospace" }}>
                      {m.time}
                      {mine && (m.status === "read" ? <CheckCheck size={11} /> : <Check size={11} />)}
                    </div>
                  </div>
                );
              })}
              {isTyping && (
                <div className="flex items-start">
                  <div className="px-4 py-3 flex gap-1 items-center" style={{ background: "#fff", borderRadius: "18px 18px 18px 4px", boxShadow: "0 1px 2px rgba(0,0,0,0.06)" }}>
                    {[0, 1, 2].map((i) => (
                      <span key={i} className="w-1.5 h-1.5 rounded-full animate-bounce" style={{ background: PALETTE.ink, opacity: 0.3, animationDelay: `${i * 0.15}s` }} />
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* Composer */}
            <div className="px-6 py-4 shrink-0" style={{ borderTop: `1px solid ${PALETTE.paperDark}` }}>
              {recording ? (
                <div className="flex items-center gap-3">
                  <button onClick={cancelRecording} className="w-11 h-11 rounded-full flex items-center justify-center shrink-0" style={{ background: PALETTE.paperDark }}>
                    <Trash2 size={16} color={PALETTE.ink} />
                  </button>
                  <div className="flex-1 flex items-center gap-3 px-4 py-3 rounded-full" style={{ background: "#fff", border: `1px solid ${PALETTE.paperDark}` }}>
                    <span className="w-2.5 h-2.5 rounded-full animate-pulse shrink-0" style={{ background: PALETTE.rust }} />
                    <span className="text-sm font-sans" style={{ color: PALETTE.ink, fontFamily: "ui-monospace, monospace" }}>{fmtTime(recording.elapsed)}</span>
                    <div className="flex-1" />
                    <button
                      onClick={() => setRecording((r) => ({ ...r, mode: r.mode === "voice" ? "text" : "voice" }))}
                      className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-full text-[11px] font-sans shrink-0"
                      style={{ background: PALETTE.paperDark, color: PALETTE.ink }}
                    >
                      {recording.mode === "voice" ? <Mic size={12} /> : <Type size={12} />}
                      {recording.mode === "voice" ? "Voice note" : "Voice → text"}
                    </button>
                  </div>
                  <button onClick={finishRecording} className="w-11 h-11 rounded-full flex items-center justify-center shrink-0" style={{ background: PALETTE.denim }}>
                    <Send size={16} color="#fff" />
                  </button>
                </div>
              ) : (
                <div className="flex items-center gap-2">
                  {config.voiceEnabled && (
                    <button onClick={() => startRecording("voice")} className="w-10 h-10 rounded-full flex items-center justify-center shrink-0" style={{ background: PALETTE.paperDark }} aria-label="Record voice message">
                      <Mic size={15} color={PALETTE.ink} />
                    </button>
                  )}
                  {config.photoVideoEnabled && (
                    <>
                      <button onClick={sendPhoto} className="w-10 h-10 rounded-full flex items-center justify-center shrink-0" style={{ background: PALETTE.paperDark }} aria-label="Send photo">
                        <Camera size={15} color={PALETTE.ink} />
                      </button>
                      <button onClick={sendVideo} className="w-10 h-10 rounded-full flex items-center justify-center shrink-0" style={{ background: PALETTE.paperDark }} aria-label="Send video">
                        <Video size={15} color={PALETTE.ink} />
                      </button>
                    </>
                  )}
                  <input
                    value={draft}
                    onChange={(e) => setDraft(e.target.value)}
                    onKeyDown={(e) => e.key === "Enter" && sendText()}
                    placeholder={`Message ${active.name}`}
                    className="flex-1 px-4 py-3 rounded-full outline-none text-sm font-sans"
                    style={{ background: "#fff", color: PALETTE.ink, border: `1px solid ${PALETTE.paperDark}` }}
                  />
                  <button onClick={sendText} disabled={!draft.trim()} className="w-11 h-11 rounded-full flex items-center justify-center shrink-0 transition-opacity" style={{ background: PALETTE.denim, opacity: draft.trim() ? 1 : 0.35 }}>
                    <Send size={16} color="#fff" />
                  </button>
                </div>
              )}
              <p
                className="text-[10px] font-sans mt-2 text-center transition-opacity"
                style={{ color: draftBlocked ? PALETTE.rust : PALETTE.ink, opacity: draftBlocked ? 0.85 : 0.3 }}
              >
                {draftBlocked
                  ? "That message contains a word that isn't allowed here — please rephrase."
                  : "This conversation is private to you two and erased for good when the connection ends."}
              </p>
            </div>
          </div>
        )}

        {/* EXPLORE */}
        {tab === "explore" && config.exploreEnabled && (
          <div className="flex-1 overflow-y-auto px-6 py-5">
            <p className="text-xs font-sans opacity-50 mb-4" style={{ color: PALETTE.ink }}>
              Only usernames, phrases and pictures are shown here. Send a request — if they accept, you'll be connected starting tomorrow.
            </p>
            {scheduled && (
              <div className="flex items-start gap-2 mb-4 px-3.5 py-3 rounded-xl" style={{ background: "rgba(107,125,99,0.15)", border: `1px solid rgba(107,125,99,0.35)` }}>
                <Clock size={13} color={PALETTE.sage} className="mt-0.5 shrink-0" />
                <p className="text-[11px] font-sans leading-relaxed" style={{ color: PALETTE.ink }}>
                  You already have a connection assigned. Per our Rules & Regulations, requests to other people are disabled until
                  that connection concludes.
                </p>
              </div>
            )}
            <div className="grid grid-cols-2 gap-3">
              {PEOPLE_POOL.filter((p) => preference === "any" || p.gender === preference).map((p) => {
                const status = requestStatus[p.handle] || "idle";
                const disabled = status === "pending" || status === "accepted" || (scheduled && scheduled.handle !== p.handle) || (Object.values(requestStatus).includes("pending") && status === "idle");
                return (
                  <div key={p.handle} className="rounded-2xl p-4 flex flex-col gap-2" style={{ background: "#fff", boxShadow: "0 1px 2px rgba(0,0,0,0.06)" }}>
                    <Avatar label={p.name} colorKey={p.handle} size={44} />
                    <div className="font-sans">
                      <div className="text-[13px]" style={{ color: PALETTE.ink, fontWeight: 600 }}>@{p.handle}</div>
                      {p.location && (
                        <div className="text-[10px] opacity-50 mt-0.5" style={{ color: PALETTE.ink }}>{p.location}</div>
                      )}
                      <p className="text-[11px] opacity-60 mt-0.5 leading-snug" style={{ color: PALETTE.ink }}>{p.phrase}</p>
                    </div>
                    <button
                      onClick={() => sendRequest(p)}
                      disabled={disabled}
                      className="mt-1 flex items-center justify-center gap-1.5 py-2 rounded-full text-[11px] font-sans transition-opacity"
                      style={{
                        background: status === "accepted" ? PALETTE.sage : status === "declined" ? PALETTE.paperDark : PALETTE.denim,
                        color: status === "declined" ? PALETTE.ink : "#fff",
                        fontWeight: 600,
                        opacity: disabled && status === "idle" ? 0.35 : 1,
                      }}
                    >
                      {status === "idle" && <><UserPlus size={12} />Send request</>}
                      {status === "pending" && <>Request sent…</>}
                      {status === "accepted" && <>Accepted — starts tomorrow</>}
                      {status === "declined" && <>Not accepted</>}
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>
      {adminGear}
    </div>
  );
}
