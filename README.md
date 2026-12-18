# 实验三　APP / PWA：安装、离线与同步

在实验一的前端基础上补三件事：Manifest + Service Worker 让应用壳可安装、可离线；
localStorage 离线答题队列；client_id 双层幂等保证重复重放不重复计分。

## 关键文件

| 文件 | 作用 |
|---|---|
| `prototype/frontend-react/public/manifest.webmanifest` | 名称/图标/start_url `/app/`/scope `/app/`/display standalone |
| `prototype/frontend-react/public/sw.js` | CACHE 版本、预缓存 5 项、导航网络优先、静态缓存优先、/api 不介入、activate 清旧缓存 |
| `prototype/frontend-react/src/pwa.js` | 注册 SW（scope './'）、controllerchange 自动刷新、beforeinstallprompt、standalone 检测 |
| `prototype/frontend-react/src/offlineQueue.js` | 队列键 `qisi_offline_answers_v1`、done 键 `qisi_offline_done_v1`、`flushQueue` 串行重放 |
| `prototype/frontend-react/src/components/QuizPanel.jsx` | 取题与提交；`catch err.network` 时入队 |
| `prototype/frontend-react/src/api.js` | 统一请求封装：区分 err.network 与 err.status |
| `prototype/frontend-react/src/App.jsx` | `syncOffline()`、online 事件、待同步角标、安装按钮、离线提示条 |
| `prototype/frontend-react/scripts/test_offline_queue.mjs` | 5 组单测（14 项断言） |
| `prototype/backend/orchestrator.py` | `submit_answer`：`_answer_lock` 内查 `_answer_dedup`，命中返回 `duplicate: true` |
| `prototype/backend/main.py` | `/api/quiz`、`/api/answer`、`/api/events/{uid}` |

## 运行

```bash
# 后端
cd prototype/backend
python -m uvicorn main:app --host 127.0.0.1 --port 8000

# 前端（改 public/sw.js 的 CACHE 版本后必须重新构建）
cd prototype/frontend-react
npm install && npm run build
cp -r dist/* ../backend/static/
# 浏览器打开 http://127.0.0.1:8000/app/
```

## 实测结论

- Service Worker 已 activated，缓存 `qisi-app-v7` 共 7 条（预缓存 5 + 运行时 JS/CSS 2）
- 断网刷新应用壳可用，顶部红色提示「无法连接后端服务」
- 断网提交入队「待同步 1 条」，恢复网络后自动同步：队列 0、done +1、事件 +1
- 同一 client_id 重放：第 1 次 duplicate=false、第 2 次 duplicate=true，掌握度不变
- 升级 CACHE v6→v7：刷新后只剩 `qisi-app-v7`
- Lighthouse 13.9.0：Performance 99 / Accessibility 100 / Best Practices 100 / SEO 100
