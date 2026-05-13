import { useState, useEffect, useRef, useCallback } from "react";
import {
  auth,
  loginWithGoogle,
  logout,
  watchAuth,
  saveUserData,
  loadUserData,
  subscribeUserData,
} from "./firebase.js";
import {
  ensureCalendar,
  upsertEvent,
  deleteEvent,
  fetchAllSsAimEvents,
} from "./gcal.js";

// ── Theme ─────────────────────────────────────────────────
const THEMES = {
  dark: {
    bg: "#0a0a0a", bg2: "#111", bg3: "#161616", bg4: "#1c1c1c",
    border: "#222", border2: "#2a2a2a",
    text: "#e8e2d6", text2: "#a09890", text3: "#585450",
    card: "#131313", cardHover: "#181818",
  },
  light: {
    bg: "#f4f2ee", bg2: "#fff", bg3: "#f9f8f6", bg4: "#eeecea",
    border: "#ddd8d0", border2: "#ccc8c0",
    text: "#1a1816", text2: "#6a6460", text3: "#aaa8a4",
    card: "#fff", cardHover: "#f9f8f6",
  },
};
const ACCENT = "#38b48b";
const ACCENT2 = "#2a9070";
const ACCENT_DIM = "#38b48b28";
const ACCENT_MID = "#38b48b60";

// ── Storage ───────────────────────────────────────────────
const S = {
  get: (k, d) => { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch { return d; } },
  set: (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} },
};
let _id = Date.now();
const uid = () => `${++_id}`;

