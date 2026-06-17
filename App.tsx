import { useState, useEffect, useRef } from "react";
import { 
  BookOpen, Search, Moon, Sun, Menu, X, 
  CloudOff, ShieldAlert, BadgeCheck, Volume2, 
  Sparkles, CheckCircle2, Languages, Edit3, 
  Save, Download, KeyRound, LogOut, Trash2, 
  Share2, Play, Info
} from "lucide-react";
import firebase from "firebase/compat/app";
import "firebase/compat/auth";
import "firebase/compat/firestore";

// Essential transitional connectors and conjunctions for Telc B2 exam
const CONNECTORS = [
  "Meiner Meinung nach", "Ich bin der Meinung, dass", "Ein weiteres großes Argument", "Zudem wird betont", 
  "Ich betrachte", "Darüber hinaus", "Anstatt", "Was meine persönlichen Erfahrungen betrifft", 
  "Vielleicht können wir uns darauf einigen", "Zusammenfassend lässt sich sagen", 
  "In erster Linie", "Das sehe ich genauso", "Ich sehe das anders", "Das stimmt zwar", "Genau", "Allerdings",
  "auf lange Sicht", "Einerseits", "Andererseits", "weil", "da", "sodass", "obwohl", "trotzdem"
];

// Firebase Web Configuration
const firebaseConfig = {
  apiKey: "AIzaSyC3kDSd9nOxT_j9hgi8Z1kgegbrwGnWTfY",
  authDomain: "b2telc-6e061.firebaseapp.com",
  databaseURL: "https://b2telc-6e061-default-rtdb.europe-west1.firebasedatabase.app",
  projectId: "b2telc-6e061",
  storageBucket: "b2telc-6e061.firebasestorage.app",
  messagingSenderId: "593882455085",
  appId: "1:593882455085:web:6a0a531ea4d1e0e950aca4",
  measurementId: "G-SPHLVHRL6K"
};

// Initialize Firebase once
if (!firebase.apps.length) {
  firebase.initializeApp(firebaseConfig);
}
const auth = firebase.auth();
const db = firebase.firestore();

interface Topic {
  id: number;
  title_de: string;
  title_en: string;
  title_ar: string;
  einleitung_de: string;
  einleitung_en: string;
  einleitung_ar: string;
  pro_de: string[];
  pro_en: string[];
  pro_ar: string[];
  contra_de: string[];
  contra_en: string[];
  contra_ar: string[];
  pers_erfahrung_de: string;
  pers_erfahrung_en: string;
  pers_erfahrung_ar: string;
  dialog: Array<{
    role: string;
    de: string;
    en: string;
    ar: string;
  }>;
  schluss_de: string;
  schluss_en: string;
  schluss_ar: string;
  keywords: string;
}

