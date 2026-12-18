// 学科显示名（下拉选项；新增课程时在这里补一行）
export const SUBJECTS = {
  math: "高等数学",
  code: "程序设计",
  linalg: "线性代数",
  calculus: "微积分",
  mycourse: "数字媒体艺术基础",
};

/**
 * 统一请求封装：api(path, method, body)
 * 区分两类失败：
 *   - err.network = true：fetch 本身失败（断网 / 后端未启动），可重试
 *   - err.status = 4xx/5xx：服务端返回的错误，4xx 视为业务失败
 */
export const API_BASE = location.port === "8000" ? "" : "http://127.0.0.1:8000";

export async function api(path, method = "GET", body) {
  const options = { method, headers: { "Content-Type": "application/json" } };
  if (body !== undefined) options.body = JSON.stringify(body);

  let resp;
  try {
    resp = await fetch(API_BASE + path, options);
  } catch (e) {
    const err = new Error("网络不可达，请检查后端是否启动");
    err.network = true;
    throw err;
  }

  const text = await resp.text();
  let data = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = { detail: text };
  }

  if (!resp.ok) {
    const err = new Error((data && data.detail) || `HTTP ${resp.status}`);
    err.status = resp.status;
    err.data = data;
    throw err;
  }
  return data;
}