// ── Time ──────────────────────────────────────────────────
const HOUR_H = 64;
const DAY_START = 5, DAY_END = 25, TOTAL_H = DAY_END - DAY_START;
const m2t = m => `${String(Math.floor(m / 60) % 24).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
const nowMin = () => { const n = new Date(); return n.getHours() * 60 + n.getMinutes(); };

const dateKey = (d = new Date()) => {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
};
const todayKey = () => dateKey();

const DEFAULT_DOMAINS = [
  { id: "bar", label: "予備試験", color: "#c8a84a" },
  { id: "hp", label: "HP副業", color: "#38b48b" },
  { id: "vt", label: "事務所", color: "#9a6ed4" },
  { id: "univ", label: "大学", color: "#5a9bd4" },
  { id: "life", label: "生活", color: "#888" },
];

// ══════════════════════════════════════════════════════════
export default function SsAim() {
  // ── 認証状態 ──
  const [user, setUser] = useState(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [cloudSyncing, setCloudSyncing] = useState(false);
  const [gcalSyncing, setGcalSyncing] = useState(false);
  const [gcalEnabled, setGcalEnabled] = useState(() => S.get("sa_gcal_enabled", false));

  // ── アプリ状態 ──
  const [theme, setTheme] = useState(() => S.get("sa_theme", "dark"));
  const [tab, setTab] = useState("dashboard");
  const [domains, setDomains] = useState(() => S.get("sa_domains", DEFAULT_DOMAINS));
  const [tasks, setTasks] = useState(() => S.get("sa_tasks2", []));
  const [schedMap, setSchedMap] = useState(() => S.get("sa_schedmap", {}));
  const [habitDefs, setHabitDefs] = useState(() => S.get("sa_hdef2", [
    { id: "study", label: "予備試験", icon: "⚖️" },
    { id: "water", label: "水2L", icon: "💧" },
    { id: "exercise", label: "運動", icon: "🏃" },
    { id: "phone", label: "スマホ制限", icon: "📵" },
  ]));
  const [habitLog, setHabitLog] = useState(() => S.get("sa_hlog2", {}));
  const [weights, setWeights] = useState(() => S.get("sa_weights2", []));
  const [goalWeight, setGoalWeight] = useState(() => S.get("sa_goalw", ""));
  const [toast, setToast] = useState(null);
  const [planDate, setPlanDate] = useState(todayKey());
  const [planFullscreen, setPlanFullscreen] = useState(false);
  const [planWeekView, setPlanWeekView] = useState(false);

  const T = THEMES[theme];

  // ── 認証監視 ──
  useEffect(() => {
    const unsub = watchAuth((u) => {
      setUser(u);
      setAuthLoading(false);
    });
    return unsub;
  }, []);

  // ── クラウド初回読み込み（ログイン直後） ──
  const isInitialCloudLoad = useRef(true);
  useEffect(() => {
    if (!user) {
      isInitialCloudLoad.current = true;
      return;
    }
    let cancelled = false;
    (async () => {
      try {
        const cloud = await loadUserData(user.uid);
        if (cancelled) return;
        if (cloud) {
          // クラウドにデータがあれば取り込む
          if (cloud.domains) setDomains(cloud.domains);
          if (cloud.tasks) setTasks(cloud.tasks);
          if (cloud.schedMap) setSchedMap(cloud.schedMap);
          if (cloud.habitDefs) setHabitDefs(cloud.habitDefs);
          if (cloud.habitLog) setHabitLog(cloud.habitLog);
          if (cloud.weights) setWeights(cloud.weights);
          if (cloud.goalWeight !== undefined) setGoalWeight(cloud.goalWeight);
          if (cloud.gcalEnabled !== undefined) setGcalEnabled(cloud.gcalEnabled);
          showToast("クラウドから読み込みました ✓");
        } else {
          // 初回ログイン: ローカルデータをクラウドへアップ
          await saveUserData(user.uid, {
            domains, tasks, schedMap, habitDefs, habitLog, weights, goalWeight,
            gcalEnabled,
          });
          showToast("初回ログイン: データをクラウドへ保存しました ✓");
        }
        // 少し待ってからクラウド書き込みを有効化
        setTimeout(() => { isInitialCloudLoad.current = false; }, 800);
      } catch (e) {
        console.error("Cloud load error:", e);
        showToast("クラウド読込でエラー", "err");
        isInitialCloudLoad.current = false;
      }
    })();
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user]);

  // ── localStorage 永続化 ──
  useEffect(() => { S.set("sa_theme", theme); }, [theme]);
  useEffect(() => { S.set("sa_domains", domains); }, [domains]);
  useEffect(() => { S.set("sa_tasks2", tasks); }, [tasks]);
  useEffect(() => { S.set("sa_schedmap", schedMap); }, [schedMap]);
  useEffect(() => { S.set("sa_hdef2", habitDefs); }, [habitDefs]);
  useEffect(() => { S.set("sa_hlog2", habitLog); }, [habitLog]);
  useEffect(() => { S.set("sa_weights2", weights); }, [weights]);
  useEffect(() => { S.set("sa_goalw", goalWeight); }, [goalWeight]);
  useEffect(() => { S.set("sa_gcal_enabled", gcalEnabled); }, [gcalEnabled]);

  // ── クラウド自動保存（デバウンス） ──
  useEffect(() => {
    if (!user || isInitialCloudLoad.current) return;
    setCloudSyncing(true);
    const tid = setTimeout(async () => {
      try {
        await saveUserData(user.uid, {
          domains, tasks, schedMap, habitDefs, habitLog, weights, goalWeight, gcalEnabled,
        });
      } catch (e) {
        console.error("Cloud save error:", e);
      } finally {
        setCloudSyncing(false);
      }
    }, 1500);
    return () => { clearTimeout(tid); setCloudSyncing(false); };
  }, [user, domains, tasks, schedMap, habitDefs, habitLog, weights, goalWeight, gcalEnabled]);

  const showToast = (msg, type = "ok") => { setToast({ msg, type }); setTimeout(() => setToast(null), 2500); };

  // ── Task ops ──
  const addTask = t => { setTasks(p => [{ id: uid(), done: false, doneDate: null, ...t }, ...p]); showToast("タスクを追加しました ✓"); };
  const toggleDone = id => {
    setTasks(p => p.map(t => t.id === id ? { ...t, done: !t.done, doneDate: !t.done ? todayKey() : null } : t));
    // GCal側もタイトル更新
    if (gcalEnabled) {
      const task = tasks.find(t => t.id === id);
      if (task) {
        const isPlaced = Object.entries(schedMap).find(([_, arr]) => arr.find(s => s.taskId === id));
        if (isPlaced) {
          const [dateStr, arr] = isPlaced;
          const sched = arr.find(s => s.taskId === id);
          syncTaskToGCal({ ...task, done: !task.done }, sched, dateStr);
        }
      }
    }
  };
  const deleteTask = id => {
    setTasks(p => p.filter(t => t.id !== id));
    setSchedMap(p => { const n = { ...p }; Object.keys(n).forEach(k => { n[k] = n[k].filter(s => s.taskId !== id); }); return n; });
    if (gcalEnabled) deleteFromGCal(id);
  };
  const updateTask = (id, patch) => {
    setTasks(p => p.map(t => t.id === id ? { ...t, ...patch } : t));
    if (gcalEnabled) {
      const task = tasks.find(t => t.id === id);
      if (task) {
        const isPlaced = Object.entries(schedMap).find(([_, arr]) => arr.find(s => s.taskId === id));
        if (isPlaced) {
          const [dateStr, arr] = isPlaced;
          const sched = arr.find(s => s.taskId === id);
          syncTaskToGCal({ ...task, ...patch }, sched, dateStr);
        }
      }
    }
  };

  // ── Schedule ops ──
  const placeTask = (taskId, startMin, durMin, date = planDate) => {
    setSchedMap(p => ({ ...p, [date]: [...(p[date] || []).filter(s => s.taskId !== taskId), { id: uid(), taskId, startMin, durMin: durMin || 60 }] }));
    if (gcalEnabled) {
      const task = tasks.find(t => t.id === taskId);
      if (task) syncTaskToGCal(task, { startMin, durMin: durMin || 60 }, date);
    }
  };
  const removeFromSched = (taskId, date = planDate) => {
    setSchedMap(p => ({ ...p, [date]: (p[date] || []).filter(s => s.taskId !== taskId) }));
    if (gcalEnabled) deleteFromGCal(taskId);
  };
  const updateSched = (taskId, startMin, durMin, date = planDate) => {
    setSchedMap(p => ({ ...p, [date]: (p[date] || []).map(s => s.taskId === taskId ? { ...s, startMin, durMin } : s) }));
    if (gcalEnabled) {
      const task = tasks.find(t => t.id === taskId);
      if (task) syncTaskToGCal(task, { startMin, durMin }, date);
    }
  };

  // ── GCal sync helpers ──
  const syncTaskToGCal = async (task, sched, dateStr) => {
    try {
      const calId = await ensureCalendar();
      const domain = domains.find(d => d.id === task.domain);
      await upsertEvent(calId, {
        taskId: task.id,
        title: task.text,
        dateStr,
        startMin: sched.startMin,
        durMin: sched.durMin,
        domainLabel: domain?.label,
        done: task.done,
      });
    } catch (e) {
      console.error("GCal sync error:", e);
      if (e.message === "TOKEN_EXPIRED" || e.message === "NO_TOKEN") {
        showToast("Googleカレンダーの再ログインが必要です", "err");
        setGcalEnabled(false);
      }
    }
  };
  const deleteFromGCal = async (taskId) => {
    try {
      const calId = await ensureCalendar();
      await deleteEvent(calId, taskId);
    } catch (e) {
      console.error("GCal delete error:", e);
    }
  };

  // GCal -> アプリ への取り込み
  const pullFromGCal = async () => {
    setGcalSyncing(true);
    try {
      const calId = await ensureCalendar();
      const events = await fetchAllSsAimEvents(calId);
      // schedMapを更新
      setSchedMap(prev => {
        const next = { ...prev };
        // 既存のSs aim由来の予定を一旦クリアして再構築
        events.forEach(ev => {
          if (!tasks.find(t => t.id === ev.taskId)) return; // タスクがないものはスキップ
          const arr = (next[ev.dateStr] || []).filter(s => s.taskId !== ev.taskId);
          arr.push({ id: uid(), taskId: ev.taskId, startMin: ev.startMin, durMin: ev.durMin });
          next[ev.dateStr] = arr;
        });
        return next;
      });
      showToast(`GCalから ${events.length} 件取得しました ✓`);
    } catch (e) {
      console.error("GCal pull error:", e);
      if (e.message === "TOKEN_EXPIRED" || e.message === "NO_TOKEN") {
        showToast("Googleカレンダーの再ログインが必要です", "err");
        setGcalEnabled(false);
      } else {
        showToast("GCal取得でエラー", "err");
      }
    } finally {
      setGcalSyncing(false);
    }
  };

  // GCal連携ON時の初期化
  const enableGCal = async () => {
    try {
      await ensureCalendar();
      setGcalEnabled(true);
      showToast("Googleカレンダー連携を有効化しました ✓");
    } catch (e) {
      console.error(e);
      if (e.message === "TOKEN_EXPIRED" || e.message === "NO_TOKEN") {
        showToast("再ログインしてください", "err");
      } else {
        showToast("有効化に失敗しました", "err");
      }
    }
  };

  // ── Habit ops ──
  const toggleHabit = (hid, date = todayKey()) => setHabitLog(p => ({ ...p, [date]: { ...(p[date] || {}), [hid]: !(p[date] || {})[hid] } }));

  // ── Export/Import ──
  const exportData = () => {
    const data = {
      version: "1.0", exportDate: new Date().toISOString(),
      domains, tasks, schedMap, habitDefs, habitLog, weights, goalWeight, theme,
    };
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `ss-aim-backup-${todayKey()}.json`;
    a.click();
    URL.revokeObjectURL(url);
    showToast("エクスポートしました ✓");
  };
  const importData = (file) => {
    const reader = new FileReader();
    reader.onload = (e) => {
      try {
        const data = JSON.parse(e.target.result);
        if (data.domains) setDomains(data.domains);
        if (data.tasks) setTasks(data.tasks);
        if (data.schedMap) setSchedMap(data.schedMap);
        if (data.habitDefs) setHabitDefs(data.habitDefs);
        if (data.habitLog) setHabitLog(data.habitLog);
        if (data.weights) setWeights(data.weights);
        if (data.goalWeight !== undefined) setGoalWeight(data.goalWeight);
        if (data.theme) setTheme(data.theme);
        showToast("インポートしました ✓");
      } catch (err) {
        showToast("インポート失敗", "err");
        console.error(err);
      }
    };
    reader.readAsText(file);
  };

  const todaySched = schedMap[planDate] || [];
  const unscheduled = tasks.filter(t => !t.done && !todaySched.find(s => s.taskId === t.id));

  const css = `
    @import url('https://fonts.googleapis.com/css2?family=Noto+Sans+JP:wght@300;400;500;700&display=swap');
    * { box-sizing: border-box; margin: 0; padding: 0; }
    ::-webkit-scrollbar { width: 4px; height: 4px; }
    ::-webkit-scrollbar-track { background: transparent; }
    ::-webkit-scrollbar-thumb { background: ${T.border2}; border-radius: 2px; }
    input[type=date]::-webkit-calendar-picker-indicator { filter: ${theme === "dark" ? "invert(0.6)" : "none"}; cursor: pointer; }
    input[type=color] { border: none; padding: 0; background: none; width: 32px; height: 32px; cursor: pointer; border-radius: 50%; overflow: hidden; }
    .task-card { transition: all 0.15s; }
    .task-card:hover { background: ${T.cardHover} !important; }
    @keyframes slideIn { from { opacity:0; transform:translateY(8px); } to { opacity:1; transform:translateY(0); } }
    @keyframes toastIn { from { opacity:0; transform:translateX(20px); } to { opacity:1; transform:translateX(0); } }
    @keyframes spin { to { transform: rotate(360deg); } }
  `;

  // ── ログイン前画面 ──
  if (authLoading) {
    return (
      <div style={{ height: "100vh", background: T.bg, color: T.text, display: "flex", alignItems: "center", justifyContent: "center", fontFamily: "'Noto Sans JP', sans-serif" }}>
        <style>{css}</style>
        <div style={{ fontSize: 14, color: T.text2 }}>読み込み中...</div>
      </div>
    );
  }
  if (!user) {
    return <LoginView T={T} theme={theme} setTheme={setTheme} css={css} showToast={showToast} />;
  }

  // ── メイン画面 ──
  return (
    <div style={{ height: "100vh", background: T.bg, color: T.text, fontFamily: "'Noto Sans JP', sans-serif", display: "flex", flexDirection: "column", overflow: "hidden" }}>
      <style>{css}</style>

      {toast && (
        <div style={{ position: "fixed", top: 16, right: 16, zIndex: 999, background: toast.type === "ok" ? ACCENT : "#e05555", color: "#fff", padding: "10px 16px", borderRadius: 10, fontSize: 13, fontWeight: 500, animation: "toastIn 0.2s ease", boxShadow: "0 4px 20px #0006" }}>
          {toast.msg}
        </div>
      )}

      {planFullscreen && (
        <div style={{ position: "fixed", inset: 0, background: T.bg, zIndex: 90, display: "flex", flexDirection: "column" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "12px 16px", borderBottom: `1px solid ${T.border}`, background: T.bg2 }}>
            <button onClick={() => setPlanFullscreen(false)} style={{ padding: "8px 14px", background: ACCENT, border: "none", borderRadius: 8, color: "#fff", cursor: "pointer", fontSize: 13, fontWeight: 600, display: "flex", alignItems: "center", gap: 6, boxShadow: "0 2px 8px #38b48b40" }}>
              <span style={{ fontSize: 16 }}>←</span>
              <span>ダッシュボードに戻る</span>
            </button>
            <div style={{ fontSize: 16, fontWeight: 700, color: T.text }}>計画ビュー</div>
            <button onClick={() => setPlanWeekView(!planWeekView)} style={{ padding: "8px 14px", background: planWeekView ? ACCENT_DIM : T.bg3, border: `1px solid ${planWeekView ? ACCENT_MID : T.border}`, borderRadius: 8, color: planWeekView ? ACCENT : T.text2, cursor: "pointer", fontSize: 13, fontWeight: 500 }}>
              {planWeekView ? "📅 週間" : "📆 日別"}
            </button>
          </div>
          <div style={{ flex: 1, overflow: "hidden" }}>
            {planWeekView ? (
              <WeekPlanView tasks={tasks} schedMap={schedMap} domains={domains} T={T} />
            ) : (
              <PlanView tasks={tasks} schedMap={schedMap} planDate={planDate} setPlanDate={setPlanDate} unscheduled={unscheduled} domains={domains} onPlace={placeTask} onRemove={removeFromSched} onUpdate={updateSched} onToggle={toggleDone} onUpdateTask={updateTask} T={T} showToast={showToast} />
            )}
          </div>
        </div>
      )}

      <Header tab={tab} setTab={setTab} theme={theme} setTheme={setTheme} domains={domains} setDomains={setDomains} T={T} showToast={showToast}
        user={user} cloudSyncing={cloudSyncing} gcalSyncing={gcalSyncing} gcalEnabled={gcalEnabled}
        onLogout={logout} onEnableGCal={enableGCal} onDisableGCal={() => setGcalEnabled(false)} onPullGCal={pullFromGCal}
        onExport={exportData} onImport={importData} />

      <div style={{ flex: 1, overflow: "hidden" }}>
        {tab === "dashboard" && <DashboardView tasks={tasks} schedMap={schedMap} planDate={planDate} setPlanDate={setPlanDate} unscheduled={unscheduled} domains={domains} habitDefs={habitDefs} habitLog={habitLog} onToggleHabit={toggleHabit} onToggleTask={toggleDone} onOpenPlan={() => setPlanFullscreen(true)} onPlace={placeTask} onRemove={removeFromSched} onUpdate={updateSched} onUpdateTask={updateTask} T={T} showToast={showToast} />}
        {tab === "tasks" && <TasksView tasks={tasks} schedMap={schedMap} domains={domains} onAdd={addTask} onDelete={deleteTask} onToggle={toggleDone} onUpdate={updateTask} T={T} showToast={showToast} />}
        {tab === "habits" && <HabitsView habitDefs={habitDefs} setHabitDefs={setHabitDefs} habitLog={habitLog} onToggle={toggleHabit} T={T} showToast={showToast} />}
        {tab === "weight" && <WeightView weights={weights} setWeights={setWeights} goalWeight={goalWeight} setGoalWeight={setGoalWeight} T={T} showToast={showToast} />}
      </div>
    </div>
  );
}

// ── Login View ────────────────────────────────────────────
function LoginView({ T, theme, setTheme, css, showToast }) {
  const [loading, setLoading] = useState(false);
  const handleLogin = async () => {
    setLoading(true);
    try {
      await loginWithGoogle();
    } catch (e) {
      console.error(e);
      showToast("ログインに失敗しました", "err");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div style={{ height: "100vh", background: T.bg, color: T.text, fontFamily: "'Noto Sans JP', sans-serif", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", padding: 20 }}>
      <style>{css}</style>
      <div style={{ display: "flex", alignItems: "baseline", gap: 8, marginBottom: 8 }}>
        <span style={{ fontSize: 42, fontWeight: 700, color: T.text, letterSpacing: "-1.5px" }}>Ss</span>
        <span style={{ fontSize: 42, fontWeight: 300, color: ACCENT, letterSpacing: "6px" }}>aim</span>
      </div>
      <div style={{ fontSize: 13, color: T.text3, marginBottom: 40 }}>個人タスク・習慣・体重管理</div>

      <button onClick={handleLogin} disabled={loading}
        style={{ padding: "12px 24px", background: ACCENT, border: "none", borderRadius: 10, color: "#fff", fontSize: 14, fontWeight: 600, cursor: loading ? "wait" : "pointer", display: "flex", alignItems: "center", gap: 10, boxShadow: "0 4px 20px #38b48b40" }}>
        <svg width="18" height="18" viewBox="0 0 18 18">
          <path fill="#fff" d="M17.64 9.2c0-.637-.057-1.251-.164-1.84H9v3.481h4.844a4.14 4.14 0 0 1-1.796 2.716v2.259h2.908c1.702-1.567 2.684-3.875 2.684-6.615z"/>
          <path fill="#fff" opacity=".8" d="M9 18c2.43 0 4.467-.806 5.956-2.184l-2.908-2.259c-.806.54-1.837.86-3.048.86-2.344 0-4.328-1.584-5.036-3.711H.957v2.332A8.997 8.997 0 0 0 9 18z"/>
          <path fill="#fff" opacity=".6" d="M3.964 10.71A5.41 5.41 0 0 1 3.682 9c0-.593.102-1.17.282-1.71V4.958H.957A8.996 8.996 0 0 0 0 9c0 1.452.348 2.827.957 4.042l3.007-2.332z"/>
          <path fill="#fff" opacity=".4" d="M9 3.58c1.321 0 2.508.454 3.44 1.345l2.582-2.58C13.463.891 11.426 0 9 0A8.997 8.997 0 0 0 .957 4.958L3.964 7.29C4.672 5.163 6.656 3.58 9 3.58z"/>
        </svg>
        {loading ? "ログイン中..." : "Googleでログイン"}
      </button>

      <div style={{ marginTop: 24, fontSize: 11, color: T.text3, textAlign: "center", maxWidth: 320, lineHeight: 1.6 }}>
        ログインするとデータがクラウドに自動保存され、複数のデバイスから同じデータにアクセスできます。
        <br />Googleカレンダー連携も後から有効化できます。
      </div>

      <button onClick={() => setTheme(t => t === "dark" ? "light" : "dark")} style={{ position: "fixed", bottom: 20, right: 20, width: 36, height: 36, borderRadius: "50%", background: T.bg3, border: `1px solid ${T.border}`, cursor: "pointer", fontSize: 16 }}>
        {theme === "dark" ? "☀️" : "🌙"}
      </button>
    </div>
  );
}

// ── Header ────────────────────────────────────────────────
function Header({ tab, setTab, theme, setTheme, domains, setDomains, T, showToast, user, cloudSyncing, gcalSyncing, gcalEnabled, onLogout, onEnableGCal, onDisableGCal, onPullGCal, onExport, onImport }) {
  const today = new Date();
  const [showSettings, setShowSettings] = useState(false);
  const tabs = [["dashboard", "ダッシュボード"], ["tasks", "タスク"], ["habits", "習慣"], ["weight", "体重"]];

  return (
    <div style={{ background: T.bg2, borderBottom: `1px solid ${T.border}`, flexShrink: 0, position: "relative" }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "14px 20px 10px" }}>
        <div style={{ display: "flex", alignItems: "baseline", gap: 6 }}>
          <span style={{ fontSize: 22, fontWeight: 700, color: T.text, letterSpacing: "-1.5px" }}>Ss</span>
          <span style={{ fontSize: 22, fontWeight: 300, color: ACCENT, letterSpacing: "4px" }}>aim</span>
          {cloudSyncing && <span style={{ fontSize: 10, color: T.text3, marginLeft: 6 }}>☁️ 同期中...</span>}
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
          <div style={{ textAlign: "right" }}>
            <div style={{ fontSize: 15, fontWeight: 700, color: T.text, letterSpacing: "-0.5px" }}>
              {today.toLocaleDateString("ja-JP", { month: "long", day: "numeric" })}
            </div>
            <div style={{ fontSize: 11, color: T.text3 }}>
              {today.toLocaleDateString("ja-JP", { weekday: "long" })}
            </div>
          </div>
          <button onClick={() => setTheme(t => t === "dark" ? "light" : "dark")} style={{ width: 36, height: 36, borderRadius: "50%", background: T.bg3, border: `1px solid ${T.border}`, cursor: "pointer", fontSize: 16, display: "flex", alignItems: "center", justifyContent: "center" }}>
            {theme === "dark" ? "☀️" : "🌙"}
          </button>
          <button onClick={() => setShowSettings(!showSettings)} style={{ width: 36, height: 36, borderRadius: "50%", background: showSettings ? ACCENT_DIM : T.bg3, border: `1px solid ${showSettings ? ACCENT_MID : T.border}`, cursor: "pointer", fontSize: 16, display: "flex", alignItems: "center", justifyContent: "center" }}>
            ⚙️
          </button>
        </div>
      </div>
      {showSettings && <SettingsDropdown domains={domains} setDomains={setDomains} T={T} onClose={() => setShowSettings(false)} showToast={showToast}
        user={user} gcalEnabled={gcalEnabled} gcalSyncing={gcalSyncing}
        onLogout={onLogout} onEnableGCal={onEnableGCal} onDisableGCal={onDisableGCal} onPullGCal={onPullGCal}
        onExport={onExport} onImport={onImport} />}
      <div style={{ display: "flex", padding: "0 20px" }}>
        {tabs.map(([id, label]) => (
          <button key={id} onClick={() => setTab(id)} style={{ padding: "8px 14px", background: "none", border: "none", borderBottom: tab === id ? `2px solid ${ACCENT}` : "2px solid transparent", color: tab === id ? ACCENT : T.text3, cursor: "pointer", fontSize: 13, fontWeight: tab === id ? 600 : 400, transition: "all 0.15s", whiteSpace: "nowrap" }}>{label}</button>
        ))}
      </div>
    </div>
  );
}

function SettingsDropdown({ domains, setDomains, T, onClose, showToast, user, gcalEnabled, gcalSyncing, onLogout, onEnableGCal, onDisableGCal, onPullGCal, onExport, onImport }) {
  const [activePanel, setActivePanel] = useState("menu");
  const [newD, setNewD] = useState({ label: "", color: ACCENT });
  const [draggingIdx, setDraggingIdx] = useState(null);
  const fileInputRef = useRef();

  const addDomain = () => {
    if (!newD.label.trim()) return;
    setDomains(p => [...p, { id: uid(), label: newD.label.trim(), color: newD.color }]);
    setNewD({ label: "", color: ACCENT });
    showToast("領域を追加しました ✓");
  };

  const updateDomain = (id, patch) => setDomains(p => p.map(d => d.id === id ? { ...d, ...patch } : d));
  const deleteDomain = id => {
    if (domains.length <= 1) { showToast("最低1つの領域が必要です", "err"); return; }
    setDomains(p => p.filter(d => d.id !== id));
    showToast("領域を削除しました ✓");
  };

  const handleDragStart = (e, idx) => { e.dataTransfer.effectAllowed = "move"; setDraggingIdx(idx); };
  const handleDragOver = (e, idx) => {
    e.preventDefault();
    if (draggingIdx === null || draggingIdx === idx) return;
    const arr = [...domains];
    const item = arr[draggingIdx];
    arr.splice(draggingIdx, 1);
    arr.splice(idx, 0, item);
    setDomains(arr);
    setDraggingIdx(idx);
  };
  const handleDragEnd = () => setDraggingIdx(null);

  const handleFileSelect = (e) => {
    const file = e.target.files[0];
    if (file) onImport(file);
    e.target.value = "";
  };

  const handleLogout = async () => {
    if (!confirm("ログアウトしますか？(ローカルデータは残ります)")) return;
    await onLogout();
    onClose();
  };

  return (
    <div onClick={onClose}
      style={{ position: "fixed", inset: 0, background: "#0008", zIndex: 200, display: "flex", alignItems: "flex-start", justifyContent: "flex-end", paddingTop: 70, paddingRight: 20 }}>
      <div onClick={e => e.stopPropagation()}
        style={{ background: T.bg2, border: `1px solid ${T.border}`, borderRadius: 12, padding: 16, width: activePanel === "domains" ? 380 : 300, maxHeight: "80vh", overflowY: "auto", boxShadow: "0 12px 32px #0006", animation: "slideIn 0.15s ease" }}>
        {activePanel === "menu" ? (
          <>
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 12 }}>
              <span style={{ fontSize: 11, color: T.text3, letterSpacing: "0.1em", fontWeight: 600 }}>設定</span>
              <button onClick={onClose} style={{ background: "none", border: "none", color: T.text3, cursor: "pointer", fontSize: 16, padding: 0, width: 24, height: 24 }}>✕</button>
            </div>

            {/* アカウント情報 */}
            {user && (
              <div style={{ padding: "10px 12px", background: T.bg3, border: `1px solid ${T.border}`, borderRadius: 8, marginBottom: 12, fontSize: 12 }}>
                <div style={{ fontSize: 10, color: T.text3, marginBottom: 2 }}>ログイン中</div>
                <div style={{ color: T.text, fontWeight: 500, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{user.email}</div>
              </div>
            )}

            <button onClick={() => setActivePanel("domains")} style={{ width: "100%", padding: "10px 12px", background: T.bg3, border: `1px solid ${T.border}`, borderRadius: 8, color: T.text2, cursor: "pointer", fontSize: 13, textAlign: "left", marginBottom: 8, display: "flex", alignItems: "center", justifyContent: "space-between" }}>
              <span>🎯 領域(ドメイン)管理</span>
              <span style={{ color: T.text3 }}>›</span>
            </button>

            {/* GCal連携 */}
            <div style={{ padding: "10px 12px", background: gcalEnabled ? ACCENT_DIM : T.bg3, border: `1px solid ${gcalEnabled ? ACCENT_MID : T.border}`, borderRadius: 8, marginBottom: 8 }}>
              <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: gcalEnabled ? 8 : 0 }}>
                <span style={{ fontSize: 13, color: gcalEnabled ? ACCENT : T.text2 }}>🗓️ Googleカレンダー</span>
                {gcalEnabled ? (
                  <button onClick={onDisableGCal} style={{ padding: "3px 8px", background: T.bg2, border: `1px solid ${T.border}`, borderRadius: 5, color: T.text2, fontSize: 10, cursor: "pointer" }}>OFF</button>
                ) : (
                  <button onClick={onEnableGCal} style={{ padding: "3px 10px", background: ACCENT, border: "none", borderRadius: 5, color: "#fff", fontSize: 10, cursor: "pointer", fontWeight: 600 }}>ON</button>
                )}
              </div>
              {gcalEnabled && (
                <button onClick={onPullGCal} disabled={gcalSyncing} style={{ width: "100%", padding: "5px 10px", background: T.bg2, border: `1px solid ${ACCENT_MID}`, borderRadius: 5, color: ACCENT, fontSize: 11, cursor: gcalSyncing ? "wait" : "pointer", fontWeight: 500 }}>
                  {gcalSyncing ? "取得中..." : "↓ GCalから取り込み"}
                </button>
              )}
            </div>

            <button onClick={onExport} style={{ width: "100%", padding: "10px 12px", background: T.bg3, border: `1px solid ${T.border}`, borderRadius: 8, color: T.text2, cursor: "pointer", fontSize: 13, textAlign: "left", marginBottom: 8 }}>
              📤 データエクスポート(JSON)
            </button>
            <button onClick={() => fileInputRef.current?.click()} style={{ width: "100%", padding: "10px 12px", background: T.bg3, border: `1px solid ${T.border}`, borderRadius: 8, color: T.text2, cursor: "pointer", fontSize: 13, textAlign: "left", marginBottom: 12 }}>
              📥 データインポート(JSON)
            </button>
            <input type="file" accept=".json" ref={fileInputRef} onChange={handleFileSelect} style={{ display: "none" }} />

            {user && (
              <button onClick={handleLogout} style={{ width: "100%", padding: "9px 12px", background: "#e0555518", border: "1px solid #e0555540", borderRadius: 8, color: "#e05555", cursor: "pointer", fontSize: 12, textAlign: "center", fontWeight: 500 }}>
                ログアウト
              </button>
            )}
          </>
        ) : (
          <>
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 12 }}>
              <button onClick={() => setActivePanel("menu")} style={{ background: "none", border: "none", color: T.text2, cursor: "pointer", fontSize: 13, padding: 0 }}>‹ 戻る</button>
              <span style={{ fontSize: 11, color: T.text3, letterSpacing: "0.1em", fontWeight: 600 }}>領域(ドメイン)管理</span>
              <button onClick={onClose} style={{ background: "none", border: "none", color: T.text3, cursor: "pointer", fontSize: 14, padding: 0 }}>✕</button>
            </div>

            <div style={{ fontSize: 10, color: T.text3, marginBottom: 8, lineHeight: 1.5 }}>
              ⋮⋮をドラッグして並べ替え。ラベルと色を編集できます。
            </div>

            {domains.map((d, idx) => (
              <div key={d.id}
                onDragOver={e => handleDragOver(e, idx)}
                style={{ display: "flex", alignItems: "center", gap: 8, padding: "8px 10px", marginBottom: 6, background: T.bg3, border: `1px solid ${T.border}`, borderRadius: 8, opacity: draggingIdx === idx ? 0.5 : 1, transition: "opacity 0.15s" }}>
                <span draggable
                  onDragStart={e => handleDragStart(e, idx)}
                  onDragEnd={handleDragEnd}
                  style={{ fontSize: 14, color: T.text3, cursor: "grab", padding: "0 4px", userSelect: "none" }}>⋮⋮</span>
                <input type="color" value={d.color}
                  onChange={e => updateDomain(d.id, { color: e.target.value })}
                  style={{ width: 28, height: 28, minWidth: 28, borderRadius: "50%", cursor: "pointer", border: "none", padding: 0, background: "none", flexShrink: 0 }} />
                <input
                  value={d.label}
                  onChange={e => updateDomain(d.id, { label: e.target.value })}
                  style={{ flex: 1, minWidth: 0, background: T.bg2, border: `1px solid ${T.border}`, borderRadius: 6, color: T.text, padding: "6px 9px", fontSize: 12, outline: "none", fontFamily: "inherit" }} />
                <button onClick={() => deleteDomain(d.id)} disabled={domains.length <= 1}
                  style={{ padding: "5px 9px", background: "#e0555518", border: "1px solid #e0555540", borderRadius: 5, color: "#e05555", fontSize: 10, cursor: domains.length <= 1 ? "not-allowed" : "pointer", opacity: domains.length <= 1 ? 0.3 : 1, flexShrink: 0 }}>削除</button>
              </div>
            ))}

            <div style={{ display: "flex", alignItems: "center", gap: 6, marginTop: 12, padding: "8px 10px", background: T.bg3, border: `1px dashed ${T.border2}`, borderRadius: 8 }}>
              <input type="color" value={newD.color} onChange={e => setNewD(p => ({ ...p, color: e.target.value }))}
                style={{ width: 28, height: 28, minWidth: 28, borderRadius: "50%", cursor: "pointer", border: "none", padding: 0, background: "none", flexShrink: 0 }} />
              <input placeholder="新しい領域名" value={newD.label} onChange={e => setNewD(p => ({ ...p, label: e.target.value }))}
                onKeyDown={e => e.key === "Enter" && addDomain()}
                style={{ flex: 1, minWidth: 0, background: T.bg2, border: `1px solid ${T.border}`, borderRadius: 6, color: T.text, padding: "6px 9px", fontSize: 12, outline: "none", fontFamily: "inherit" }} />
              <button onClick={addDomain} style={{ padding: "6px 14px", background: ACCENT, border: "none", borderRadius: 6, color: "#fff", fontWeight: 700, fontSize: 13, cursor: "pointer", flexShrink: 0 }}>+ 追加</button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}

// ── Dashboard View ────────────────────────────────────────
function DashboardView({ tasks, schedMap, planDate, setPlanDate, unscheduled, domains, habitDefs, habitLog, onToggleHabit, onToggleTask, onOpenPlan, onPlace, onRemove, onUpdate, onUpdateTask, T, showToast }) {
  const today = todayKey();
  const todayHabits = habitLog[today] || {};
  const validHabitIds = new Set(habitDefs.map(h => h.id));
  const completedHabits = Object.keys(todayHabits).filter(hid => todayHabits[hid] && validHabitIds.has(hid)).length;
  const completedTasksToday = tasks.filter(t => t.done && t.doneDate === today).length;
  const scheduledToday = (schedMap[today] || []).length;

  return (
    <div style={{ height: "100%", overflowY: "auto", padding: "16px 18px 32px" }}>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))", gap: 12, marginBottom: 20 }}>
        <ProgressCard icon="✓" label="完了タスク" value={completedTasksToday} color={ACCENT} T={T} />
        <ProgressCard icon="📅" label="今日の予定" value={scheduledToday} color="#5a9bd4" T={T} />
        <ProgressCard icon="🔥" label="習慣達成" value={`${completedHabits}/${habitDefs.length}`} color="#f0a030" T={T} />
      </div>

      <div style={{ background: T.bg2, border: `1px solid ${T.border}`, borderRadius: 12, padding: 16, marginBottom: 16 }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 12 }}>
          <span style={{ fontSize: 11, color: T.text3, letterSpacing: "0.1em", fontWeight: 600 }}>今日の計画</span>
          <button onClick={onOpenPlan} style={{ padding: "6px 14px", background: ACCENT, border: "none", borderRadius: 7, color: "#fff", fontSize: 12, cursor: "pointer", fontWeight: 600 }}>
            計画を詳しく見る →
          </button>
        </div>
        <MiniPlanView tasks={tasks} schedMap={schedMap} planDate={planDate} setPlanDate={setPlanDate} unscheduled={unscheduled} domains={domains} onPlace={onPlace} onRemove={onRemove} onUpdate={onUpdate} onToggle={onToggleTask} onUpdateTask={onUpdateTask} T={T} showToast={showToast} />
      </div>

      <div style={{ background: T.bg2, border: `1px solid ${T.border}`, borderRadius: 12, padding: 16 }}>
        <div style={{ fontSize: 11, color: T.text3, letterSpacing: "0.1em", fontWeight: 600, marginBottom: 12 }}>今日の習慣</div>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(140px, 1fr))", gap: 8 }}>
          {habitDefs.map(h => {
            const done = !!todayHabits[h.id];
            return (
              <div key={h.id} onClick={() => onToggleHabit(h.id)} style={{ padding: "10px 12px", background: done ? ACCENT_DIM : T.bg3, border: `1px solid ${done ? ACCENT_MID : T.border}`, borderRadius: 10, cursor: "pointer", display: "flex", alignItems: "center", gap: 8, transition: "all 0.15s" }}>
                <span style={{ fontSize: 20 }}>{h.icon}</span>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontSize: 12, color: done ? ACCENT : T.text, fontWeight: done ? 600 : 400, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{h.label}</div>
                </div>
                <div style={{ width: 18, height: 18, borderRadius: "50%", border: `2px solid ${done ? ACCENT : T.border2}`, background: done ? ACCENT : "transparent", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 11, color: "#fff" }}>{done ? "✓" : ""}</div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

function ProgressCard({ icon, label, value, color, T }) {
  return (
    <div style={{ background: T.bg2, border: `1px solid ${T.border}`, borderRadius: 12, padding: 16, display: "flex", alignItems: "center", gap: 12 }}>
      <div style={{ fontSize: 28, width: 48, height: 48, borderRadius: 12, background: color + "18", display: "flex", alignItems: "center", justifyContent: "center" }}>{icon}</div>
      <div>
        <div style={{ fontSize: 11, color: T.text3, marginBottom: 2 }}>{label}</div>
        <div style={{ fontSize: 20, fontWeight: 700, color }}>{value}</div>
      </div>
    </div>
  );
}

// ── Mini Plan View ────────────────────────────────────────
function MiniPlanView({ tasks, schedMap, planDate, setPlanDate, unscheduled, domains, onPlace, onRemove, onUpdate, onToggle, onUpdateTask, T, showToast }) {
  const tlRef = useRef();
  const [dragging, setDragging] = useState(null);
  const [ghostMin, setGhostMin] = useState(null);
  const isToday = planDate === todayKey();
  const scheduled = schedMap[planDate] || [];
  const MINI_HOUR_H = 40;

  const getMin = cy => {
    const rect = tlRef.current?.getBoundingClientRect();
    if (!rect) return DAY_START * 60;
    const rel = cy - rect.top + tlRef.current.scrollTop;
    const raw = DAY_START * 60 + (rel / (TOTAL_H * MINI_HOUR_H)) * (TOTAL_H * 60);
    return Math.round(Math.max(DAY_START * 60, Math.min(DAY_END * 60 - 15, raw)) / 15) * 15;
  };

  const onDragOver = e => { e.preventDefault(); if (dragging) setGhostMin(getMin(e.clientY)); };
  const onDrop = e => {
    e.preventDefault();
    if (!dragging) return;
    const m = getMin(e.clientY);
    onPlace(dragging.id, m, dragging.estMin || 60);
    setDragging(null); setGhostMin(null);
    showToast("配置しました ✓");
  };

  const blocks = scheduled.map(s => {
    const task = tasks.find(t => t.id === s.taskId);
    if (!task) return null;
    const domain = domains.find(d => d.id === task.domain);
    return { ...s, task, domain, top: ((s.startMin - DAY_START * 60) / 60) * MINI_HOUR_H, height: Math.max(18, (s.durMin / 60) * MINI_HOUR_H) };
  }).filter(Boolean);

  const dateLabel = dt => {
    const d = new Date(dt + "T00:00:00");
    const today = new Date(); today.setHours(0, 0, 0, 0);
    const diff = Math.round((d - today) / 86400000);
    if (diff === 0) return "今日";
    if (diff === -1) return "昨日";
    if (diff === 1) return "明日";
    return d.toLocaleDateString("ja-JP", { month: "short", day: "numeric", weekday: "short" });
  };

  const prevDay = () => { const d = new Date(planDate + "T00:00:00"); d.setDate(d.getDate() - 1); setPlanDate(dateKey(d)); };
  const nextDay = () => { const d = new Date(planDate + "T00:00:00"); d.setDate(d.getDate() + 1); setPlanDate(dateKey(d)); };

  const now = nowMin();
  const hours = Array.from({ length: TOTAL_H + 1 }, (_, i) => DAY_START + i);

  return (
    <div>
      <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 10 }}>
        <button onClick={prevDay} style={{ width: 26, height: 26, borderRadius: 6, background: T.bg3, border: `1px solid ${T.border}`, color: T.text2, cursor: "pointer", fontSize: 13 }}>‹</button>
        <div style={{ fontSize: 13, fontWeight: 700, color: isToday ? ACCENT : T.text, minWidth: 60, textAlign: "center" }}>{dateLabel(planDate)}</div>
        <button onClick={nextDay} style={{ width: 26, height: 26, borderRadius: 6, background: T.bg3, border: `1px solid ${T.border}`, color: T.text2, cursor: "pointer", fontSize: 13 }}>›</button>
        {!isToday && <button onClick={() => setPlanDate(todayKey())} style={{ padding: "3px 8px", background: ACCENT_DIM, border: `1px solid ${ACCENT_MID}`, borderRadius: 6, color: ACCENT, fontSize: 10, cursor: "pointer" }}>今日</button>}
        <div style={{ flex: 1 }} />
        <span style={{ fontSize: 11, color: T.text3 }}>{unscheduled.length}件未配置</span>
      </div>

      <div style={{ display: "flex", gap: 10, height: 360 }}>
        <div ref={tlRef} style={{ flex: 1, overflowY: "auto", position: "relative", background: T.bg3, borderRadius: 8, border: `1px solid ${T.border}` }}
          onDragOver={onDragOver} onDrop={onDrop} onDragLeave={() => setGhostMin(null)}>
          <div style={{ position: "relative", height: TOTAL_H * MINI_HOUR_H + 20 }}>
            {hours.map(h => (
              <div key={h} style={{ position: "absolute", top: (h - DAY_START) * MINI_HOUR_H, left: 0, right: 0, height: 0, display: "flex", alignItems: "center", pointerEvents: "none" }}>
                <span style={{ fontSize: 9, color: T.text3, width: 32, flexShrink: 0, textAlign: "right", paddingRight: 6, fontVariantNumeric: "tabular-nums" }}>
                  {String(h >= 24 ? h - 24 : h).padStart(2, "0")}
                </span>
                <div style={{ flex: 1, height: 1, background: T.border }} />
              </div>
            ))}

            {isToday && now >= DAY_START * 60 && now < DAY_END * 60 && (
              <div style={{ position: "absolute", top: ((now - DAY_START * 60) / 60) * MINI_HOUR_H, left: 32, right: 0, height: 2, background: ACCENT, zIndex: 10, pointerEvents: "none" }}>
                <div style={{ position: "absolute", left: -3, top: -3, width: 8, height: 8, borderRadius: "50%", background: ACCENT }} />
              </div>
            )}

            {ghostMin !== null && dragging && (
              <div style={{ position: "absolute", top: ((ghostMin - DAY_START * 60) / 60) * MINI_HOUR_H, left: 36, right: 4, height: ((dragging.estMin || 60) / 60) * MINI_HOUR_H, background: ACCENT_DIM, border: `1.5px dashed ${ACCENT_MID}`, borderRadius: 6, pointerEvents: "none", zIndex: 4, display: "flex", alignItems: "center", justifyContent: "center" }}>
                <span style={{ fontSize: 10, color: ACCENT }}>{m2t(ghostMin)}</span>
              </div>
            )}

            {blocks.map(b => (
              <div key={b.taskId}
                draggable
                onDragStart={() => setDragging({ id: b.taskId, estMin: b.durMin })}
                onDragEnd={() => { setDragging(null); setGhostMin(null); }}
                style={{ position: "absolute", top: b.top, left: 36, right: 4, height: b.height - 2, background: b.task.done ? T.bg3 : (b.domain?.color || ACCENT) + "22", border: `1.5px solid ${b.task.done ? T.border : (b.domain?.color || ACCENT)}60`, borderRadius: 6, cursor: "grab", zIndex: 5, overflow: "hidden", opacity: b.task.done ? 0.4 : 1 }}>
                <button onClick={e => { e.stopPropagation(); onToggle(b.taskId); }} title="完了"
                  style={{ position: "absolute", left: 4, top: "50%", transform: "translateY(-50%)", width: 18, height: 18, borderRadius: "50%", border: `1.5px solid ${b.task.done ? ACCENT : T.border2}`, background: b.task.done ? ACCENT : T.bg2, cursor: "pointer", fontSize: 9, color: "#fff", display: "flex", alignItems: "center", justifyContent: "center", zIndex: 2 }}>
                  {b.task.done ? "✓" : ""}
                </button>

                <button onClick={e => { e.stopPropagation(); onRemove(b.taskId); showToast("Backlogに戻しました ✓"); }} title="Backlogに戻す"
                  style={{ position: "absolute", right: 4, top: "50%", transform: "translateY(-50%)", width: 18, height: 18, borderRadius: 5, border: `1px solid ${T.border2}`, background: T.bg2, cursor: "pointer", fontSize: 10, color: T.text2, display: "flex", alignItems: "center", justifyContent: "center", zIndex: 2 }}>
                  ↩
                </button>

                <div style={{ position: "absolute", left: 26, right: 26, top: 0, bottom: 0, padding: "3px 2px", display: "flex", flexDirection: "column", justifyContent: "center", overflow: "hidden" }}>
                  <div style={{ fontSize: 9, color: b.domain?.color || ACCENT, fontWeight: 500 }}>{m2t(b.startMin)}</div>
                  <div style={{ fontSize: 11, color: b.task.done ? T.text3 : T.text, textDecoration: b.task.done ? "line-through" : "none", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{b.task.text}</div>
                </div>
              </div>
            ))}
          </div>
        </div>

        <div style={{ width: 140, background: T.bg3, borderRadius: 8, border: `1px solid ${T.border}`, display: "flex", flexDirection: "column", overflow: "hidden" }}>
          <div style={{ padding: "8px 10px 6px", borderBottom: `1px solid ${T.border}`, flexShrink: 0 }}>
            <div style={{ fontSize: 9, color: T.text3, letterSpacing: "0.12em" }}>BACKLOG</div>
          </div>
          <div style={{ flex: 1, overflowY: "auto", padding: 6 }}>
            {unscheduled.length === 0 && <div style={{ fontSize: 11, color: T.text3, padding: "12px 4px", textAlign: "center" }}>全て配置済 🎉</div>}
            {unscheduled.map(t => {
              const domain = domains.find(d => d.id === t.domain);
              return (
                <div key={t.id} draggable
                  onDragStart={() => setDragging({ id: t.id, estMin: t.estMin || 60 })}
                  onDragEnd={() => { setDragging(null); setGhostMin(null); }}
                  style={{ padding: "6px 7px", marginBottom: 4, background: T.card, border: `1px solid ${T.border}`, borderRadius: 6, cursor: "grab", borderLeft: `3px solid ${domain?.color || ACCENT}` }}>
                  <div style={{ fontSize: 9, color: domain?.color || ACCENT, fontWeight: 500, marginBottom: 2 }}>{domain?.label}</div>
                  <div style={{ fontSize: 11, color: T.text, lineHeight: 1.3, marginBottom: 3 }}>{t.text}</div>
                  <div style={{ fontSize: 9, color: T.text3 }}>{t.estMin || 60}分</div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}

// ── Week Plan View ────────────────────────────────────────
function WeekPlanView({ tasks, schedMap, domains, T }) {
  const [weekStart, setWeekStart] = useState(() => {
    const d = new Date();
    const day = d.getDay();
    const offset = day === 0 ? -6 : 1 - day;
    d.setDate(d.getDate() + offset);
    return dateKey(d);
  });

  const weekDays = Array.from({ length: 7 }, (_, i) => {
    const d = new Date(weekStart + "T00:00:00");
    d.setDate(d.getDate() + i);
    return { key: dateKey(d), label: d.toLocaleDateString("ja-JP", { weekday: "short", month: "numeric", day: "numeric" }) };
  });

  const prevWeek = () => { const d = new Date(weekStart + "T00:00:00"); d.setDate(d.getDate() - 7); setWeekStart(dateKey(d)); };
  const nextWeek = () => { const d = new Date(weekStart + "T00:00:00"); d.setDate(d.getDate() + 7); setWeekStart(dateKey(d)); };

  return (
    <div style={{ height: "100%", display: "flex", flexDirection: "column" }}>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: 10, padding: "10px 16px", borderBottom: `1px solid ${T.border}`, background: T.bg2 }}>
        <button onClick={prevWeek} style={{ padding: "6px 12px", background: T.bg3, border: `1px solid ${T.border}`, borderRadius: 7, color: T.text2, cursor: "pointer", fontSize: 12 }}>← 前週</button>
        <span style={{ fontSize: 14, fontWeight: 600, color: T.text }}>{weekDays[0].label} 〜 {weekDays[6].label}</span>
        <button onClick={nextWeek} style={{ padding: "6px 12px", background: T.bg3, border: `1px solid ${T.border}`, borderRadius: 7, color: T.text2, cursor: "pointer", fontSize: 12 }}>次週 →</button>
      </div>
      <div style={{ flex: 1, overflowY: "auto", display: "grid", gridTemplateColumns: "repeat(7, 1fr)", gap: 1, background: T.border }}>
        {weekDays.map(day => {
          const dayTasks = (schedMap[day.key] || []).map(s => {
            const task = tasks.find(t => t.id === s.taskId);
            if (!task) return null;
            const domain = domains.find(d => d.id === task.domain);
            return { ...s, task, domain };
          }).filter(Boolean).sort((a, b) => a.startMin - b.startMin);

          return (
            <div key={day.key} style={{ background: T.bg, padding: 8, minHeight: "100%" }}>
              <div style={{ fontSize: 11, fontWeight: 600, color: day.key === todayKey() ? ACCENT : T.text, marginBottom: 8, textAlign: "center" }}>{day.label}</div>
              {dayTasks.map(b => (
                <div key={b.taskId} style={{ padding: "6px 8px", marginBottom: 6, background: b.task.done ? T.bg3 : (b.domain?.color || ACCENT) + "18", border: `1px solid ${b.task.done ? T.border : (b.domain?.color || ACCENT) + "60"}`, borderRadius: 6, opacity: b.task.done ? 0.5 : 1 }}>
                  <div style={{ fontSize: 9, color: b.domain?.color || ACCENT, marginBottom: 2 }}>{m2t(b.startMin)}</div>
                  <div style={{ fontSize: 11, color: b.task.done ? T.text3 : T.text, textDecoration: b.task.done ? "line-through" : "none", marginBottom: 2 }}>{b.task.text}</div>
                  <div style={{ fontSize: 9, color: T.text3 }}>{b.durMin}分</div>
                </div>
              ))}
              {dayTasks.length === 0 && <div style={{ fontSize: 11, color: T.text3, textAlign: "center", padding: "20px 0" }}>予定なし</div>}
            </div>
          );
        })}
      </div>
    </div>
  );
}

// ── Plan View (Full) ──────────────────────────────────────
function PlanView({ tasks, schedMap, planDate, setPlanDate, unscheduled, domains, onPlace, onRemove, onUpdate, onToggle, onUpdateTask, T, showToast }) {
  const tlRef = useRef();
  const [dragging, setDragging] = useState(null);
  const [ghostMin, setGhostMin] = useState(null);
  const [editingBlock, setEditingBlock] = useState(null);
  const now = nowMin();
  const isToday = planDate === todayKey();
  const scheduled = schedMap[planDate] || [];

  const getMin = cy => {
    const rect = tlRef.current?.getBoundingClientRect();
    if (!rect) return DAY_START * 60;
    const rel = cy - rect.top + tlRef.current.scrollTop;
    const raw = DAY_START * 60 + (rel / (TOTAL_H * HOUR_H)) * (TOTAL_H * 60);
    return Math.round(Math.max(DAY_START * 60, Math.min(DAY_END * 60 - 15, raw)) / 15) * 15;
  };

  const onDragOver = e => { e.preventDefault(); if (dragging) setGhostMin(getMin(e.clientY)); };
  const onDrop = e => {
    e.preventDefault();
    if (!dragging) return;
    const m = getMin(e.clientY);
    onPlace(dragging.id, m, dragging.estMin || 60);
    setDragging(null); setGhostMin(null);
    showToast("配置しました ✓");
  };

  const startResize = (e, taskId, curDur, startMin) => {
    e.stopPropagation(); e.preventDefault();
    const startY = e.clientY;
    const move = ev => { const dy = ev.clientY - startY; const add = Math.round(dy / HOUR_H * 60 / 15) * 15; onUpdate(taskId, startMin, Math.max(15, curDur + add)); };
    const up = () => { window.removeEventListener("mousemove", move); window.removeEventListener("mouseup", up); };
    window.addEventListener("mousemove", move); window.addEventListener("mouseup", up);
  };

  const hours = Array.from({ length: TOTAL_H + 1 }, (_, i) => DAY_START + i);
  const blocks = scheduled.map(s => {
    const task = tasks.find(t => t.id === s.taskId);
    if (!task) return null;
    const domain = domains.find(d => d.id === task.domain);
    return { ...s, task, domain, top: ((s.startMin - DAY_START * 60) / 60) * HOUR_H, height: Math.max(20, (s.durMin / 60) * HOUR_H) };
  }).filter(Boolean);

  const dateLabel = dt => {
    const d = new Date(dt + "T00:00:00");
    const today = new Date(); today.setHours(0, 0, 0, 0);
    const diff = Math.round((d - today) / 86400000);
    if (diff === 0) return "今日";
    if (diff === -1) return "昨日";
    if (diff === 1) return "明日";
    return d.toLocaleDateString("ja-JP", { month: "short", day: "numeric", weekday: "short" });
  };

  const prevDay = () => { const d = new Date(planDate + "T00:00:00"); d.setDate(d.getDate() - 1); setPlanDate(dateKey(d)); };
  const nextDay = () => { const d = new Date(planDate + "T00:00:00"); d.setDate(d.getDate() + 1); setPlanDate(dateKey(d)); };

  return (
    <div style={{ display: "flex", height: "100%", overflow: "hidden" }}>
      <div style={{ flex: 1, display: "flex", flexDirection: "column", overflow: "hidden" }}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "10px 14px 8px", borderBottom: `1px solid ${T.border}`, flexShrink: 0, background: T.bg2 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <button onClick={prevDay} style={{ width: 28, height: 28, borderRadius: 6, background: T.bg3, border: `1px solid ${T.border}`, color: T.text2, cursor: "pointer", fontSize: 14 }}>‹</button>
            <div style={{ textAlign: "center" }}>
              <div style={{ fontSize: 14, fontWeight: 700, color: isToday ? ACCENT : T.text }}>{dateLabel(planDate)}</div>
              <input type="date" value={planDate} onChange={e => setPlanDate(e.target.value)} style={{ fontSize: 10, color: T.text3, background: "none", border: "none", outline: "none", cursor: "pointer", textAlign: "center" }} />
            </div>
            <button onClick={nextDay} style={{ width: 28, height: 28, borderRadius: 6, background: T.bg3, border: `1px solid ${T.border}`, color: T.text2, cursor: "pointer", fontSize: 14 }}>›</button>
            {!isToday && <button onClick={() => setPlanDate(todayKey())} style={{ padding: "4px 10px", background: ACCENT_DIM, border: `1px solid ${ACCENT_MID}`, borderRadius: 6, color: ACCENT, fontSize: 11, cursor: "pointer" }}>今日</button>}
          </div>
        </div>

        <div ref={tlRef} style={{ flex: 1, overflowY: "auto", position: "relative", background: T.bg }}
          onDragOver={onDragOver} onDrop={onDrop} onDragLeave={() => setGhostMin(null)}>
          <div style={{ position: "relative", height: TOTAL_H * HOUR_H + 40, paddingBottom: 40 }}>
            {hours.map(h => (
              <div key={h} style={{ position: "absolute", top: (h - DAY_START) * HOUR_H, left: 0, right: 0, height: 0, display: "flex", alignItems: "center", pointerEvents: "none" }}>
                <span style={{ fontSize: 10, color: T.text3, width: 38, flexShrink: 0, textAlign: "right", paddingRight: 8, fontVariantNumeric: "tabular-nums" }}>
                  {String(h >= 24 ? h - 24 : h).padStart(2, "0")}:00
                </span>
                <div style={{ flex: 1, height: 1, background: T.border }} />
              </div>
            ))}
            {Array.from({ length: TOTAL_H }, (_, i) => i).map(i => (
              <div key={`h${i}`} style={{ position: "absolute", top: (i + 0.5) * HOUR_H, left: 38, right: 0, height: 1, background: T.bg3, pointerEvents: "none" }} />
            ))}

            {isToday && now >= DAY_START * 60 && now < DAY_END * 60 && (
              <div style={{ position: "absolute", top: ((now - DAY_START * 60) / 60) * HOUR_H, left: 38, right: 0, height: 2, background: ACCENT, zIndex: 10, pointerEvents: "none" }}>
                <div style={{ position: "absolute", left: -4, top: -4, width: 10, height: 10, borderRadius: "50%", background: ACCENT }} />
                <div style={{ position: "absolute", right: 8, top: -9, fontSize: 10, color: ACCENT, fontWeight: 700 }}>{m2t(now)}</div>
              </div>
            )}

            {ghostMin !== null && dragging && (
              <div style={{ position: "absolute", top: ((ghostMin - DAY_START * 60) / 60) * HOUR_H, left: 44, right: 4, height: ((dragging.estMin || 60) / 60) * HOUR_H, background: ACCENT_DIM, border: `1.5px dashed ${ACCENT_MID}`, borderRadius: 8, pointerEvents: "none", zIndex: 4, display: "flex", alignItems: "center", justifyContent: "center" }}>
                <span style={{ fontSize: 11, color: ACCENT }}>{m2t(ghostMin)}</span>
              </div>
            )}

            {blocks.map(b => {
              const isEditing = editingBlock === b.taskId;
              return (
                <div key={b.taskId}
                  draggable={!isEditing}
                  onDragStart={() => !isEditing && setDragging({ id: b.taskId, estMin: b.durMin })}
                  onDragEnd={() => { setDragging(null); setGhostMin(null); }}
                  style={{ position: "absolute", top: b.top, left: 44, right: 4, height: b.height - 2, background: b.task.done ? T.bg3 : (b.domain?.color || ACCENT) + "22", border: `1.5px solid ${b.task.done ? T.border : (b.domain?.color || ACCENT)}60`, borderRadius: 8, padding: isEditing ? "5px 8px" : 0, cursor: isEditing ? "default" : "grab", zIndex: 5, boxSizing: "border-box", overflow: "hidden", opacity: b.task.done ? 0.4 : 1, transition: "opacity 0.2s" }}>
                  {isEditing ? (
                    <div onClick={e => e.stopPropagation()}>
                      <input defaultValue={b.task.text} onBlur={e => { onUpdateTask(b.taskId, { text: e.target.value }); setEditingBlock(null); }}
                        autoFocus style={{ width: "100%", background: "transparent", border: "none", outline: "none", fontSize: 12, color: T.text, fontFamily: "inherit" }} />
                      <div style={{ display: "flex", gap: 6, marginTop: 4 }}>
                        <input type="number" defaultValue={b.durMin} style={{ width: 50, background: T.bg3, border: `1px solid ${T.border}`, borderRadius: 4, color: T.text2, fontSize: 10, padding: "2px 4px" }}
                          onChange={e => onUpdate(b.taskId, b.startMin, parseInt(e.target.value) || 30)} />
                        <span style={{ fontSize: 10, color: T.text3, alignSelf: "center" }}>分</span>
                        <button onClick={() => setEditingBlock(null)} style={{ marginLeft: "auto", fontSize: 10, background: ACCENT, border: "none", borderRadius: 4, color: "#fff", padding: "2px 8px", cursor: "pointer" }}>完了</button>
                      </div>
                    </div>
                  ) : (
                    <>
                      <button onClick={e => { e.stopPropagation(); onToggle(b.taskId); }} title="完了"
                        style={{ position: "absolute", left: 6, top: "50%", transform: "translateY(-50%)", width: 26, height: 26, borderRadius: "50%", border: `2px solid ${b.task.done ? ACCENT : T.border2}`, background: b.task.done ? ACCENT : T.bg2, cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 13, color: b.task.done ? "#fff" : T.text3, transition: "all 0.15s", zIndex: 2 }}>
                        {b.task.done ? "✓" : ""}
                      </button>

                      <button onClick={e => { e.stopPropagation(); onRemove(b.taskId); showToast("Backlogに戻しました ✓"); }} title="Backlogに戻す"
                        style={{ position: "absolute", right: 6, top: "50%", transform: "translateY(-50%)", width: 26, height: 26, borderRadius: 7, border: `1px solid ${T.border2}`, background: T.bg2, cursor: "pointer", fontSize: 13, color: T.text2, display: "flex", alignItems: "center", justifyContent: "center", zIndex: 2 }}>
                        ↩
                      </button>

                      <div onClick={() => setEditingBlock(b.taskId)} style={{ position: "absolute", left: 38, right: 38, top: 0, bottom: 0, padding: "5px 4px", cursor: "pointer", display: "flex", flexDirection: "column", justifyContent: "center", overflow: "hidden" }}>
                        <div style={{ fontSize: 10, color: b.domain?.color || ACCENT, marginBottom: 1, fontWeight: 500 }}>{m2t(b.startMin)} · {b.domain?.label}</div>
                        <div style={{ fontSize: 12, color: b.task.done ? T.text3 : T.text, textDecoration: b.task.done ? "line-through" : "none", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{b.task.text}</div>
                        {b.height > 50 && <div style={{ fontSize: 10, color: T.text3, marginTop: 2 }}>{b.durMin}分</div>}
                      </div>
                    </>
                  )}
                  {!isEditing && <div onMouseDown={e => startResize(e, b.taskId, b.durMin, b.startMin)} style={{ position: "absolute", bottom: 0, left: 0, right: 0, height: 8, cursor: "ns-resize", display: "flex", justifyContent: "center", alignItems: "center" }}>
                    <div style={{ width: 20, height: 2, borderRadius: 1, background: (b.domain?.color || ACCENT) + "60" }} />
                  </div>}
                </div>
              );
            })}
          </div>
        </div>
      </div>

      <div style={{ width: 200, borderLeft: `1px solid ${T.border}`, display: "flex", flexDirection: "column", overflow: "hidden", background: T.bg2 }}>
        <div style={{ padding: "10px 12px 8px", borderBottom: `1px solid ${T.border}`, flexShrink: 0 }}>
          <div style={{ fontSize: 10, color: T.text3, letterSpacing: "0.12em", marginBottom: 2 }}>BACKLOG</div>
          <div style={{ fontSize: 11, color: T.text2 }}>{unscheduled.length}件未配置</div>
        </div>
        <div style={{ flex: 1, overflowY: "auto", padding: "8px" }}>
          {unscheduled.length === 0 && <div style={{ fontSize: 12, color: T.text3, padding: "16px 4px", textAlign: "center", lineHeight: 1.6 }}>全て配置済 🎉</div>}
          {unscheduled.map(t => {
            const domain = domains.find(d => d.id === t.domain);
            return (
              <div key={t.id} draggable
                onDragStart={() => setDragging({ id: t.id, estMin: t.estMin || 60 })}
                onDragEnd={() => { setDragging(null); setGhostMin(null); }}
                style={{ padding: "8px 9px", marginBottom: 6, background: T.card, border: `1px solid ${T.border}`, borderRadius: 8, cursor: "grab", borderLeft: `3px solid ${domain?.color || ACCENT}` }}>
                <div style={{ fontSize: 10, color: domain?.color || ACCENT, fontWeight: 500, marginBottom: 3 }}>{domain?.label}</div>
                <div style={{ fontSize: 12, color: T.text, lineHeight: 1.35, marginBottom: 4 }}>{t.text}</div>
                <div style={{ display: "flex", justifyContent: "space-between" }}>
                  <span style={{ fontSize: 10, color: T.text3 }}>{t.estMin || 60}分</span>
                  {t.deadline && <span style={{ fontSize: 10, color: new Date(t.deadline + "T00:00:00") < new Date() ? "#e05555" : T.text3 }}>{t.deadline.slice(5)}</span>}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

// ── Tasks View ────────────────────────────────────────────
function TasksView({ tasks, schedMap, domains, onAdd, onDelete, onToggle, onUpdate, T, showToast }) {
  const [viewMode, setViewMode] = useState("list");
  const [showDone, setShowDone] = useState(false);
  const [domFilter, setDomFilter] = useState("all");
  const [calMonth, setCalMonth] = useState(() => { const d = new Date(); return { y: d.getFullYear(), m: d.getMonth() }; });
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState({ text: "", domain: domains[0]?.id || "bar", estMin: 60, deadline: "" });
  const [selectedDate, setSelectedDate] = useState(null);

  const submit = () => {
    if (!form.text.trim()) return;
    onAdd({ text: form.text.trim(), domain: form.domain, estMin: parseInt(form.estMin) || 60, deadline: form.deadline || null });
    setForm(p => ({ ...p, text: "", deadline: "" }));
    setShowForm(false);
  };

  const filtered = tasks.filter(t => {
    if (!showDone && t.done) return false;
    if (domFilter !== "all" && t.domain !== domFilter) return false;
    return true;
  }).sort((a, b) => {
    if (!a.deadline && !b.deadline) return 0;
    if (!a.deadline) return 1;
    if (!b.deadline) return -1;
    return a.deadline.localeCompare(b.deadline);
  });

  const isPlaced = id => Object.values(schedMap).some(arr => arr.some(s => s.taskId === id));
  const tasksOnDate = (dateStr) => tasks.filter(t => (t.deadline === dateStr || t.doneDate === dateStr) && (domFilter === "all" || t.domain === domFilter));

  return (
    <div style={{ height: "100%", display: "flex", flexDirection: "column", overflow: "hidden" }}>
      <div style={{ padding: "10px 16px", borderBottom: `1px solid ${T.border}`, background: T.bg2, flexShrink: 0 }}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 10 }}>
          <div style={{ display: "flex", gap: 4 }}>
            <button onClick={() => setViewMode("list")} style={{ padding: "5px 12px", fontSize: 12, cursor: "pointer", borderRadius: 6, background: viewMode === "list" ? ACCENT_DIM : "transparent", border: `1px solid ${viewMode === "list" ? ACCENT_MID : T.border}`, color: viewMode === "list" ? ACCENT : T.text2 }}>リスト</button>
            <button onClick={() => setViewMode("calendar")} style={{ padding: "5px 12px", fontSize: 12, cursor: "pointer", borderRadius: 6, background: viewMode === "calendar" ? ACCENT_DIM : "transparent", border: `1px solid ${viewMode === "calendar" ? ACCENT_MID : T.border}`, color: viewMode === "calendar" ? ACCENT : T.text2 }}>カレンダー</button>
          </div>
          <div style={{ display: "flex", gap: 6 }}>
            <button onClick={() => setShowDone(!showDone)} style={{ padding: "5px 10px", fontSize: 11, cursor: "pointer", borderRadius: 6, background: showDone ? ACCENT_DIM : "transparent", border: `1px solid ${showDone ? ACCENT_MID : T.border}`, color: showDone ? ACCENT : T.text2 }}>{showDone ? "完了を非表示" : "完了を表示"}</button>
            <button onClick={() => setShowForm(!showForm)} style={{ padding: "5px 14px", fontSize: 12, cursor: "pointer", borderRadius: 6, background: ACCENT, border: "none", color: "#fff", fontWeight: 600 }}>+ 追加</button>
          </div>
        </div>
        <div style={{ display: "flex", gap: 5, flexWrap: "wrap" }}>
          <button onClick={() => setDomFilter("all")} style={{ padding: "3px 10px", fontSize: 11, cursor: "pointer", borderRadius: 12, background: domFilter === "all" ? ACCENT_DIM : "transparent", border: `1px solid ${domFilter === "all" ? ACCENT_MID : T.border}`, color: domFilter === "all" ? ACCENT : T.text3 }}>全て</button>
          {domains.map(d => <button key={d.id} onClick={() => setDomFilter(d.id)} style={{ padding: "3px 10px", fontSize: 11, cursor: "pointer", borderRadius: 12, background: domFilter === d.id ? d.color + "22" : "transparent", border: `1px solid ${domFilter === d.id ? d.color + "60" : T.border}`, color: domFilter === d.id ? d.color : T.text3 }}>{d.label}</button>)}
        </div>
      </div>

      {showForm && (
        <div style={{ padding: "12px 16px", borderBottom: `1px solid ${T.border}`, background: T.bg3, flexShrink: 0, animation: "slideIn 0.15s ease" }}>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(90px,1fr))", gap: 5, marginBottom: 8 }}>
            {domains.map(d => <button key={d.id} onClick={() => setForm(p => ({ ...p, domain: d.id }))} style={{ padding: "7px 4px", fontSize: 11, cursor: "pointer", borderRadius: 7, background: form.domain === d.id ? d.color + "22" : "transparent", border: `1px solid ${form.domain === d.id ? d.color : T.border}`, color: form.domain === d.id ? d.color : T.text3 }}>{d.label}</button>)}
          </div>
          <input placeholder="タスク名" value={form.text} onChange={e => setForm(p => ({ ...p, text: e.target.value }))} onKeyDown={e => e.key === "Enter" && submit()} autoFocus
            style={{ width: "100%", background: T.bg2, border: `1px solid ${T.border}`, borderRadius: 7, color: T.text, padding: "9px 12px", fontSize: 13, outline: "none", marginBottom: 8 }} />
          <div style={{ display: "flex", gap: 8 }}>
            <div style={{ flex: 1 }}>
              <div style={{ fontSize: 10, color: T.text3, marginBottom: 3 }}>予測時間(分)</div>
              <input type="number" value={form.estMin} onChange={e => setForm(p => ({ ...p, estMin: e.target.value }))}
                style={{ width: "100%", background: T.bg2, border: `1px solid ${T.border}`, borderRadius: 6, color: T.text, padding: "7px 10px", fontSize: 12, outline: "none" }} />
            </div>
            <div style={{ flex: 1 }}>
              <div style={{ fontSize: 10, color: T.text3, marginBottom: 3 }}>期限</div>
              <input type="date" value={form.deadline} onChange={e => setForm(p => ({ ...p, deadline: e.target.value }))}
                style={{ width: "100%", background: T.bg2, border: `1px solid ${T.border}`, borderRadius: 6, color: T.text, padding: "7px 10px", fontSize: 12, outline: "none", cursor: "pointer" }} />
            </div>
            <div style={{ display: "flex", alignItems: "flex-end" }}>
              <button onClick={submit} style={{ padding: "8px 20px", background: ACCENT, border: "none", borderRadius: 7, color: "#fff", fontWeight: 700, fontSize: 13, cursor: "pointer" }}>追加</button>
            </div>
          </div>
        </div>
      )}

      <div style={{ flex: 1, overflowY: "auto", padding: "12px 16px 24px" }}>
        {viewMode === "list" ? (
          domains.filter(d => domFilter === "all" || d.id === domFilter).map(domain => {
            const dt = filtered.filter(t => t.domain === domain.id);
            if (!dt.length) return null;
            return (
              <div key={domain.id} style={{ marginBottom: 20 }}>
                <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 10 }}>
                  <div style={{ width: 10, height: 10, borderRadius: "50%", background: domain.color }} />
                  <span style={{ fontSize: 11, color: domain.color, fontWeight: 600, letterSpacing: "0.08em" }}>{domain.label}</span>
                  <span style={{ fontSize: 10, color: T.text3 }}>{dt.filter(t => !t.done).length}件</span>
                </div>
                {dt.map(t => <TaskCard key={t.id} task={t} domain={domain} isPlaced={isPlaced(t.id)} onToggle={() => onToggle(t.id)} onDelete={() => onDelete(t.id)} onUpdate={p => onUpdate(t.id, p)} T={T} />)}
              </div>
            );
          })
        ) : (
          <CalendarView calMonth={calMonth} setCalMonth={setCalMonth} tasks={tasks} domains={domains} tasksOnDate={tasksOnDate} onToggle={onToggle} onDelete={onDelete} onUpdate={onUpdate} selectedDate={selectedDate} setSelectedDate={setSelectedDate} T={T} />
        )}
      </div>
    </div>
  );
}

function TaskCard({ task, domain, isPlaced, onToggle, onDelete, onUpdate, T }) {
  const [expanded, setExpanded] = useState(false);
  const overdue = task.deadline && new Date(task.deadline + "T00:00:00") < new Date() && !task.done;

  return (
    <div className="task-card" style={{ background: T.card, border: `1px solid ${task.done ? T.border : domain.color + "35"}`, borderRadius: 10, marginBottom: 6, overflow: "hidden", opacity: task.done ? 0.5 : 1 }}>
      <div style={{ display: "flex", alignItems: "center", gap: 10, padding: "10px 12px", cursor: "pointer" }} onClick={() => setExpanded(!expanded)}>
        <button onClick={e => { e.stopPropagation(); onToggle(); }} style={{ width: 26, height: 26, borderRadius: "50%", border: `2px solid ${task.done ? ACCENT : domain.color}`, background: task.done ? ACCENT : "transparent", cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 13, color: task.done ? "#fff" : "transparent", transition: "all 0.15s", flexShrink: 0 }}>✓</button>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ fontSize: 13, color: task.done ? T.text3 : T.text, textDecoration: task.done ? "line-through" : "none", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{task.text}</div>
          <div style={{ display: "flex", gap: 8, marginTop: 3, flexWrap: "wrap" }}>
            <span style={{ fontSize: 10, color: domain.color, background: domain.color + "18", padding: "1px 7px", borderRadius: 8, fontWeight: 500 }}>{domain.label}</span>
            <span style={{ fontSize: 10, color: T.text3 }}>{task.estMin || 60}分</span>
            {task.deadline && <span style={{ fontSize: 10, color: overdue ? "#e05555" : T.text3 }}>📅 {task.deadline}</span>}
            {isPlaced && <span style={{ fontSize: 10, color: ACCENT }}>◉ 配置済</span>}
          </div>
        </div>
        <span style={{ fontSize: 10, color: T.text3, flexShrink: 0 }}>{expanded ? "▲" : "▼"}</span>
      </div>
      {expanded && (
        <div style={{ padding: "0 12px 12px", borderTop: `1px solid ${T.border}`, animation: "slideIn 0.1s ease" }}>
          <div style={{ display: "flex", gap: 8, marginTop: 10 }}>
            <input defaultValue={task.text} onBlur={e => onUpdate({ text: e.target.value })} style={{ flex: 1, background: T.bg3, border: `1px solid ${T.border}`, borderRadius: 6, color: T.text, padding: "6px 9px", fontSize: 12, outline: "none" }} />
          </div>
          <div style={{ display: "flex", gap: 8, marginTop: 6 }}>
            <input type="number" defaultValue={task.estMin || 60} onBlur={e => onUpdate({ estMin: parseInt(e.target.value) || 60 })} style={{ width: 72, background: T.bg3, border: `1px solid ${T.border}`, borderRadius: 6, color: T.text, padding: "5px 8px", fontSize: 12, outline: "none" }} />
            <input type="date" defaultValue={task.deadline || ""} onChange={e => onUpdate({ deadline: e.target.value || null })} style={{ flex: 1, background: T.bg3, border: `1px solid ${T.border}`, borderRadius: 6, color: T.text, padding: "5px 8px", fontSize: 12, outline: "none", cursor: "pointer" }} />
            <button onClick={onDelete} style={{ padding: "5px 12px", background: "#e0555522", border: "1px solid #e0555540", borderRadius: 6, color: "#e05555", fontSize: 11, cursor: "pointer" }}>削除</button>
          </div>
        </div>
      )}
    </div>
  );
}

function CalendarView({ calMonth, setCalMonth, tasks, domains, tasksOnDate, onToggle, onDelete, onUpdate, selectedDate, setSelectedDate, T }) {
  const { y, m } = calMonth;
  const first = (() => { const d = new Date(y, m, 1).getDay(); return d === 0 ? 6 : d - 1; })();
  const days = new Date(y, m + 1, 0).getDate();
  const today = todayKey();
  const weeks = ["月", "火", "水", "木", "金", "土", "日"];
  const selectedTasks = selectedDate ? tasksOnDate(selectedDate) : [];

  return (
    <div>
      <div style={{ display: "flex", alignItems: "center", gap: 12, marginBottom: 14 }}>
        <button onClick={() => setCalMonth(p => { const d = new Date(p.y, p.m - 1); return { y: d.getFullYear(), m: d.getMonth() }; })} style={{ width: 28, height: 28, borderRadius: 6, background: T.bg3, border: `1px solid ${T.border}`, color: T.text2, cursor: "pointer" }}>‹</button>
        <span style={{ fontSize: 15, fontWeight: 600, color: T.text }}>{y}年{m + 1}月</span>
        <button onClick={() => setCalMonth(p => { const d = new Date(p.y, p.m + 1); return { y: d.getFullYear(), m: d.getMonth() }; })} style={{ width: 28, height: 28, borderRadius: 6, background: T.bg3, border: `1px solid ${T.border}`, color: T.text2, cursor: "pointer" }}>›</button>
        <button onClick={() => { setCalMonth({ y: new Date().getFullYear(), m: new Date().getMonth() }); setSelectedDate(null); }} style={{ marginLeft: "auto", padding: "4px 12px", background: ACCENT_DIM, border: `1px solid ${ACCENT_MID}`, borderRadius: 6, color: ACCENT, fontSize: 11, cursor: "pointer" }}>今月</button>
      </div>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(7, 1fr)", gap: 3 }}>
        {weeks.map((w, i) => <div key={w} style={{ textAlign: "center", fontSize: 10, color: i >= 5 ? "#e05555" : T.text3, padding: "4px 0", fontWeight: 600 }}>{w}</div>)}
        {Array(first).fill(null).map((_, i) => <div key={`e${i}`} />)}
        {Array(days).fill(null).map((_, i) => {
          const day = i + 1;
          const dk = `${y}-${String(m + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
          const dt = tasksOnDate(dk);
          const isToday = dk === today;
          const isSelected = dk === selectedDate;
          return (
            <div key={day} onClick={() => setSelectedDate(isSelected ? null : dk)}
              style={{ minHeight: 70, maxHeight: 70, background: isSelected ? ACCENT + "33" : isToday ? ACCENT_DIM : T.bg2, border: `${isSelected ? 2 : 1}px solid ${isSelected ? ACCENT : isToday ? ACCENT_MID : T.border}`, borderRadius: 7, padding: "4px 5px", cursor: "pointer", transition: "all 0.1s", overflow: "hidden", boxSizing: "border-box" }}>
              <div style={{ fontSize: 11, color: isToday ? ACCENT : T.text2, fontWeight: isToday ? 700 : 400, marginBottom: 3 }}>{day}</div>
              {dt.slice(0, 3).map(t => {
                const dom = domains.find(d => d.id === t.domain);
                return (
                  <div key={t.id} style={{ fontSize: 9, color: dom?.color || ACCENT, background: (dom?.color || ACCENT) + "18", borderRadius: 3, padding: "2px 4px", marginBottom: 2, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis", textDecoration: t.done ? "line-through" : "none", opacity: t.done ? 0.5 : 1, pointerEvents: "none" }}>{t.text}</div>
                );
              })}
              {dt.length > 3 && <div style={{ fontSize: 9, color: T.text3, pointerEvents: "none" }}>+{dt.length - 3}</div>}
            </div>
          );
        })}
      </div>

      {selectedDate && (
        <div style={{ marginTop: 16, background: T.bg2, border: `1px solid ${ACCENT_MID}`, borderRadius: 12, padding: 14, animation: "slideIn 0.15s ease" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 12 }}>
            <span style={{ fontSize: 13, fontWeight: 700, color: ACCENT }}>
              {new Date(selectedDate + "T00:00:00").toLocaleDateString("ja-JP", { month: "long", day: "numeric", weekday: "short" })}
            </span>
            <button onClick={() => setSelectedDate(null)} style={{ width: 22, height: 22, borderRadius: "50%", background: T.bg3, border: `1px solid ${T.border}`, color: T.text2, cursor: "pointer", fontSize: 12 }}>✕</button>
          </div>
          {selectedTasks.length === 0 ? (
            <div style={{ fontSize: 12, color: T.text3, textAlign: "center", padding: "12px 0" }}>この日のタスクはありません</div>
          ) : (
            selectedTasks.map(t => (
              <CalendarTaskRow key={t.id} task={t} domains={domains} onToggle={onToggle} onDelete={onDelete} onUpdate={onUpdate} T={T} />
            ))
          )}
        </div>
      )}
    </div>
  );
}