export default function App() {
  const [topics, setTopics] = useState<Topic[]>([]);
  const [activeIdx, setActiveIdx] = useState<number>(0);
  const [loading, setLoading] = useState<boolean>(true);
  const [searchVal, setSearchVal] = useState<string>("");
  const [showHighlights, setShowHighlights] = useState<boolean>(true);
  const [activeView, setActiveView] = useState<string>("both"); // both, de_ar, all, de, en, ar
  const [isEditMode, setIsEditMode] = useState<boolean>(false);
  const [learnedList, setLearnedList] = useState<number[]>(() => {
    return JSON.parse(localStorage.getItem("learned_topics_1_52") || "[]");
  });
  
  // Theme and UI States
  const [isDark, setIsDark] = useState<boolean>(() => {
    return localStorage.getItem("theme_mode_1_52") === "dark" || 
      (!("theme_mode_1_52" in localStorage) && window.matchMedia("(prefers-color-scheme: dark)").matches);
  });
  const [sidebarOpen, setSidebarOpen] = useState<boolean>(false);
  const [showToolsMenu, setShowToolsMenu] = useState<boolean>(false);

  // Authentication & Collaboration
  const [currentUser, setCurrentUser] = useState<firebase.User | null>(null);
  const [selectedUserKey, setSelectedUserKey] = useState<string>("mohammed");
  const [password, setPassword] = useState<string>("");
  const [rememberMe, setRememberMe] = useState<boolean>(true);
  const [syncStatus, setSyncStatus] = useState<string>("offline"); // offline, syncing, active

  // Installation Promotion Prompt Storage
  const [installPrompt, setInstallPrompt] = useState<any>(null);

  // Listening/Speaking Speech Output Mode helper
  const [isSpeaking, setIsSpeaking] = useState<boolean>(false);

  // Parse connective expressions and outline highlighted text blocks safely
  const formatConnectors = (htmlText: string) => {
    if (!showHighlights || !htmlText) return htmlText;
    let temp = htmlText;
    const sorted = [...CONNECTORS].sort((a, b) => b.length - a.length);
    sorted.forEach(word => {
      const escaped = word.replace(/[-\/\\^$*+?.()|[\]{}]/g, '\\$&');
      const regex = new RegExp(`(?<=^|[^a-zA-ZäöüÄÖÜß])${escaped}(?=[^a-zA-ZäöüÄÖÜß]|$)`, 'gi');
      temp = temp.replace(regex, `<span class="bg-yellow-200 dark:bg-yellow-950/40 text-amber-900 dark:text-yellow-200 px-1 font-bold rounded shadow-sm border-b border-amber-400">$&</span>`);
    });
    return temp;
  };

  // Sync state to local storage
  useEffect(() => {
    localStorage.setItem("learned_topics_1_52", JSON.stringify(learnedList));
  }, [learnedList]);

  // Load and subscribe themes
  useEffect(() => {
    const rootEl = document.documentElement;
    if (isDark) {
      rootEl.classList.add("dark");
    } else {
      rootEl.classList.remove("dark");
    }
    localStorage.setItem("theme_mode_1_52", isDark ? "dark" : "light");
  }, [isDark]);

  // Listen to PWA installation invites
  useEffect(() => {
    const handleBeforeInstallPrompt = (e: Event) => {
      e.preventDefault();
      setInstallPrompt(e);
    };
    window.addEventListener("beforeinstallprompt", handleBeforeInstallPrompt);
    return () => {
      window.removeEventListener("beforeinstallprompt", handleBeforeInstallPrompt);
    };
  }, []);

  // Listen to authentications status
  useEffect(() => {
    const unsubscribe = auth.onAuthStateChanged((user) => {
      setCurrentUser(user);
      if (user) {
        setSyncStatus("active");
      } else {
        setSyncStatus("offline");
      }
    });
    return unsubscribe;
  }, []);

  // Hydrate full syllabus directory
  useEffect(() => {
    async function loadData() {
      setLoading(true);
      try {
        const response = await fetch("/topics.json");
        if (!response.ok) throw new Error("Database load failure");
        const baseTopics: Topic[] = await response.json();

        // Integrate offline / local storage or cloud edits
        if (currentUser) {
          setSyncStatus("syncing");
          const snapshot = await db.collection("users")
            .doc(currentUser.uid)
            .collection("edited_topics")
            .get();
          
          snapshot.forEach(doc => {
            const data = doc.data();
            const idx = baseTopics.findIndex(t => t.id === parseInt(doc.id));
            if (idx !== -1) {
              baseTopics[idx] = { ...baseTopics[idx], ...data };
            }
          });
          setSyncStatus("active");
        } else {
          const localEdits = localStorage.getItem("edited_topics_data_1_52");
          if (localEdits) {
            const parsed = JSON.parse(localEdits);
            parsed.forEach((localVal: Topic) => {
              const idx = baseTopics.findIndex(t => t.id === localVal.id);
              if (idx !== -1) {
                baseTopics[idx] = { ...baseTopics[idx], ...localVal };
              }
            });
          }
        }

        setTopics(baseTopics);
      } catch (err) {
        console.error("Hydration error:", err);
      } finally {
        setLoading(false);
      }
    }
    loadData();
  }, [currentUser]);

  // Push individual topic level adjustments into Local Cache or Firestore
  const updateActiveTopicContent = async (updatedFields: Partial<Topic>) => {
    const activeTopic = topics[activeIdx];
    if (!activeTopic) return;

    const copy = [...topics];
    copy[activeIdx] = { ...activeTopic, ...updatedFields } as Topic;
    setTopics(copy);

    if (currentUser) {
      setSyncStatus("syncing");
      try {
        await db.collection("users")
          .doc(currentUser.uid)
          .collection("edited_topics")
          .doc(activeTopic.id.toString())
          .set(updatedFields, { merge: true });
        setSyncStatus("active");
      } catch (err) {
        console.error("Firestore sync error:", err);
        setSyncStatus("error");
      }
    } else {
      localStorage.setItem("edited_topics_data_1_52", JSON.stringify(copy));
    }
  };

  // Sign in handler
  const handleLogin = async () => {
    if (!password) {
      alert("Achtung: Bitte geben Sie das Passwort ein.");
      return;
    }
    setSyncStatus("syncing");
    const email = `${selectedUserKey}@b2telc.com`;
    try {
      const persistence = rememberMe 
        ? firebase.auth.Auth.Persistence.LOCAL 
        : firebase.auth.Auth.Persistence.SESSION;
      await auth.setPersistence(persistence);
      await auth.signInWithEmailAndPassword(email, password);
      setPassword("");
    } catch (err: any) {
      alert("Fehler bei der Anmeldung: " + err.message);
      setSyncStatus("error");
    }
  };

  // Registration handler
  const handleSignUp = async () => {
    if (!password || password.length < 6) {
      alert("Achtung: Das Passwort muss mindestens 6 Zeichen lang sein.");
      return;
    }
    setSyncStatus("syncing");
    const email = `${selectedUserKey}@b2telc.com`;
    try {
      await auth.createUserWithEmailAndPassword(email, password);
      alert("Benutzerkonto erfolgreich angelegt und synchronisiert!");
      setPassword("");
    } catch (err: any) {
      alert("Fehler bei der Registrierung: " + err.message);
      setSyncStatus("error");
    }
  };

  // Reset custom topic tweaks to original
  const handleResetTopicEdits = async () => {
    if (confirm("Möchten Sie alle benutzerdefinierten Änderungen für dieses Thema verwerfen und die Werkseinstellungen laden?")) {
      const activeTopic = topics[activeIdx];
      if (currentUser) {
        setSyncStatus("syncing");
        try {
          await db.collection("users")
            .doc(currentUser.uid)
            .collection("edited_topics")
            .doc(activeTopic.id.toString())
            .delete();
          alert("Änderungen gelöscht. Daten werden aktualisiert...");
          window.location.reload();
        } catch (err) {
          console.error("Failure to delete doc:", err);
        }
      } else {
        localStorage.removeItem("edited_topics_data_1_52");
        alert("Lokale Änderungen gelöscht. Daten werden aktualisiert...");
        window.location.reload();
      }
    }
  };

  // Text-To-Speech engine play
  const triggerAudioSyllables = () => {
    const topic = topics[activeIdx];
    if (!topic) return;

    if (isSpeaking) {
      window.speechSynthesis.cancel();
      setIsSpeaking(false);
      return;
    }

    const sentences: string[] = [];
    sentences.push(topic.einleitung_de);
    topic.pro_de.forEach(x => sentences.push(x));
    topic.contra_de.forEach(x => sentences.push(x));
    sentences.push(topic.pers_erfahrung_de);
    topic.dialog.forEach(d => sentences.push(`${d.role} sagt: ${d.de}`));
    sentences.push(topic.schluss_de);

    const fullTalk = sentences.join(". ");
    const utterance = new SpeechSynthesisUtterance(fullTalk);
    utterance.lang = "de-DE";
    utterance.rate = 0.95;
    
    utterance.onend = () => setIsSpeaking(false);
    utterance.onerror = () => setIsSpeaking(false);

    setIsSpeaking(true);
    window.speechSynthesis.speak(utterance);
  };

  // Individual Dialog block reading helpers
  const triggerSingleSpeechText = (text: string) => {
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = "de-DE";
    utterance.rate = 0.9;
    window.speechSynthesis.speak(utterance);
  };

  // Trigger PWA installation invite
  const executeAppInstallation = async () => {
    if (!installPrompt) return;
    installPrompt.prompt();
    const { outcome } = await installPrompt.userChoice;
    console.log(`PWA install option decided: ${outcome}`);
    setInstallPrompt(null);
  };

  // Export current full JSON package
  const triggerDataExport = () => {
    const filename = "TELC_B2_Discussion_Trainer_Export.json";
    const str = "data:text/json;charset=utf-8," + encodeURIComponent(JSON.stringify(topics, null, 2));
    const dlAnchor = document.createElement("a");
    dlAnchor.setAttribute("href", str);
    dlAnchor.setAttribute("download", filename);
    document.body.appendChild(dlAnchor);
    dlAnchor.click();
    dlAnchor.remove();
  };

  // Filter list by title, tags or content matches
  const filteredTopics = topics.filter(t => {
    const q = searchVal.toLowerCase();
    return t.title_de.toLowerCase().includes(q) || t.title_en.toLowerCase().includes(q) || t.keywords.toLowerCase().includes(q);
  });

  const parsedActiveTopic = topics[activeIdx];
  const totalLearnedFraction = topics.length > 0 ? (learnedList.length / topics.length) * 100 : 0;

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-900 text-slate-800 dark:text-slate-100 font-sans flex flex-col transition-colors duration-300">
      
      {/* 1. APP NAVBAR HEADER */}
      <nav id="header-navbar" className="flex items-center justify-between px-6 py-4 bg-white dark:bg-slate-800 border-b border-slate-200 dark:border-slate-700 sticky top-0 z-40 shadow-sm transition-all">
        <div className="flex items-center gap-4">
          <button 
            id="mobile-navigation-toggle"
            onClick={() => setSidebarOpen(!sidebarOpen)}
            className="p-2 lg:hidden bg-slate-100 hover:bg-slate-200 dark:bg-slate-700 dark:hover:bg-slate-600 rounded-xl transition"
          >
            {sidebarOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
          
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 bg-indigo-600 rounded-xl flex items-center justify-center text-white shadow-md shadow-indigo-600/20">
              <BookOpen className="w-5 h-5" />
            </div>
            <div>
              <h1 className="text-[17px] font-black tracking-tight leading-tight">B2 Trainer</h1>
              <p className="text-[10px] text-indigo-600 dark:text-indigo-400 font-bold uppercase tracking-wider">TELC Mündliche Prüfung</p>
            </div>
          </div>
        </div>

        {/* Global Progress indicator & Theme Switcher */}
        <div className="flex items-center gap-3">
          <div className="hidden sm:flex items-center gap-3 bg-slate-100 dark:bg-slate-800/80 px-4 py-2 rounded-2xl border border-slate-200/50 dark:border-slate-700/50 text-xs">
            <span className="font-bold text-slate-400 uppercase tracking-widest text-[9px]">Lernfortschritt:</span>
            <div className="w-24 bg-slate-200 dark:bg-slate-700 h-2.5 rounded-full overflow-hidden">
              <div 
                className="bg-indigo-600 h-full rounded-full transition-all duration-500" 
                style={{ width: `${totalLearnedFraction}%` }}
              />
            </div>
            <span className="font-extrabold">{learnedList.length} / {topics.length}</span>
          </div>

          {/* Install Banner Prompt button */}
          {installPrompt && (
            <button 
              id="header-install"
              onClick={executeAppInstallation}
              className="hidden md:flex items-center gap-2 cursor-pointer bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold text-xs px-3.5 py-2.5 rounded-xl shadow-md transition transform active:scale-95"
            >
              <Download className="w-4 h-4" />
              <span>App installieren</span>
            </button>
          )}

          {/* Theme switcher */}
          <button 
            id="theme-switch"
            onClick={() => setIsDark(!isDark)}
            className="p-2.5 bg-slate-100 hover:bg-slate-200 dark:bg-slate-700 dark:hover:bg-slate-600 rounded-xl text-slate-600 dark:text-slate-300 transition"
          >
            {isDark ? <Sun className="w-5 h-5 text-amber-400" /> : <Moon className="w-5 h-5" />}
          </button>
        </div>
      </nav>

      {/* Main stage wrap */}
      <div className="flex flex-1 relative overflow-hidden">

        {/* 2. SIDEBAR TOPICAL MENU */}
        <aside 
          id="sidebar-syllabus"
          className={`absolute lg:static inset-y-0 left-0 w-80 bg-white dark:bg-slate-800 border-r border-slate-200 dark:border-slate-700/80 flex flex-col z-35 transition-transform duration-300 ${
            sidebarOpen ? "translate-x-0" : "-translate-x-full lg:translate-x-0"
          }`}
        >
          {/* Syllabus search head */}
          <div className="p-4 border-b border-slate-200 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-800/40">
            <h3 className="text-[10px] font-black uppercase text-slate-400 tracking-wider mb-2.5">Prüfungsthemen (52 Themen)</h3>
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
              <input 
                type="text" 
                placeholder="Themen durchsuchen..."
                value={searchVal}
                onChange={(e) => setSearchVal(e.target.value)}
                className="w-full pl-9 pr-3 py-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500 shadow-inner"
              />
            </div>
          </div>

          {/* Syllabus items list */}
          <div className="flex-1 overflow-y-auto p-3 space-y-1.5 scrollbar-thin scrollbar-thumb-slate-300 dark:scrollbar-thumb-slate-700">
            {loading ? (
              <div className="py-12 text-center text-slate-400 text-xs font-semibold animate-pulse">Lade Lernkarteien...</div>
            ) : filteredTopics.length === 0 ? (
              <div className="py-12 text-center text-slate-400 text-xs font-semibold">Keine Übereinstimmung gefunden.</div>
            ) : (
              filteredTopics.map((topic, i) => {
                const globalIndex = topics.findIndex(t => t.id === topic.id);
                const isActive = globalIndex === activeIdx;
                const completed = learnedList.includes(topic.id);

                return (
                  <button
                    key={topic.id}
                    onClick={() => {
                      setActiveIdx(globalIndex);
                      setSidebarOpen(false);
                    }}
                    className={`w-full text-left p-3.5 rounded-2xl border transition-all flex items-start gap-3.5 relative ${
                      isActive 
                        ? "bg-indigo-50/80 dark:bg-indigo-950/20 border-indigo-200/50 dark:border-indigo-900 ring-4 ring-indigo-500/5" 
                        : "bg-transparent border-transparent hover:bg-slate-50 dark:hover:bg-slate-700/50"
                    }`}
                  >
                    {/* Completion marker */}
                    <div className="mt-1">
                      {completed ? (
                        <CheckCircle2 className="w-4 h-4 text-emerald-500" />
                      ) : (
                        <div className="w-4 h-4 rounded-full border border-slate-300 dark:border-slate-600 flex items-center justify-center text-[8px] font-black text-slate-400 dark:text-slate-500">
                          {topic.id}
                        </div>
                      )}
                    </div>

                    <div className="flex-1 min-w-0">
                      <p className={`text-xs font-bold leading-snug truncate ${isActive ? "text-indigo-600 dark:text-indigo-400" : "text-slate-700 dark:text-slate-200"}`}>
                        {topic.title_de}
                      </p>
                      <p className="text-[10px] text-slate-400 dark:text-slate-500 truncate mt-0.5 leading-none italic font-medium">
                        {topic.title_en}
                      </p>
                    </div>
                  </button>
                );
              })
            )}
          </div>

          {/* Sync Setup footer */}
          <div className="p-4 border-t border-slate-200 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-900/10">
            <button 
              id="sidebar-advanced"
              onClick={() => setShowToolsMenu(!showToolsMenu)}
              className="w-full bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 border border-slate-200 dark:border-slate-700 px-4 py-2.5 rounded-xl text-xs font-bold transition flex items-center justify-between shadow-sm"
            >
              <span className="flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-indigo-500" />
                <span>Optionen & Bearbeitung</span>
              </span>
              <span className={`text-[10px] text-slate-400 transition-transform ${showToolsMenu ? "rotate-180" : ""}`}>▼</span>
            </button>

            {showToolsMenu && (
              <div className="mt-2 space-y-2 bg-white dark:bg-slate-800 border border-slate-200/80 dark:border-slate-700/80 p-3 rounded-2xl shadow-inner scroll-smooth">
                {/* Bearbeitungsmodus Toggle */}
                <button 
                  onClick={() => setIsEditMode(!isEditMode)}
                  className={`w-full py-2.5 px-3 rounded-xl border text-xs font-extrabold flex items-center justify-center gap-2 shadow-sm transition-all ${
                    isEditMode 
                      ? "bg-indigo-600 text-white border-indigo-500"
                      : "bg-slate-100 hover:bg-slate-200 dark:bg-slate-700 dark:hover:bg-slate-600 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-600"
                  }`}
                >
                  <Edit3 className="w-4 h-4" />
                  <span>Bearbeitungsmodus: {isEditMode ? "AN" : "AUS"}</span>
                </button>

                {/* Export Data */}
                <button 
                  onClick={triggerDataExport}
                  className="w-full bg-indigo-50 hover:bg-indigo-100 dark:bg-indigo-950/20 text-indigo-700 dark:text-indigo-400 border border-indigo-100 dark:border-indigo-900/50 py-2.5 px-3 rounded-xl text-xs font-extrabold flex items-center justify-center gap-2 shadow-sm transition-all"
                >
                  <Download className="w-4 h-4" />
                  <span>Themen exportieren</span>
                </button>

                {/* Reset current modifications */}
                <button 
                  onClick={handleResetTopicEdits}
                  className="w-full hover:bg-rose-50 dark:hover:bg-rose-950/20 text-rose-600 py-2 rounded-xl text-[10px] font-black uppercase tracking-wider block text-center transition-all"
                >
                  Thema zurücksetzen
                </button>

                {/* Direct App Install trigger */}
                {installPrompt && (
                  <button 
                    onClick={executeAppInstallation}
                    className="w-full bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold text-xs py-2.5 rounded-xl shadow-md transition"
                  >
                    Offline-App installieren
                  </button>
                )}
              </div>
            )}
          </div>
        </aside>

        {/* 3. MAIN INTERACTIVE CONTENT AREA */}
        <main className="flex-1 overflow-y-auto p-4 sm:p-6 lg:p-8 space-y-6">

          {/* Database Collaboration Workspace synchronization panel */}
          <div id="collaboration-sync-panel" className="bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700/80 rounded-2xl p-5 shadow-sm transition-all">
            {!currentUser ? (
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div className="space-y-0.5">
                  <h3 className="text-xs font-extrabold text-slate-400 uppercase tracking-widest flex items-center gap-1.5">
                    <span className="w-2 h-2 rounded-full bg-amber-500 animate-ping"></span>
                    Speicher-Synchronisierung
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400 font-medium">Melden Sie sich an, um Ihren individuellen Fortschritt und eigene Notizen in der Cloud zu sichern.</p>
                </div>
                
                <div className="flex flex-wrap items-center gap-2.5">
                  <select 
                    value={selectedUserKey}
                    onChange={(e) => setSelectedUserKey(e.target.value)}
                    className="text-xs bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 px-3 py-2.5 rounded-xl font-bold transition-all text-slate-700 dark:text-slate-200"
                  >
                    <option value="mohammed">Mohammed Jdeed</option>
                    <option value="mai">Mai Hasan</option>
                  </select>
                  <div className="relative">
                    <input 
                      type="password" 
                      placeholder="Kennwort"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      className="text-xs bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 px-3.5 py-2.5 rounded-xl text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-indigo-500 font-bold w-32"
                    />
                  </div>
                  <button 
                    onClick={handleLogin}
                    className="text-xs bg-indigo-600 hover:bg-indigo-700 text-white font-extrabold px-4 py-2.5 rounded-xl shadow-sm transition transform active:scale-95"
                  >
                    Laden
                  </button>
                  <button 
                    onClick={handleSignUp}
                    className="text-xs bg-slate-200 hover:bg-slate-300 dark:bg-slate-700 dark:hover:bg-slate-600 text-slate-700 dark:text-slate-200 font-extrabold px-4 py-2.5 rounded-xl shadow-sm transition transform active:scale-95"
                  >
                    Registrieren
                  </button>
                </div>
              </div>
            ) : (
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-emerald-50 dark:bg-emerald-950/20 border border-emerald-100 dark:border-emerald-900/30 flex items-center justify-center text-emerald-600 dark:text-emerald-400">
                    <BadgeCheck className="w-5 h-5" />
                  </div>
                  <div>
                    <h3 className="text-xs font-black uppercase text-emerald-600 dark:text-emerald-400 tracking-wider">Cloud-Synch Status: Aktiv</h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400 font-medium">
                      Angemeldet als <span className="font-extrabold text-slate-700 dark:text-slate-200">{currentUser.email}</span>. Alle Änderungen sind in Echtzeit gesichert.
                    </p>
                  </div>
                </div>
                <button 
                  onClick={() => auth.signOut()}
                  className="text-xs bg-slate-100 hover:bg-slate-200 dark:bg-slate-700 dark:hover:bg-slate-600 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-600 px-4 py-2.5 rounded-xl font-extrabold transition-all"
                >
                  Abmelden
                </button>
              </div>
            )}
          </div>

          {/* Interactive display header card */}
          {parsedActiveTopic ? (
            <div className="bg-white dark:bg-slate-800 border-b-2 border-indigo-600 rounded-3xl p-6 shadow-sm space-y-6 transition-all duration-300">
              
              {/* Head display details */}
              <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
                <div>
                  <span id="label-tag-topic_id" className="inline-flex items-center mb-2 px-3 py-1 bg-indigo-50 dark:bg-indigo-950/30 border border-indigo-200/50 dark:border-indigo-900 rounded-lg text-xs font-black text-indigo-700 dark:text-indigo-400 uppercase tracking-widest leading-none">
                    Thema {parsedActiveTopic.id}
                  </span>
                  
                  {isEditMode ? (
                    <div className="space-y-2 mt-1">
                      <input 
                        type="text" 
                        value={parsedActiveTopic.title_de} 
                        onChange={(e) => updateActiveTopicContent({ title_de: e.target.value })}
                        className="w-full text-xl font-bold bg-slate-100 dark:bg-slate-900 p-2.5 rounded-xl border border-slate-200 dark:border-slate-700 focus:outline-none focus:ring-2 focus:ring-indigo-500 font-sans"
                      />
                      <input 
                        type="text" 
                        value={parsedActiveTopic.title_en} 
                        onChange={(e) => updateActiveTopicContent({ title_en: e.target.value })}
                        className="w-full text-sm italic bg-slate-100 dark:bg-slate-900 p-2.5 rounded-xl border border-slate-200 dark:border-slate-700 focus:outline-none focus:ring-2 focus:ring-indigo-500 font-sans"
                      />
                    </div>
                  ) : (
                    <>
                      <h2 className="text-xl md:text-2xl font-black text-slate-800 dark:text-white leading-tight">
                        {parsedActiveTopic.title_de}
                      </h2>
                      <p className="text-sm text-slate-400 dark:text-slate-500 italic font-medium mt-1">
                        {parsedActiveTopic.title_en}
                      </p>
                    </>
                  )}
                </div>

                {/* System View config layout */}
                <div className="flex flex-wrap items-center gap-3">
                  <div className="flex flex-col gap-1">
                    <span className="text-[9px] font-black uppercase text-slate-400 tracking-wider">Sprachansicht</span>
                    <select 
                      id="opt-lang"
                      value={activeView}
                      onChange={(e) => setActiveView(e.target.value)}
                      className="text-xs bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-700/80 px-3 py-2.5 rounded-xl font-bold text-slate-700 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-indigo-500 shadow-sm"
                    >
                      <option value="both">DE & EN (Bilingual)</option>
                      <option value="de_ar">DE & AR (Bilingual)</option>
                      <option value="all">DE, EN & AR (Trilingual)</option>
                      <option value="de">Nur Deutsch (Prüfungsmodus)</option>
                      <option value="en">Nur Englisch</option>
                      <option value="ar">Nur Arabisch</option>
                    </select>
                  </div>

                  <div className="flex flex-col gap-1">
                    <span className="text-[9px] font-black uppercase text-slate-400 tracking-wider">Highlighting</span>
                    <button 
                      onClick={() => setShowHighlights(!showHighlights)}
                      className={`text-xs px-3.5 py-2.5 rounded-xl font-bold shadow-sm transition border ${
                        showHighlights 
                          ? "bg-indigo-600 text-white border-indigo-500" 
                          : "bg-slate-100 text-slate-700 dark:bg-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-600"
                      }`}
                    >
                      Highlights: {showHighlights ? "AN" : "AUS"}
                    </button>
                  </div>

                  <div className="flex flex-col gap-1">
                    <span className="text-[9px] font-black uppercase text-slate-400 tracking-wider">Lernstatus</span>
                    <button 
                      onClick={() => {
                        const next = learnedList.includes(parsedActiveTopic.id)
                          ? learnedList.filter(id => id !== parsedActiveTopic.id)
                          : [...learnedList, parsedActiveTopic.id];
                        setLearnedList(next);
                      }}
                      className={`text-xs px-4 py-2.5 border rounded-xl font-black transition flex items-center gap-2 ${
                        learnedList.includes(parsedActiveTopic.id)
                          ? "bg-emerald-600 hover:bg-emerald-700 text-white border-emerald-500"
                          : "bg-white hover:bg-slate-50 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700"
                      }`}
                    >
                      <CheckCircle2 className="w-4 h-4" />
                      <span>{learnedList.includes(parsedActiveTopic.id) ? "Gelernt" : "Dranbleiben"}</span>
                    </button>
                  </div>

                  <div className="flex flex-col gap-1">
                    <span className="text-[9px] font-black uppercase text-slate-400 tracking-wider">Vorlesen</span>
                    <button 
                      onClick={triggerAudioSyllables}
                      className={`text-xs px-4 py-2.5 border rounded-xl font-black transition flex items-center gap-2 ${
                        isSpeaking
                          ? "bg-rose-500 text-white border-rose-400"
                          : "bg-slate-100 text-slate-700 dark:bg-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-600"
                      }`}
                    >
                      <Volume2 className="w-4 h-4" />
                      <span>{isSpeaking ? "Stoppen" : "Anhören"}</span>
                    </button>
                  </div>
                </div>
              </div>

              {/* Editable Notification Information Banner */}
              {isEditMode && (
                <div id="editable-help-banner" className="bg-amber-50 dark:bg-amber-950/20 border border-amber-200/50 dark:border-amber-900 rounded-2xl p-4 flex items-center gap-3 text-amber-800 dark:text-amber-200">
                  <Info className="w-5 h-5 flex-shrink-0" />
                  <p className="text-xs font-semibold leading-relaxed">
                    <strong>Bearbeitungs-Tipp:</strong> Sie können direkt in die Textblöcke unten klicken, um diese anzupassen. Alle Änderungen werden automatisch lokal bzw. in Ihrer Cloud-Datenbank gesichert.
                  </p>
                </div>
              )}

              {/* CORE METABLOCKS GRID */}
              <div className="space-y-6">
                
                {/* 1. EINLEITUNG BLOCK */}
                <div className="bg-slate-50 hover:bg-slate-100/50 dark:bg-slate-900/50 dark:hover:bg-slate-900 border-l-4 border-indigo-500/80 rounded-2xl p-5 md:p-6 transition-all">
                  <h4 className="text-[10px] font-black uppercase tracking-wider text-indigo-600 dark:text-indigo-400 mb-3 flex items-center gap-2">
                    <span>📚</span> 1. Einleitung (Introduction)
                  </h4>
                  {isEditMode ? (
                    <div className="space-y-2">
                      <textarea 
                        className="w-full text-sm p-3 bg-white dark:bg-slate-800 rounded-xl border border-slate-200 dark:border-slate-700"
                        value={parsedActiveTopic.einleitung_de} 
                        onChange={(e) => updateActiveTopicContent({ einleitung_de: e.target.value })}
                        rows={3}
                      />
                      <textarea 
                        className="w-full text-xs italic p-3 bg-white dark:bg-slate-800 rounded-xl border border-slate-200 dark:border-slate-700"
                        value={parsedActiveTopic.einleitung_en} 
                        onChange={(e) => updateActiveTopicContent({ einleitung_en: e.target.value })}
                        rows={2}
                      />
                      <textarea 
                        className="w-full text-sm p-3 bg-white dark:bg-slate-800 rounded-xl border border-slate-200 dark:border-slate-700 text-right font-medium"
                        value={parsedActiveTopic.einleitung_ar} 
                        onChange={(e) => updateActiveTopicContent({ einleitung_ar: e.target.value })}
                        rows={2}
                        dir="rtl"
                      />
                    </div>
                  ) : (
                    <>
                      {(activeView === "both" || activeView === "de_ar" || activeView === "all" || activeView === "de") && (
                        <p 
                          className="text-base text-slate-700 dark:text-slate-200 leading-relaxed font-semibold cursor-pointer"
                          onClick={() => triggerSingleSpeechText(parsedActiveTopic.einleitung_de)}
                          dangerouslySetInnerHTML={{ __html: formatConnectors(parsedActiveTopic.einleitung_de) }}
                        />
                      )}
                      {(activeView === "both" || activeView === "all" || activeView === "en") && (
                        <p className="text-sm text-slate-400 dark:text-slate-500 font-medium italic mt-2.5">
                          {parsedActiveTopic.einleitung_en}
                        </p>
                      )}
                      {(activeView === "de_ar" || activeView === "all" || activeView === "ar") && (
                        <p className="text-base text-slate-500 dark:text-slate-400 font-medium text-right mt-2.5 leading-relaxed font-sans" dir="rtl">
                          {parsedActiveTopic.einleitung_ar}
                        </p>
                      )}
                    </>
                  )}
                </div>

                {/* 2. PRO & CONTRA BLOCK */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  
                  {/* PRO VALUES */}
                  <div className="bg-slate-50 hover:bg-slate-100/50 dark:bg-slate-900/50 dark:hover:bg-slate-900 border-l-4 border-emerald-500 rounded-2xl p-5 md:p-6 transition-all">
                    <h4 className="text-[10px] font-black uppercase tracking-wider text-emerald-600 dark:text-emerald-400 mb-3.5 flex items-center gap-2">
                      <span>✓</span> PRO-Argumente (Dafür)
                    </h4>
                    <div className="space-y-4">
                      {parsedActiveTopic.pro_de.map((pro, i) => (
                        <div key={i} className="border-b border-dashed border-slate-200 dark:border-slate-800 pb-3 last:border-0 last:pb-0">
                          {isEditMode ? (
                            <div className="space-y-2">
                              <textarea 
                                className="w-full text-xs p-2 bg-white dark:bg-slate-800 rounded-lg border"
                                value={pro} 
                                onChange={(e) => {
                                  const updated = [...parsedActiveTopic.pro_de];
                                  updated[i] = e.target.value;
                                  updateActiveTopicContent({ pro_de: updated });
                                }}
                                rows={2}
                              />
                              <textarea 
                                className="w-full text-xs italic p-2 bg-white dark:bg-slate-800 rounded-lg border"
                                value={parsedActiveTopic.pro_en ? parsedActiveTopic.pro_en[i] : ""} 
                                onChange={(e) => {
                                  const updated = [...(parsedActiveTopic.pro_en || [])];
                                  updated[i] = e.target.value;
                                  updateActiveTopicContent({ pro_en: updated });
                                }}
                                rows={2}
                              />
                              <textarea 
                                className="w-full text-xs p-2 bg-white dark:bg-slate-800 rounded-lg border text-right font-medium"
                                value={parsedActiveTopic.pro_ar ? parsedActiveTopic.pro_ar[i] : ""} 
                                onChange={(e) => {
                                  const updated = [...(parsedActiveTopic.pro_ar || [])];
                                  updated[i] = e.target.value;
                                  updateActiveTopicContent({ pro_ar: updated });
                                }}
                                rows={2}
                                dir="rtl"
                              />
                            </div>
                          ) : (
                            <>
                              {(activeView === "both" || activeView === "de_ar" || activeView === "all" || activeView === "de") && (
                                <p 
                                  className="text-sm font-bold text-slate-700 dark:text-slate-200 cursor-pointer"
                                  onClick={() => triggerSingleSpeechText(pro)}
                                  dangerouslySetInnerHTML={{ __html: formatConnectors(pro) }}
                                />
                              )}
                              {(activeView === "both" || activeView === "all" || activeView === "en") && (
                                <p className="text-xs text-slate-400 dark:text-slate-500 italic mt-1">
                                  {parsedActiveTopic.pro_en ? parsedActiveTopic.pro_en[i] : ""}
                                </p>
                              )}
                              {(activeView === "de_ar" || activeView === "all" || activeView === "ar") && (
                                <p className="text-sm text-slate-500 dark:text-slate-400 text-right mt-1 leading-relaxed font-sans" dir="rtl">
                                  {parsedActiveTopic.pro_ar ? parsedActiveTopic.pro_ar[i] : ""}
                                </p>
                              )}
                            </>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* CONTRA VALUES */}
                  <div className="bg-slate-50 hover:bg-slate-100/50 dark:bg-slate-900/50 dark:hover:bg-slate-900 border-l-4 border-rose-500 rounded-2xl p-5 md:p-6 transition-all">
                    <h4 className="text-[10px] font-black uppercase tracking-wider text-rose-600 dark:text-rose-400 mb-3.5 flex items-center gap-2">
                      <span>✗</span> CONTRA-Argumente (Dagegen)
                    </h4>
                    <div className="space-y-4">
                      {parsedActiveTopic.contra_de.map((contra, i) => (
                        <div key={i} className="border-b border-dashed border-slate-200 dark:border-slate-800 pb-3 last:border-0 last:pb-0">
                          {isEditMode ? (
                            <div className="space-y-2">
                              <textarea 
                                className="w-full text-xs p-2 bg-white dark:bg-slate-800 rounded-lg border"
                                value={contra} 
                                onChange={(e) => {
                                  const updated = [...parsedActiveTopic.contra_de];
                                  updated[i] = e.target.value;
                                  updateActiveTopicContent({ contra_de: updated });
                                }}
                                rows={2}
                              />
                              <textarea 
                                className="w-full text-xs italic p-2 bg-white dark:bg-slate-800 rounded-lg border"
                                value={parsedActiveTopic.contra_en ? parsedActiveTopic.contra_en[i] : ""} 
                                onChange={(e) => {
                                  const updated = [...(parsedActiveTopic.contra_en || [])];
                                  updated[i] = e.target.value;
                                  updateActiveTopicContent({ contra_en: updated });
                                }}
                                rows={2}
                              />
                              <textarea 
                                className="w-full text-xs p-2 bg-white dark:bg-slate-800 rounded-lg border text-right font-medium"
                                value={parsedActiveTopic.contra_ar ? parsedActiveTopic.contra_ar[i] : ""} 
                                onChange={(e) => {
                                  const updated = [...(parsedActiveTopic.contra_ar || [])];
                                  updated[i] = e.target.value;
                                  updateActiveTopicContent({ contra_ar: updated });
                                }}
                                rows={2}
                                dir="rtl"
                              />
                            </div>
                          ) : (
                            <>
                              {(activeView === "both" || activeView === "de_ar" || activeView === "all" || activeView === "de") && (
                                <p 
                                  className="text-sm font-bold text-slate-700 dark:text-slate-200 cursor-pointer"
                                  onClick={() => triggerSingleSpeechText(contra)}
                                  dangerouslySetInnerHTML={{ __html: formatConnectors(contra) }}
                                />
                              )}
                              {(activeView === "both" || activeView === "all" || activeView === "en") && (
                                <p className="text-xs text-slate-400 dark:text-slate-500 italic mt-1">
                                  {parsedActiveTopic.contra_en ? parsedActiveTopic.contra_en[i] : ""}
                                </p>
                              )}
                              {(activeView === "de_ar" || activeView === "all" || activeView === "ar") && (
                                <p className="text-sm text-slate-500 dark:text-slate-400 text-right mt-1 leading-relaxed font-sans" dir="rtl">
                                  {parsedActiveTopic.contra_ar ? parsedActiveTopic.contra_ar[i] : ""}
                                </p>
                              )}
                            </>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>

                </div>

                {/* 3. PERSÖNLICHE ERFAHRUNG BLOCK */}
                <div className="bg-slate-50 hover:bg-slate-100/50 dark:bg-slate-900/50 dark:hover:bg-slate-900 border-l-4 border-amber-500 rounded-2xl p-5 md:p-6 transition-all">
                  <h4 className="text-[10px] font-black uppercase tracking-wider text-amber-600 dark:text-amber-400 mb-3 flex items-center gap-2">
                    <span>⚓</span> 3. Persönliche Erfahrung (Personal Experience)
                  </h4>
                  {isEditMode ? (
                    <div className="space-y-2">
                      <textarea 
                        className="w-full text-sm p-3 bg-white dark:bg-slate-800 rounded-xl border border-slate-200 dark:border-slate-700"
                        value={parsedActiveTopic.pers_erfahrung_de} 
                        onChange={(e) => updateActiveTopicContent({ pers_erfahrung_de: e.target.value })}
                        rows={3}
                      />
                      <textarea 
                        className="w-full text-xs italic p-3 bg-white dark:bg-slate-800 rounded-xl border border-slate-200 dark:border-slate-700"
                        value={parsedActiveTopic.pers_erfahrung_en} 
                        onChange={(e) => updateActiveTopicContent({ pers_erfahrung_en: e.target.value })}
                        rows={2}
                      />
                      <textarea 
                        className="w-full text-sm p-3 bg-white dark:bg-slate-800 rounded-xl border border-slate-200 dark:border-slate-700 text-right font-medium"
                        value={parsedActiveTopic.pers_erfahrung_ar} 
                        onChange={(e) => updateActiveTopicContent({ pers_erfahrung_ar: e.target.value })}
                        rows={2}
                        dir="rtl"
                      />
                    </div>
                  ) : (
                    <>
                      {(activeView === "both" || activeView === "de_ar" || activeView === "all" || activeView === "de") && (
                        <p 
                          className="text-sm font-bold text-slate-700 dark:text-slate-200 leading-relaxed cursor-pointer"
                          onClick={() => triggerSingleSpeechText(parsedActiveTopic.pers_erfahrung_de)}
                          dangerouslySetInnerHTML={{ __html: formatConnectors(parsedActiveTopic.pers_erfahrung_de) }}
                        />
                      )}
                      {(activeView === "both" || activeView === "all" || activeView === "en") && (
                        <p className="text-xs text-slate-400 dark:text-slate-500 italic mt-2 font-medium">
                          {parsedActiveTopic.pers_erfahrung_en}
                        </p>
                      )}
                      {(activeView === "de_ar" || activeView === "all" || activeView === "ar") && (
                        <p className="text-sm text-slate-500 dark:text-slate-400 text-right mt-2 leading-relaxed" dir="rtl">
                          {parsedActiveTopic.pers_erfahrung_ar}
                        </p>
                      )}
                    </>
                  )}
                </div>

                {/* 4. CHAT SIMULATION DIALOG */}
                <div className="bg-slate-50 hover:bg-slate-100/50 dark:bg-slate-900/50 dark:hover:bg-slate-900 border-l-4 border-purple-500 rounded-2xl p-5 md:p-6 transition-all">
                  <h4 className="text-[10px] font-black uppercase tracking-wider text-purple-600 dark:text-purple-400 mb-4 flex items-center gap-2">
                    <span>💬</span> 4. Mündliche Prüfungssimulation (Dialogue Transcript)
                  </h4>
                  
                  <div className="space-y-4">
                    {parsedActiveTopic.dialog.map((chat, i) => {
                      const isA = chat.role.includes("Schüler A");
                      const alignClass = isA ? "items-start pr-8" : "items-end pl-8 text-right";
                      const bubbleColor = isA 
                        ? "bg-white dark:bg-slate-800 border-l-4 border-indigo-500" 
                        : "bg-indigo-50/50 dark:bg-indigo-950/20 border-r-4 border-indigo-500 text-left";

                      return (
                        <div key={i} className={`flex flex-col ${alignClass}`}>
                          <div className={`p-4 rounded-xl border border-slate-200/60 dark:border-slate-700/60 shadow-sm max-w-[95%] transition ${bubbleColor}`}>
                            <span className="text-[9px] font-black dark:text-indigo-400 tracking-wider block mb-1 text-indigo-600">
                              {chat.role}
                            </span>
                            
                            {isEditMode ? (
                              <div className="space-y-2 text-left">
                                <textarea 
                                  className="w-full text-xs p-2 bg-slate-100 dark:bg-slate-900 border"
                                  value={chat.de} 
                                  onChange={(e) => {
                                    const updated = [...parsedActiveTopic.dialog];
                                    updated[i] = { ...chat, de: e.target.value };
                                    updateActiveTopicContent({ dialog: updated });
                                  }}
                                  rows={2}
                                />
                                <textarea 
                                  className="w-full text-xs italic p-2 bg-slate-100 dark:bg-slate-900 border"
                                  value={chat.en} 
                                  onChange={(e) => {
                                    const updated = [...parsedActiveTopic.dialog];
                                    updated[i] = { ...chat, en: e.target.value };
                                    updateActiveTopicContent({ dialog: updated });
                                  }}
                                  rows={2}
                                />
                                <textarea 
                                  className="w-full text-xs p-2 bg-slate-100 dark:bg-slate-900 border text-right font-medium"
                                  value={chat.ar} 
                                  onChange={(e) => {
                                    const updated = [...parsedActiveTopic.dialog];
                                    updated[i] = { ...chat, ar: e.target.value };
                                    updateActiveTopicContent({ dialog: updated });
                                  }}
                                  rows={2}
                                  dir="rtl"
                                />
                              </div>
                            ) : (
                              <>
                                {(activeView === "both" || activeView === "de_ar" || activeView === "all" || activeView === "de") && (
                                  <p 
                                    className="text-sm font-semibold text-slate-700 dark:text-slate-200 leading-relaxed cursor-pointer"
                                    onClick={() => triggerSingleSpeechText(chat.de)}
                                    dangerouslySetInnerHTML={{ __html: formatConnectors(chat.de) }}
                                  />
                                )}
                                {(activeView === "both" || activeView === "all" || activeView === "en") && (
                                  <p className="text-xs text-slate-400 dark:text-slate-500 italic mt-1.5 leading-snug">
                                    {chat.en}
                                  </p>
                                )}
                                {(activeView === "de_ar" || activeView === "all" || activeView === "ar") && (
                                  <p className="text-sm text-slate-500 dark:text-slate-400 font-medium text-right mt-1.5 leading-relaxed font-sans" dir="rtl">
                                    {chat.ar}
                                  </p>
                                )}
                              </>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* 5. GEMEINSAME LÖSUNG BLOCK */}
                <div className="bg-slate-50 hover:bg-slate-100/50 dark:bg-slate-900/50 dark:hover:bg-slate-900 border-l-4 border-emerald-500 rounded-2xl p-5 md:p-6 transition-all">
                  <h4 className="text-[10px] font-black uppercase tracking-wider text-emerald-600 dark:text-emerald-400 mb-3 flex items-center gap-2">
                    <span>💡</span> 5. Gemeinsame Lösung & Schlussfolgerung (Fazit)
                  </h4>
                  {isEditMode ? (
                    <div className="space-y-2">
                      <textarea 
                        className="w-full text-sm p-3 bg-white dark:bg-slate-800 rounded-xl border border-slate-200 dark:border-slate-700"
                        value={parsedActiveTopic.schluss_de} 
                        onChange={(e) => updateActiveTopicContent({ schluss_de: e.target.value })}
                        rows={3}
                      />
                      <textarea 
                        className="w-full text-xs italic p-3 bg-white dark:bg-slate-800 rounded-xl border border-slate-200 dark:border-slate-700"
                        value={parsedActiveTopic.schluss_en} 
                        onChange={(e) => updateActiveTopicContent({ schluss_en: e.target.value })}
                        rows={2}
                      />
                      <textarea 
                        className="w-full text-sm p-3 bg-white dark:bg-slate-800 rounded-xl border border-slate-200 dark:border-slate-700 text-right font-medium"
                        value={parsedActiveTopic.schluss_ar} 
                        onChange={(e) => updateActiveTopicContent({ schluss_ar: e.target.value })}
                        rows={2}
                        dir="rtl"
                      />
                    </div>
                  ) : (
                    <>
                      {(activeView === "both" || activeView === "de_ar" || activeView === "all" || activeView === "de") && (
                        <p 
                          className="text-sm font-bold text-slate-700 dark:text-slate-200 leading-relaxed cursor-pointer"
                          onClick={() => triggerSingleSpeechText(parsedActiveTopic.schluss_de)}
                          dangerouslySetInnerHTML={{ __html: formatConnectors(parsedActiveTopic.schluss_de) }}
                        />
                      )}
                      {(activeView === "both" || activeView === "all" || activeView === "en") && (
                        <p className="text-xs text-slate-400 dark:text-slate-500 italic mt-2.5 font-medium">
                          {parsedActiveTopic.schluss_en}
                        </p>
                      )}
                      {(activeView === "de_ar" || activeView === "all" || activeView === "ar") && (
                        <p className="text-sm text-slate-500 dark:text-slate-400 text-right mt-2.5 leading-relaxed font-sans" dir="rtl">
                          {parsedActiveTopic.schluss_ar}
                        </p>
                      )}
                    </>
                  )}
                </div>

                {/* 6. SCHLÜSSELWÖRTER KEYS BADGES */}
                <div className="bg-slate-50 hover:bg-slate-100/50 dark:bg-slate-900/50 dark:hover:bg-slate-900 border-l-4 border-slate-500 rounded-2xl p-5 md:p-6 transition-all">
                  <h4 className="text-[10px] font-black uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-3 flex items-center gap-2">
                    <span>🗝</span> 6. Vokabeln & Schlüsselwörter (Keywords)
                  </h4>
                  
                  {isEditMode ? (
                    <input 
                      type="text"
                      className="w-full text-xs font-mono bg-white dark:bg-slate-800 border p-3 rounded-xl"
                      value={parsedActiveTopic.keywords}
                      onChange={(e) => updateActiveTopicContent({ keywords: e.target.value })}
                      placeholder="Wörter kommagetrennt eingeben..."
                    />
                  ) : (
                    <div className="flex flex-wrap gap-2">
                      {parsedActiveTopic.keywords.split(",").map((kw, i) => {
                        const word = kw.trim();
                        if (!word) return null;
                        return (
                          <span 
                            key={i}
                            className="bg-white dark:bg-slate-800 px-3 py-1.5 border border-slate-200 dark:border-slate-700/80 rounded-xl text-xs font-bold text-slate-600 dark:text-slate-300 shadow-sm"
                          >
                            {word}
                          </span>
                        );
                      })}
                    </div>
                  )}
                </div>

              </div>

            </div>
          ) : (
            <div className="py-24 text-center text-slate-400 text-sm font-semibold">Lernkarte wird geladen...</div>
          )}

        </main>
      </div>
      
    </div>
  );
}
