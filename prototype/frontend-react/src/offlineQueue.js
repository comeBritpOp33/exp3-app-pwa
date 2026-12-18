/**
 * offlineQueue.js —— 离线答题队列（localStorage）
 *
 * 队列键 qisi_offline_answers_v1：数组，按 ts 升序
 * 去重键 qisi_offline_done_v1  ：成功同步过的 client_id（保留最近 200 条）
 */
const QUEUE_KEY = "qisi_offline_answers_v1";
const DONE_KEY = "qisi_offline_done_v1";
const MAX_DONE = 200;

function read(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

function write(key, value) {
  localStorage.setItem(key, JSON.stringify(value));
}

export function getQueue() {
  return read(QUEUE_KEY, []).sort((a, b) => a.ts - b.ts);
}

export function pendingCount() {
  return getQueue().filter((q) => q.status === "pending").length;
}

export function doneCount() {
  return read(DONE_KEY, []).length;
}

export function newClientId(learnerId) {
  const rand = Math.random().toString(36).slice(2, 8);
  return `${learnerId}_${Date.now()}_${rand}`;
}

export function enqueueAnswer({ learner_id, node_id, index, answer }) {
  const queue = getQueue();
  const done = read(DONE_KEY, []);
  const client_id = newClientId(learner_id);
  if (done.includes(client_id)) return { client_id, duplicate: true };
  queue.push({
    client_id,
    learner_id,
    node_id,
    index,
    answer,
    ts: Date.now(),
    status: "pending",
    attempts: 0,
  });
  write(QUEUE_KEY, queue);
  return { client_id, duplicate: false };
}

/** 按 ts 升序串行重放；2xx 出队并记 done，4xx 标 failed，网络/5xx 保留 pending。 */
export async function flushQueue(apiFn) {
  const queue = getQueue();
  const done = read(DONE_KEY, []);
  const results = { ok: 0, failed: 0, retry: 0 };
  const remaining = [];

  for (const item of queue) {
    if (item.status === "failed") {
      remaining.push(item);
      results.failed += 1;
      continue;
    }
    try {
      await apiFn("/api/answer", "POST", {
        learner_id: item.learner_id,
        node_id: item.node_id,
        index: item.index,
        answer: item.answer,
        client_id: item.client_id,
      });
      done.push(item.client_id);
      results.ok += 1;
    } catch (err) {
      const status = err && err.status;
      if (status >= 400 && status < 500 && status !== 429) {
        remaining.push({ ...item, status: "failed", attempts: item.attempts + 1, error: err.message });
        results.failed += 1;
      } else {
        remaining.push({ ...item, attempts: item.attempts + 1 });
        results.retry += 1;
      }
    }
  }

  write(QUEUE_KEY, remaining);
  write(DONE_KEY, done.slice(-MAX_DONE));
  return results;
}

export function clearQueue() {
  write(QUEUE_KEY, []);
}

export function readDone() {
  return read(DONE_KEY, []);
}