function CalendarTaskRow({ task, domains, onToggle, onDelete, onUpdate, T }) {
  const [editing, setEditing] = useState(false);
  const [form, setForm] = useState({ text: task.text, domain: task.domain, estMin: task.estMin || 60, deadline: task.deadline || "" });
  const dom = domains.find(d => d.id === task.domain);

  const save = () => {
    onUpdate(task.id, {
      text: form.text.trim() || task.text,
      domain: form.domain,
      estMin: parseInt(form.estMin) || 60,
      deadline: form.deadline || null,
    });
    setEditing(false);
  };

  const cancel = () => {
    setForm({ text: task.text, domain: task.domain, estMin: task.estMin || 60, deadline: task.deadline || "" });
    setEditing(false);
  };

  if (!editing) {
    return (
      <div style={{ display: "flex", alignItems: "center", gap: 10, padding: "8px 10px", marginBottom: 6, background: T.bg3, borderRadius: 8, borderLeft: `3px solid ${dom?.color || ACCENT}` }}>
        <button onClick={() => onToggle(task.id)} style={{ width: 22, height: 22, borderRadius: "50%", border: `2px solid ${task.done ? ACCENT : dom?.color || ACCENT}`, background: task.done ? ACCENT : "transparent", cursor: "pointer", fontSize: 11, color: "#fff", display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>{task.done ? "✓" : ""}</button>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ fontSize: 12, color: task.done ? T.text3 : T.text, textDecoration: task.done ? "line-through" : "none" }}>{task.text}</div>
          <div style={{ fontSize: 10, color: dom?.color || ACCENT }}>{dom?.label} · {task.estMin || 60}分{task.deadline ? ` · 📅 ${task.deadline}` : ""}</div>
        </div>
        <button onClick={() => setEditing(true)} style={{ padding: "4px 8px", background: ACCENT_DIM, border: `1px solid ${ACCENT_MID}`, borderRadius: 5, color: ACCENT, fontSize: 10, cursor: "pointer", fontWeight: 600 }}>編集</button>
        <button onClick={() => onDelete(task.id)} style={{ padding: "4px 8px", background: "#e0555522", border: "1px solid #e0555540", borderRadius: 5, color: "#e05555", fontSize: 10, cursor: "pointer" }}>削除</button>
      </div>
    );
  }

  return (
    <div style={{ padding: "10px 12px", marginBottom: 6, background: T.bg3, borderRadius: 8, borderLeft: `3px solid ${dom?.color || ACCENT}`, animation: "slideIn 0.1s ease" }}>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(80px, 1fr))", gap: 4, marginBottom: 8 }}>
        {domains.map(d => (
          <button key={d.id} onClick={() => setForm(p => ({ ...p, domain: d.id }))}
            style={{ padding: "5px 4px", fontSize: 10, cursor: "pointer", borderRadius: 6, background: form.domain === d.id ? d.color + "22" : "transparent", border: `1px solid ${form.domain === d.id ? d.color : T.border}`, color: form.domain === d.id ? d.color : T.text3 }}>{d.label}</button>
        ))}
      </div>
      <input value={form.text} onChange={e => setForm(p => ({ ...p, text: e.target.value }))} onKeyDown={e => e.key === "Enter" && save()} autoFocus
        style={{ width: "100%", background: T.bg2, border: `1px solid ${T.border}`, borderRadius: 6, color: T.text, padding: "7px 10px", fontSize: 12, outline: "none", marginBottom: 6 }} />
      <div style={{ display: "flex", gap: 6, marginBottom: 8 }}>
        <div style={{ flex: 1 }}>
          <div style={{ fontSize: 9, color: T.text3, marginBottom: 2 }}>予測時間(分)</div>
          <input type="number" value={form.estMin} onChange={e => setForm(p => ({ ...p, estMin: e.target.value }))}
            style={{ width: "100%", background: T.bg2, border: `1px solid ${T.border}`, borderRadius: 5, color: T.text, padding: "5px 8px", fontSize: 11, outline: "none" }} />
        </div>
        <div style={{ flex: 1 }}>
          <div style={{ fontSize: 9, color: T.text3, marginBottom: 2 }}>期限</div>
          <input type="date" value={form.deadline} onChange={e => setForm(p => ({ ...p, deadline: e.target.value }))}
            style={{ width: "100%", background: T.bg2, border: `1px solid ${T.border}`, borderRadius: 5, color: T.text, padding: "5px 8px", fontSize: 11, outline: "none", cursor: "pointer" }} />
        </div>
      </div>
      <div style={{ display: "flex", gap: 6, justifyContent: "flex-end" }}>
        <button onClick={cancel} style={{ padding: "5px 12px", background: T.bg2, border: `1px solid ${T.border}`, borderRadius: 5, color: T.text2, fontSize: 11, cursor: "pointer" }}>キャンセル</button>
        <button onClick={save} style={{ padding: "5px 14px", background: ACCENT, border: "none", borderRadius: 5, color: "#fff", fontWeight: 700, fontSize: 11, cursor: "pointer" }}>保存</button>
      </div>
    </div>
  );
}

