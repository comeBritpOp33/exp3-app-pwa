import React, { useEffect, useState } from "react";
import { api } from "./api.js";
import FreeChat from "./components/FreeChat.jsx";
import SearchPanel from "./components/SearchPanel.jsx";
import QuizPanel from "./components/QuizPanel.jsx";
import { usePwa } from "./pwa.js";
import { pendingCount, flushQueue } from "./offlineQueue.js";

const NODES = [
  { id: "k_conv", title: "收敛", desc: "迭代序列趋近不动点" },
  { id: "k_grad", title: "梯度下降", desc: "沿负梯度方向更新" },
  { id: "k_overfit", title: "过拟合", desc: "记住噪声，泛化变差" },
];

export default function App() {
  const [status, setStatus] = useState(null);
  const [active, setActive] = useState(NODES[0]);
  const [tutorMsgs, setTutorMsgs] = useState([]);
  const [tutorInput, setTutorInput] = useState("");
  const [tutorBusy, setTutorBusy] = useState(false);
  const [freeOpen, setFreeOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [lastSource, setLastSource] = useState("");
  const [metrics, setMetrics] = useState(null);
  const [provider, setProvider] = useState("");
  const [quizOpen, setQuizOpen] = useState(false);
  const [pending, setPending] = useState(0);
  const [syncNote, setSyncNote] = useState("");
  const [offline, setOffline] = useState(false);
  const { installEvent, install, standalone } = usePwa();

  async function syncOffline() {
    const n = pendingCount();
    if (!n) return;
    const r = await flushQueue(api);
    setPending(pendingCount());
    if (r.ok || r.failed) {
      setSyncNote(`离线答案同步：成功 ${r.ok} 条${r.failed ? `，失败 ${r.failed} 条` : ""}`);
      setTimeout(() => setSyncNote(""), 4000);
    }
  }

  useEffect(() => { setPending(pendingCount()); syncOffline(); }, []);
  useEffect(() => {
    api("/api/llm/status").then(() => setOffline(false)).catch((e) => {
      if (e.network) setOffline(true);
    });
  }, [offline]);
  useEffect(() => {
    const onOnline = () => syncOffline();
    window.addEventListener("online", onOnline);
    return () => window.removeEventListener("online", onOnline);
  }, []);

  useEffect(() => {
    api("/api/llm/status").then((s) => {
      setStatus(s);
      setProvider(s.provider || "");
    }).catch(() => setStatus({ enabled: false }));
    api("/api/metrics").then(setMetrics).catch(() => {});
  }, []);

  async function switchProvider(e) {
    const name = e.target.value;
    setProvider(name);
    try {
      const s = await api("/api/config/provider", "POST", { provider: name });
      setStatus(s);
    } catch (err) {
      setStatus({ enabled: false, last_error: err.message });
    }
  }

  async function refreshMetrics() {
    try { setMetrics(await api("/api/metrics")); } catch { /* 忽略 */ }
  }

  async function askTutor() {
    const q = tutorInput.trim();
    if (!q || tutorBusy) return;
    setTutorMsgs((p) => [...p, { role: "user", text: q }]);
    setTutorInput("");
    setTutorBusy(true);
    try {
      const data = await api("/api/learn", "POST", { node_id: active.id, message: q });
      setTutorMsgs((p) => [
        ...p,
        { role: "assistant", text: data.reply, source: data.source, model: data.model },
      ]);
      setLastSource(data.source === "llm" ? data.model : "规则引擎");
    } catch (err) {
      setTutorMsgs((p) => [...p, { role: "assistant", text: `请求失败：${err.message}` }]);
    } finally {
      setTutorBusy(false);
    }
  }

  function pickNode(node) {
    setActive(node);
    setTutorMsgs([]);
  }

  const badge = status
    ? status.enabled
      ? { text: `模型：${status.model}`, cls: "on" }
      : { text: "规则引擎（未配置 Key）", cls: "off" }
    : { text: "检测中…", cls: "wait" };

  return (
    <div className="app">
      <aside className="side">
        <h1>启思 · 学习助手</h1>
        <p className="side-sub">选一个知识点进入导师对话</p>
        <ul className="nodes">
          {NODES.map((n) => (
            <li
              key={n.id}
              className={n.id === active.id ? "node active" : "node"}
              onClick={() => pickNode(n)}
            >
              <strong>{n.title}</strong>
              <span>{n.desc}</span>
            </li>
          ))}
        </ul>
      </aside>

      <main className="main">
        {standalone && <div className="standalone-tip">已以独立窗口运行（standalone）</div>}
        {offline && (
          <div className="offline-bar">
            无法连接后端服务，请确认已启动 uvicorn（界面为缓存的应用壳，数据不可用）
            <button onClick={() => setOffline(false)}>重试</button>
          </div>
        )}
        <header className="topbar">
          <div className="crumb">导师对话 · {active.title}</div>
          <div className="right">
            <select className="prov" aria-label="模型供应商" value={provider} onChange={switchProvider}>
              <option value="">（未配置）</option>
              <option value="custom">custom · 本地</option>
              <option value="deepseek">deepseek</option>
              <option value="openai">openai</option>
              <option value="dashscope">dashscope</option>
            </select>
            <span className={`badge ${badge.cls}`}>{badge.text}</span>
            {pending > 0 && (
              <button className="ghost sync" onClick={syncOffline}>待同步 {pending} 条</button>
            )}
            {installEvent && !standalone && (
              <button className="ghost" onClick={install}>安装 App</button>
            )}
            <button className="ghost" onClick={() => setQuizOpen(true)}>答题</button>
            <button className="ghost" onClick={() => setSearchOpen(true)}>检索实验</button>
            <button className="ghost" onClick={() => setFreeOpen(true)}>自由问答</button>
          </div>
        </header>

        {metrics && (
          <div className="metrics">
            调用 {metrics.calls} 次 · 成功 {metrics.llm_ok} · 降级 {metrics.rule_fallback}
            {" · "}最近耗时 {metrics.last_latency_ms ?? "—"} ms
            {" · "}来源 {metrics.last_source === "llm" ? "大模型" : metrics.last_source === "rule" ? "规则引擎" : "—"}
            <button onClick={refreshMetrics}>刷新</button>
          </div>
        )}

        <section className="chat">
          {tutorMsgs.length === 0 && (
            <p className="hint">在下面提问，例如“这个知识点在动画里怎么用？”</p>
          )}
          {tutorMsgs.map((m, i) => (
            <div key={i} className={`bubble-row ${m.role}`}>
              <div className="bubble">{m.text}</div>
              {m.role === "assistant" && (
                <span className={`tag ${m.source}`}>
                  {m.source === "llm" ? m.model : "规则引擎"}
                </span>
              )}
            </div>
          ))}
          {tutorBusy && <div className="bubble-row assistant"><div className="bubble dim">思考中…</div></div>}
        </section>

        <footer className="composer">
          <input
            value={tutorInput}
            onChange={(e) => setTutorInput(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && askTutor()}
            placeholder={`就「${active.title}」提问`}
            disabled={tutorBusy}
          />
          <button onClick={askTutor} disabled={tutorBusy || !tutorInput.trim()}>发送</button>
        </footer>
      </main>

      <SearchPanel open={searchOpen} onClose={() => setSearchOpen(false)} />
      <QuizPanel open={quizOpen} onClose={() => setQuizOpen(false)}
                 onQueued={() => setPending(pendingCount())} />
      {syncNote && <div className="sync-note">{syncNote}</div>}

      <FreeChat
        open={freeOpen}
        onClose={() => setFreeOpen(false)}
        onStatus={(s) => setLastSource(s.source === "llm" ? s.model : "规则引擎")}
      />
    </div>
  );
}
