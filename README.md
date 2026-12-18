# 实验三　APP / PWA：安装、离线与同步

在实验一的前端基础上补三件事：Manifest + Service Worker 让应用壳可安装、可离线；
localStorage 离线答题队列；client_id 双层幂等保证重复重放不重复计分。
选做部分补了 Flutter 原生 Android 应用（MethodChannel 本地通知 + 触觉反馈）。

## 关键文件（Web / PWA）

| 文件 | 作用 |
|---|---|
| `prototype/frontend-react/public/manifest.webmanifest` | 名称/图标/`start_url` `/app/`/`scope` `/app/`/display standalone |
| `prototype/frontend-react/public/sw.js` | CACHE 版本、预缓存 5 项、导航网络优先、静态缓存优先、/api 不介入、activate 清旧缓存 |
| `prototype/frontend-react/src/pwa.js` | 注册 SW（scope './'）、controllerchange 自动刷新、beforeinstallprompt |
| `prototype/frontend-react/src/offlineQueue.js` | 队列键 `qisi_offline_answers_v1`、done 键 `qisi_offline_done_v1`、`flushQueue` 串行重放 |
| `prototype/frontend-react/src/components/QuizPanel.jsx` | 取题与提交；`catch err.network` 时入队 |
| `prototype/frontend-react/src/App.jsx` | `syncOffline()`、online 事件、待同步角标、安装按钮、离线提示条 |
| `prototype/frontend-react/scripts/test_offline_queue.mjs` | 5 组单测（14 项断言） |
| `prototype/backend/orchestrator.py` | `submit_answer`：`_answer_lock` 内查 `_answer_dedup`，命中返回 `duplicate: true` |
| `prototype/backend/main.py` | `/api/quiz`、`/api/answer`、`/api/events/{uid}`、`/api/report/{uid}` |

## 选做：Flutter 原生版

| 文件 | 作用 |
|---|---|
| `prototype/flutter_app/lib/main.dart` | 知识点选择、取题、提交、待同步角标、online 同步 |
| `prototype/flutter_app/lib/offline_queue.dart` | SharedPreferences 队列（键名与 Web 版一致） |
| `prototype/flutter_app/lib/api.dart` | `API_BASE` 由 `--dart-define` 注入 |
| `prototype/flutter_app/lib/native.dart` | MethodChannel `qisi/native` 封装 |
| `prototype/flutter_app/android/.../MainActivity.kt` | 原生通知（NotificationManager）与振动（Vibrator） |

构建：

```bash
cd prototype/flutter_app
flutter pub get
flutter build apk --release --dart-define=API_BASE=http://10.0.2.2:8000
# 产物 build/app/outputs/flutter-apk/app-release.apk（19.9 MB）
```

## 运行（Web）

```bash
cd prototype/backend && python -m uvicorn main:app --host 127.0.0.1 --port 8000
cd prototype/frontend-react && npm install && npm run build && cp -r dist/* ../backend/static/
# 浏览器打开 http://127.0.0.1:8000/app/
```

## 实测结论

- Service Worker 已 activated，缓存 `qisi-app-v7` 共 7 条（预缓存 5 + 运行时 JS/CSS 2）
- 断网刷新应用壳可用，顶部红色提示「无法连接后端服务」
- 断网提交入队「待同步 1 条」，恢复网络后自动同步：队列 0、done +1、`/api/report` 计数 +1
- 同一 client_id 重放：第 1 次 duplicate=false、第 2 次 duplicate=true，掌握度不变
- 升级 CACHE v6→v7：刷新后只剩 `qisi-app-v7`
- Lighthouse 13.9.0：Performance 99 / Accessibility 100 / Best Practices 100 / SEO 100
- Flutter：APK 构建成功（19.9 MB，com.qisi.qisi_app 1.0.0，minSdk 21）；
  本机无真机且模拟器无法启动，未完成设备安装与原生能力演示