// ── Habits View ───────────────────────────────────────────
function HabitsView({ habitDefs, setHabitDefs, habitLog, onToggle, T, showToast }) {
  const [editing, setEditing] = useState(false);
  const [newH, setNewH] = useState({ label: "", icon: "⭐" });
  const [habitViewMode, setHabitViewMode] = useState("list");

  const streak = hid => { let c = 0; const d = new Date(); while (true) { const k = dateKey(d); if (habitLog[k]?.[hid]) { c++; d.setDate(d.getDate() - 1); } else break; } return c; };

  const [draggingIdx, setDraggingIdx] = useState(null);
  const handleDragStart = (e, idx) => { e.dataTransfer.effectAllowed = "move"; setDraggingIdx(idx); };
  const handleDragOver = (e, idx) => { e.preventDefault(); if (draggingIdx === null || draggingIdx === idx) return; const arr = [...habitDefs]; const item = arr[draggingIdx]; arr.splice(draggingIdx, 1); arr.splice(idx, 0, item); setHabitDefs(arr); setDraggingIdx(idx); };
  const handleDragEnd = () => setDraggingIdx(null);

  const today = todayKey();
  const todayHabits = habitLog[today] || {};

  return (
    <div style={{ height: "100%", overflowY: "auto", padding: "14px 18px 32px" }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 12 }}>
        <span style={{ fontSize: 11, color: T.text3, letterSpacing: "0.1em", fontWeight: 600 }}>習慣管理</span>
        <div style={{ display: "flex", gap: 6 }}>
          <button onClick={() => setHabitViewMode("list")} style={{ padding: "4px 10px", background: habitViewMode === "list" ? ACCENT_DIM : "transparent", border: `1px solid ${habitViewMode === "list" ? ACCENT_MID : T.border}`, borderRadius: 6, color: habitViewMode === "list" ? ACCENT : T.text3, fontSize: 11, cursor: "pointer" }}>リスト</button>
          <button onClick={() => setHabitViewMode("calendar")} style={{ padding: "4px 10px", background: habitViewMode === "calendar" ? ACCENT_DIM : "transparent", border: `1px solid ${habitViewMode === "calendar" ? ACCENT_MID : T.border}`, borderRadius: 6, color: habitViewMode === "calendar" ? ACCENT : T.text3, fontSize: 11, cursor: "pointer" }}>カレンダー</button>
          <button onClick={() => setEditing(!editing)} style={{ fontSize: 11, color: editing ? ACCENT : T.text3, background: "none", border: `1px solid ${editing ? ACCENT_MID : T.border}`, borderRadius: 6, padding: "3px 10px", cursor: "pointer" }}>{editing ? "完了" : "編集"}</button>
        </div>
      </div>

      {habitViewMode === "list" ? (
        <>
          {habitDefs.map((h, idx) => {
            const done = !!todayHabits[h.id];
            const s = streak(h.id);
            return (
              <div key={h.id}
                draggable={editing}
                onDragStart={e => editing && handleDragStart(e, idx)}
                onDragOver={e => editing && handleDragOver(e, idx)}
                onDragEnd={handleDragEnd}
                onClick={() => !editing && onToggle(h.id)}
                style={{ display: "flex", alignItems: "center", gap: 12, padding: "12px 14px", marginBottom: 8, background: done ? (ACCENT + "14") : T.bg2, border: `1px solid ${done ? ACCENT_MID : T.border}`, borderRadius: 12, cursor: editing ? "grab" : "pointer", transition: "all 0.15s", opacity: draggingIdx === idx ? 0.5 : 1 }}>
                {editing && <span style={{ fontSize: 14, color: T.text3, cursor: "grab" }}>⋮⋮</span>}
                <span style={{ fontSize: 22 }}>{h.icon}</span>
                <div style={{ flex: 1 }}>
                  <div style={{ fontSize: 14, color: done ? ACCENT : T.text, fontWeight: done ? 600 : 400 }}>{h.label}</div>
                  {s > 0 && <div style={{ fontSize: 10, color: "#f0a030", marginTop: 2 }}>🔥 {s}日連続</div>}
                </div>
                {editing
                  ? <button onClick={e => { e.stopPropagation(); setHabitDefs(p => p.filter(x => x.id !== h.id)); }} style={{ fontSize: 12, color: "#e05555", background: "#e0555518", border: "1px solid #e0555540", borderRadius: 6, padding: "4px 10px", cursor: "pointer" }}>削除</button>
                  : <div style={{ width: 28, height: 28, borderRadius: "50%", border: `2px solid ${done ? ACCENT : T.border2}`, background: done ? ACCENT : "transparent", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 15, color: "#fff", transition: "all 0.15s" }}>{done ? "✓" : ""}</div>
                }
              </div>
            );
          })}

          {editing && (
            <div style={{ display: "flex", gap: 6, marginTop: 10, alignItems: "center", animation: "slideIn 0.15s ease" }}>
              <input placeholder="🌟" value={newH.icon} onChange={e => setNewH(p => ({ ...p, icon: e.target.value }))} style={{ width: 44, background: T.bg2, border: `1px solid ${T.border}`, borderRadius: 7, color: T.text, padding: "8px", fontSize: 18, outline: "none", textAlign: "center" }} maxLength={2} />
              <input placeholder="習慣名（水2L, 読書...）" value={newH.label} onChange={e => setNewH(p => ({ ...p, label: e.target.value }))}
                onKeyDown={e => e.key === "Enter" && newH.label.trim() && (setHabitDefs(p => [...p, { id: uid(), ...newH }]), setNewH({ label: "", icon: "⭐" }))}
                style={{ flex: 1, background: T.bg2, border: `1px solid ${T.border}`, borderRadius: 7, color: T.text, padding: "8px 10px", fontSize: 13, outline: "none" }} />
              <button onClick={() => { if (newH.label.trim()) { setHabitDefs(p => [...p, { id: uid(), ...newH }]); setNewH({ label: "", icon: "⭐" }); } }}
                style={{ padding: "8px 14px", background: ACCENT, border: "none", borderRadius: 7, color: "#fff", fontWeight: 700, fontSize: 13, cursor: "pointer" }}>+</button>
            </div>
          )}
        </>
      ) : (
        <HabitCalendarView habitDefs={habitDefs} habitLog={habitLog} onToggle={onToggle} T={T} />
      )}
    </div>
  );
}

