import React, { useEffect, useState } from "react";
import { api } from "../api.js";
import { enqueueAnswer } from "../offlineQueue.js";

/**
 * QuizPanel —— 选知识点 → 取题 → 提交作答。
 * 断网时 api() 抛 err.network，此处捕获并入队，提示「已离线保存，联网后自动同步」。
 */
export default function QuizPanel({ open, onClose, onQueued }) {
  const [nodes, setNodes] = useState([]);
  const [nodeId, setNodeId] = useState("");
  const [quiz, setQuiz] = useState(null);
  const [chosen, setChosen] = useState(null);
  const [result, setResult] = useState(null);
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!open) return;
    api("/api/rag/stats")
      .then(() => api("/api/kg/u_1001"))
      .then((kg) => {
        const list = (kg.nodes || []).slice(0, 10);
        setNodes(list);
        if (!nodeId && list.length) setNodeId(list[0].id);
      })
      .catch((e) => setMessage(e.message));
  }, [open]);

  if (!open) return null;

  async function loadQuiz() {
    if (!nodeId) return;
    setLoading(true);
    setMessage("");
    setResult(null);
    setChosen(null);
    try {
      const data = await api("/api/quiz", "POST", { node_id: nodeId, index: 0 });
      setQuiz(data);
    } catch (e) {
      setMessage(e.message);
    } finally {
      setLoading(false);
    }
  }

  async function submit() {
    if (!quiz || chosen === null) return;
    setLoading(true);
    try {
      const data = await api("/api/answer", "POST", {
        learner_id: "u_1001",
        node_id: quiz.node_id,
        index: quiz.index,
        answer: chosen,
      });
      setResult(data);
      setMessage(data.correct ? "回答正确" : `回答错误，正确答案是 ${data.answer_index}`);
    } catch (e) {
      if (e.network) {
        const q = enqueueAnswer({
          learner_id: "u_1001",
          node_id: quiz.node_id,
          index: quiz.index,
          answer: chosen,
        });
        setMessage(`已离线保存，联网后自动同步（${q.client_id}）`);
        onQueued?.();
      } else {
        setMessage(e.message);
      }
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="fc-mask" onClick={onClose}>
      <div className="sp-panel" onClick={(ev) => ev.stopPropagation()} style={{ height: "560px" }}>
        <header className="fc-head">
          <div>
            <strong>答题</strong>
            <span className="fc-sub">断网时提交会进入本地队列</span>
          </div>
          <button className="fc-close" onClick={onClose}>×</button>
        </header>

        <div className="sp-controls">
          <label>
            知识点
            <select aria-label="知识点" value={nodeId} onChange={(e) => setNodeId(e.target.value)}>
              {nodes.map((n) => (
                <option key={n.id} value={n.id}>{n.name}</option>
              ))}
            </select>
          </label>
          <button className="ghost" onClick={loadQuiz} disabled={loading}>取题</button>
        </div>

        <div className="sp-body">
          {message && <div className="fc-note">{message}</div>}
          {quiz && (
            <div className="quiz-card">
              <p className="quiz-q"><strong>{quiz.node_name}</strong>　{quiz.q}</p>
              <div className="quiz-opts">
                {quiz.options.map((label, i) => (
                  <label key={i} className={`quiz-opt ${chosen === i ? "on" : ""}`}>
                    <input type="radio" name="quiz-opt" checked={chosen === i}
                           onChange={() => setChosen(i)} />
                    {String.fromCharCode(65 + i)}. {label}
                  </label>
                ))}
              </div>
              <button className="ghost" onClick={submit} disabled={loading || chosen === null}>
                提交
              </button>
              {result && (
                <p className="quiz-explain">解析：{result.explain}</p>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
