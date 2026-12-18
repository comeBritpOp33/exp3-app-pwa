/**
 * test_offline_queue.mjs —— 离线队列的纯 Node 单测（5 项）。
 * 用内存里的 localStorage 替身跑，不依赖浏览器。
 *
 * 用法：node scripts/test_offline_queue.mjs
 */
const store = new Map();
globalThis.localStorage = {
  getItem: (k) => (store.has(k) ? store.get(k) : null),
  setItem: (k, v) => store.set(k, String(v)),
  removeItem: (k) => store.delete(k),
  clear: () => store.clear(),
};

const mod = await import("../src/offlineQueue.js");

let pass = 0;
let fail = 0;
function check(name, cond, extra = "") {
  if (cond) {
    pass += 1;
    console.log(`  [PASS] ${name}`);
  } else {
    fail += 1;
    console.log(`  [FAIL] ${name} ${extra}`);
  }
}

console.log("== 用例 1：入队一条，队列长度与角标计数 ==");
mod.clearQueue();
globalThis.localStorage.removeItem("qisi_offline_done_v1");
const r1 = mod.enqueueAnswer({ learner_id: "u_1001", node_id: "harmonic_series", index: 0, answer: 1 });
check("入队成功且非重复", r1.duplicate === false);
check("队列长度 1", mod.getQueue().length === 1);
check("pendingCount 为 1", mod.pendingCount() === 1);

console.log("== 用例 2：队列项字段完整 ==");
const item = mod.getQueue()[0];
const fields = ["client_id", "learner_id", "node_id", "index", "answer", "ts", "status", "attempts"];
check("八个字段齐全", fields.every((f) => f in item), JSON.stringify(Object.keys(item)));
check("status 为 pending", item.status === "pending");
check("client_id 以 learner_id 开头", item.client_id.startsWith("u_1001_"));

console.log("== 用例 3：按 ts 升序重放 ==");
mod.clearQueue();
mod.enqueueAnswer({ learner_id: "u_1001", node_id: "harmonic_series", index: 0, answer: 0 });
await new Promise((r) => setTimeout(r, 15));
mod.enqueueAnswer({ learner_id: "u_1001", node_id: "ratio_test", index: 0, answer: 1 });
const ordered = mod.getQueue().map((q) => q.node_id);
check("顺序为 先入先出", ordered[0] === "harmonic_series" && ordered[1] === "ratio_test", ordered.join(","));

console.log("== 用例 4：flushQueue 成功出队并写 done ==");
let calls = 0;
const fakeApi = async () => {
  calls += 1;
  return { correct: true };
};
const res = await mod.flushQueue(fakeApi);
check("成功 2 条", res.ok === 2, JSON.stringify(res));
check("队列已清空", mod.getQueue().length === 0);
check("done 列表 2 条", mod.readDone().length === 2);
check("接口被调用 2 次", calls === 2);

console.log("== 用例 5：4xx 标 failed、网络错误保留 pending ==");
mod.clearQueue();
mod.enqueueAnswer({ learner_id: "u_1001", node_id: "nope", index: 0, answer: 0 });
mod.enqueueAnswer({ learner_id: "u_1001", node_id: "ratio_test", index: 0, answer: 0 });
let n = 0;
const mixedApi = async (path, method, body) => {
  n += 1;
  if (body.node_id === "nope") {
    const e = new Error("未知知识点");
    e.status = 404;
    throw e;
  }
  const e = new Error("网络不可达");
  e.network = true;
  throw e;
};
const res2 = await mod.flushQueue(mixedApi);
const left = mod.getQueue();
check("4xx 标 failed", left.some((q) => q.node_id === "nope" && q.status === "failed"));
check("网络错误保留 pending", left.some((q) => q.node_id === "ratio_test" && q.status === "pending"));
check("failed/retry 计数正确", res2.failed === 1 && res2.retry === 1, JSON.stringify(res2));

console.log(`\n通过 ${pass} 项，失败 ${fail} 项`);
process.exit(fail ? 1 : 0);