function HabitCalendarView({ habitDefs, habitLog, onToggle, T }) {
  const [calMonth, setCalMonth] = useState(() => { const d = new Date(); return { y: d.getFullYear(), m: d.getMonth() }; });
  const [selectedDate, setSelectedDate] = useState(null);
  const { y, m } = calMonth;
  const first = (() => { const d = new Date(y, m, 1).getDay(); return d === 0 ? 6 : d - 1; })();
  const days = new Date(y, m + 1, 0).getDate();
  const today = todayKey();
  const weeks = ["月", "火", "水", "木", "金", "土", "日"];
  const validHabitIds = new Set(habitDefs.map(h => h.id));

  return (
    <div style={{ background: T.bg2, borderRadius: 12, border: `1px solid ${T.border}`, padding: 14, marginBottom: 16 }}>
      <div style={{ display: "flex", alignItems: "center", gap: 12, marginBottom: 14 }}>
        <button onClick={() => setCalMonth(p => { const d = new Date(p.y, p.m - 1); return { y: d.getFullYear(), m: d.getMonth() }; })} style={{ width: 28, height: 28, borderRadius: 6, background: T.bg3, border: `1px solid ${T.border}`, color: T.text2, cursor: "pointer" }}>‹</button>
        <span style={{ fontSize: 15, fontWeight: 600, color: T.text }}>{y}年{m + 1}月</span>
        <button onClick={() => setCalMonth(p => { const d = new Date(p.y, p.m + 1); return { y: d.getFullYear(), m: d.getMonth() }; })} style={{ width: 28, height: 28, borderRadius: 6, background: T.bg3, border: `1px solid ${T.border}`, color: T.text2, cursor: "pointer" }}>›</button>
      </div>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(7, 1fr)", gap: 3 }}>
        {weeks.map((w, i) => <div key={w} style={{ textAlign: "center", fontSize: 10, color: i >= 5 ? "#e05555" : T.text3, padding: "4px 0", fontWeight: 600 }}>{w}</div>)}
        {Array(first).fill(null).map((_, i) => <div key={`e${i}`} />)}
        {Array(days).fill(null).map((_, i) => {
          const day = i + 1;
          const dk = `${y}-${String(m + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
          const dayHabits = habitLog[dk] || {};
          const completed = Object.keys(dayHabits).filter(hid => dayHabits[hid] && validHabitIds.has(hid)).length;
          const isToday = dk === today;
          const isSelected = dk === selectedDate;
          const ratio = habitDefs.length > 0 ? completed / habitDefs.length : 0;
          return (
            <div key={day} onClick={() => setSelectedDate(isSelected ? null : dk)}
              style={{ minHeight: 50, background: isSelected ? ACCENT + "33" : isToday ? ACCENT_DIM : T.bg3, border: `${isSelected ? 2 : 1}px solid ${isSelected ? ACCENT : isToday ? ACCENT_MID : T.border}`, borderRadius: 7, padding: "4px", cursor: "pointer", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", transition: "all 0.1s" }}>
              <div style={{ fontSize: 11, color: isToday ? ACCENT : T.text2, fontWeight: isToday ? 700 : 400, marginBottom: 4 }}>{day}</div>
              {completed > 0 && (
                <div style={{ fontSize: 10, color: ratio === 1 ? ACCENT : T.text2, background: ratio === 1 ? ACCENT + "33" : T.bg2, borderRadius: 10, padding: "2px 6px", fontWeight: 600 }}>
                  {completed}/{habitDefs.length}
                </div>
              )}
            </div>
          );
        })}
      </div>

      {selectedDate && (
        <div style={{ marginTop: 16, background: T.bg3, border: `1px solid ${ACCENT_MID}`, borderRadius: 10, padding: 12, animation: "slideIn 0.15s ease" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 10 }}>
            <span style={{ fontSize: 12, fontWeight: 700, color: ACCENT }}>
              {new Date(selectedDate + "T00:00:00").toLocaleDateString("ja-JP", { month: "long", day: "numeric", weekday: "short" })}
            </span>
            <button onClick={() => setSelectedDate(null)} style={{ width: 20, height: 20, borderRadius: "50%", background: T.bg2, border: `1px solid ${T.border}`, color: T.text2, cursor: "pointer", fontSize: 10 }}>✕</button>
          </div>
          {habitDefs.map(h => {
            const done = !!habitLog[selectedDate]?.[h.id];
            return (
              <div key={h.id} onClick={() => onToggle(h.id, selectedDate)} style={{ display: "flex", alignItems: "center", gap: 10, padding: "6px 10px", marginBottom: 4, background: done ? ACCENT_DIM : T.bg2, borderRadius: 7, cursor: "pointer" }}>
                <span style={{ fontSize: 16 }}>{h.icon}</span>
                <div style={{ flex: 1, fontSize: 12, color: done ? ACCENT : T.text }}>{h.label}</div>
                <div style={{ width: 18, height: 18, borderRadius: "50%", border: `2px solid ${done ? ACCENT : T.border2}`, background: done ? ACCENT : "transparent", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 10, color: "#fff" }}>{done ? "✓" : ""}</div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

// ── Weight View ───────────────────────────────────────────
function WeightView({ weights, setWeights, goalWeight, setGoalWeight, T, showToast }) {
  const [wInput, setWInput] = useState("");
  const [dateInput, setDateInput] = useState(todayKey());
  const [goalInput, setGoalInput] = useState(goalWeight || "");
  const [editingIdx, setEditingIdx] = useState(null);
  const [editVal, setEditVal] = useState("");

  const addWeight = () => {
    if (!wInput) return;
    const val = parseFloat(wInput);
    if (isNaN(val)) return;
    setWeights(p => [...p.filter(w => w.date !== dateInput), { date: dateInput, val }].sort((a, b) => a.date.localeCompare(b.date)).slice(-365));
    setWInput("");
    setDateInput(todayKey());
    showToast("体重を記録しました ✓");
  };

  const deleteWeight = idx => {
    setWeights(p => p.filter((_, i) => i !== idx));
    setEditingIdx(null);
    showToast("削除しました ✓");
  };

  const saveEdit = idx => {
    const val = parseFloat(editVal);
    if (!isNaN(val)) {
      setWeights(p => p.map((w, i) => i === idx ? { ...w, val } : w));
    }
    setEditingIdx(null);
  };

  const latest = weights[weights.length - 1];
  const prev = weights[weights.length - 2];
  const goalNum = parseFloat(goalWeight);

  return (
    <div style={{ height: "100%", overflowY: "auto", padding: "14px 18px 32px" }}>
      <div style={{ fontSize: 11, color: T.text3, letterSpacing: "0.1em", fontWeight: 600, marginBottom: 14 }}>体重管理</div>

      {weights.length > 0 && (
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(140px, 1fr))", gap: 10, marginBottom: 16 }}>
          <div style={{ background: T.bg2, border: `1px solid ${T.border}`, borderRadius: 12, padding: 14 }}>
            <div style={{ fontSize: 10, color: T.text3, marginBottom: 4 }}>最新</div>
            <div style={{ fontSize: 22, fontWeight: 700, color: ACCENT }}>{latest.val}<span style={{ fontSize: 12, color: T.text3, marginLeft: 3 }}>kg</span></div>
            <div style={{ fontSize: 10, color: T.text3, marginTop: 2 }}>{latest.date}</div>
          </div>
          {prev && (
            <div style={{ background: T.bg2, border: `1px solid ${T.border}`, borderRadius: 12, padding: 14 }}>
              <div style={{ fontSize: 10, color: T.text3, marginBottom: 4 }}>前回比</div>
              <div style={{ fontSize: 22, fontWeight: 700, color: latest.val <= prev.val ? ACCENT : "#e05555" }}>
                {latest.val <= prev.val ? "▼" : "▲"}{Math.abs(latest.val - prev.val).toFixed(1)}<span style={{ fontSize: 12, color: T.text3, marginLeft: 3 }}>kg</span>
              </div>
            </div>
          )}
          {goalNum && !isNaN(goalNum) && (
            <div style={{ background: T.bg2, border: `1px solid ${T.border}`, borderRadius: 12, padding: 14 }}>
              <div style={{ fontSize: 10, color: T.text3, marginBottom: 4 }}>目標まで</div>
              <div style={{ fontSize: 22, fontWeight: 700, color: "#f0a030" }}>
                {Math.abs(latest.val - goalNum).toFixed(1)}<span style={{ fontSize: 12, color: T.text3, marginLeft: 3 }}>kg</span>
              </div>
              <div style={{ fontSize: 10, color: T.text3, marginTop: 2 }}>目標: {goalNum}kg</div>
            </div>
          )}
        </div>
      )}

      <div style={{ background: T.bg2, borderRadius: 12, border: `1px solid ${T.border}`, padding: 14, marginBottom: 16 }}>
        <div style={{ fontSize: 11, color: T.text3, letterSpacing: "0.1em", fontWeight: 600, marginBottom: 12 }}>記録を追加</div>
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr auto", gap: 8, marginBottom: 10 }}>
          <div>
            <div style={{ fontSize: 10, color: T.text3, marginBottom: 3 }}>日付</div>
            <input type="date" value={dateInput} onChange={e => setDateInput(e.target.value)} max={todayKey()}
              style={{ width: "100%", background: T.bg3, border: `1px solid ${T.border}`, borderRadius: 7, color: T.text, padding: "8px 12px", fontSize: 13, outline: "none", cursor: "pointer" }} />
          </div>
          <div>
            <div style={{ fontSize: 10, color: T.text3, marginBottom: 3 }}>体重 (kg)</div>
            <input type="number" step="0.1" placeholder="62.5" value={wInput} onChange={e => setWInput(e.target.value)} onKeyDown={e => e.key === "Enter" && addWeight()}
              style={{ width: "100%", background: T.bg3, border: `1px solid ${T.border}`, borderRadius: 7, color: T.text, padding: "8px 12px", fontSize: 13, outline: "none" }} />
          </div>
          <div style={{ display: "flex", alignItems: "flex-end" }}>
            <button onClick={addWeight} style={{ padding: "8px 18px", background: ACCENT, border: "none", borderRadius: 7, color: "#fff", fontWeight: 700, fontSize: 13, cursor: "pointer" }}>記録</button>
          </div>
        </div>
        <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
          <span style={{ fontSize: 11, color: T.text3, whiteSpace: "nowrap" }}>目標体重</span>
          <input type="number" step="0.1" placeholder="kg" value={goalInput} onChange={e => setGoalInput(e.target.value)} onBlur={() => setGoalWeight(goalInput)}
            style={{ width: 90, background: T.bg3, border: `1px solid ${T.border}`, borderRadius: 6, color: T.text, padding: "6px 10px", fontSize: 12, outline: "none" }} />
          <span style={{ fontSize: 11, color: T.text3 }}>kg</span>
        </div>
      </div>

      {weights.length > 0 && (
        <div style={{ background: T.bg2, borderRadius: 12, border: `1px solid ${T.border}`, padding: 14, marginBottom: 16 }}>
          <div style={{ fontSize: 11, color: T.text3, letterSpacing: "0.1em", fontWeight: 600, marginBottom: 12 }}>推移グラフ</div>
          {weights.length > 1 ? (
            <WeightChartLarge weights={weights} goal={goalNum && !isNaN(goalNum) ? goalNum : null} T={T} />
          ) : (
            <div style={{ fontSize: 12, color: T.text3, textAlign: "center", padding: "20px 0" }}>2回以上記録するとグラフが表示されます</div>
          )}
        </div>
      )}

      {weights.length > 0 && (
        <div style={{ background: T.bg2, borderRadius: 12, border: `1px solid ${T.border}`, padding: 14 }}>
          <div style={{ fontSize: 11, color: T.text3, letterSpacing: "0.1em", fontWeight: 600, marginBottom: 12 }}>履歴 ({weights.length}件)</div>
          <div style={{ maxHeight: 320, overflowY: "auto" }}>
            {[...weights].reverse().map((w, revIdx) => {
              const idx = weights.length - 1 - revIdx;
              const prevW = weights[idx - 1];
              const isEditing = editingIdx === idx;
              return (
                <div key={`${w.date}-${idx}`} style={{ display: "flex", alignItems: "center", gap: 10, padding: "8px 10px", marginBottom: 4, background: T.bg3, borderRadius: 8 }}>
                  <div style={{ fontSize: 11, color: T.text3, minWidth: 80, fontVariantNumeric: "tabular-nums" }}>{w.date}</div>
                  {isEditing ? (
                    <>
                      <input type="number" step="0.1" value={editVal} onChange={e => setEditVal(e.target.value)} autoFocus
                        onKeyDown={e => e.key === "Enter" && saveEdit(idx)}
                        style={{ flex: 1, background: T.bg2, border: `1px solid ${ACCENT_MID}`, borderRadius: 6, color: T.text, padding: "4px 8px", fontSize: 13, outline: "none" }} />
                      <button onClick={() => saveEdit(idx)} style={{ padding: "4px 10px", background: ACCENT, border: "none", borderRadius: 5, color: "#fff", fontSize: 11, cursor: "pointer", fontWeight: 600 }}>保存</button>
                      <button onClick={() => setEditingIdx(null)} style={{ padding: "4px 10px", background: T.bg2, border: `1px solid ${T.border}`, borderRadius: 5, color: T.text2, fontSize: 11, cursor: "pointer" }}>キャンセル</button>
                    </>
                  ) : (
                    <>
                      <div style={{ flex: 1, fontSize: 14, fontWeight: 600, color: T.text }}>{w.val}<span style={{ fontSize: 10, color: T.text3, marginLeft: 3 }}>kg</span></div>
                      {prevW && (
                        <div style={{ fontSize: 11, color: w.val <= prevW.val ? ACCENT : "#e05555" }}>
                          {w.val <= prevW.val ? "▼" : "▲"}{Math.abs(w.val - prevW.val).toFixed(1)}
                        </div>
                      )}
                      <button onClick={() => { setEditingIdx(idx); setEditVal(String(w.val)); }} style={{ padding: "3px 9px", background: T.bg2, border: `1px solid ${T.border}`, borderRadius: 5, color: T.text2, fontSize: 10, cursor: "pointer" }}>編集</button>
                      <button onClick={() => deleteWeight(idx)} style={{ padding: "3px 9px", background: "#e0555518", border: "1px solid #e0555540", borderRadius: 5, color: "#e05555", fontSize: 10, cursor: "pointer" }}>削除</button>
                    </>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {weights.length === 0 && (
        <div style={{ background: T.bg2, borderRadius: 12, border: `1px dashed ${T.border2}`, padding: 30, textAlign: "center" }}>
          <div style={{ fontSize: 32, marginBottom: 8 }}>⚖️</div>
          <div style={{ fontSize: 13, color: T.text2, marginBottom: 4 }}>まだ記録がありません</div>
          <div style={{ fontSize: 11, color: T.text3 }}>上のフォームから体重を記録してみましょう</div>
        </div>
      )}
    </div>
  );
}

function WeightChartLarge({ weights, goal, T }) {
  const vals = weights.map(w => w.val);
  if (goal) vals.push(goal);
  const min = Math.min(...vals) - 0.5;
  const max = Math.max(...vals) + 0.5;
  const W = 600, H = 220;
  const PADDING_L = 36, PADDING_R = 16, PADDING_T = 16, PADDING_B = 30;
  const chartW = W - PADDING_L - PADDING_R;
  const chartH = H - PADDING_T - PADDING_B;
  const x = i => PADDING_L + (weights.length === 1 ? chartW / 2 : (i / (weights.length - 1)) * chartW);
  const y = v => PADDING_T + chartH - ((v - min) / (max - min)) * chartH;
  const goalY = goal ? y(goal) : null;

  const yTicks = Array.from({ length: 5 }, (_, i) => min + ((max - min) * i / 4));
  const xLabelStep = Math.max(1, Math.ceil(weights.length / 8));
  const xLabels = weights.filter((_, i) => i % xLabelStep === 0 || i === weights.length - 1);

  return (
    <svg width="100%" viewBox={`0 0 ${W} ${H}`} style={{ display: "block" }}>
      {yTicks.map((v, i) => (
        <g key={i}>
          <line x1={PADDING_L} y1={y(v)} x2={W - PADDING_R} y2={y(v)} stroke={T.border} strokeWidth="1" />
          <text x={PADDING_L - 6} y={y(v) + 3} fontSize="10" fill={T.text3} textAnchor="end" fontFamily="monospace">{v.toFixed(1)}</text>
        </g>
      ))}

      {goalY !== null && (
        <>
          <line x1={PADDING_L} y1={goalY} x2={W - PADDING_R} y2={goalY} stroke={ACCENT} strokeWidth="1.5" strokeDasharray="5,4" opacity="0.7" />
          <text x={W - PADDING_R - 2} y={goalY - 4} fontSize="10" fill={ACCENT} textAnchor="end" fontWeight="600">目標 {goal}kg</text>
        </>
      )}

      <defs>
        <linearGradient id="wg" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={ACCENT} stopOpacity="0.35" />
          <stop offset="100%" stopColor={ACCENT} stopOpacity="0" />
        </linearGradient>
      </defs>
      {weights.length > 1 && (
        <path d={`M ${x(0)} ${y(weights[0].val)} ${weights.map((w, i) => `L ${x(i)} ${y(w.val)}`).join(" ")} L ${x(weights.length - 1)} ${PADDING_T + chartH} L ${x(0)} ${PADDING_T + chartH} Z`} fill="url(#wg)" />
      )}

      <polyline points={weights.map((w, i) => `${x(i)},${y(w.val)}`).join(" ")} fill="none" stroke={ACCENT} strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round" />

      {weights.map((w, i) => (
        <g key={i}>
          <circle cx={x(i)} cy={y(w.val)} r="4" fill={ACCENT} stroke={T.bg2} strokeWidth="2" />
        </g>
      ))}

      {xLabels.map(w => {
        const origI = weights.indexOf(w);
        return <text key={origI} x={x(origI)} y={H - 10} fontSize="9" fill={T.text3} textAnchor="middle">{w.date.slice(5)}</text>;
      })}

      <text x={10} y={PADDING_T} fontSize="9" fill={T.text3} fontWeight="600">kg</text>
    </svg>
  );
}
