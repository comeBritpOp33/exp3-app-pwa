import { useEffect, useState } from "react";

/** PWA：注册 Service Worker、捕获安装提示、监听更新与独立窗口。 */
export function usePwa() {
  const [installEvent, setInstallEvent] = useState(null);
  const [standalone, setStandalone] = useState(false);
  const [updateReady, setUpdateReady] = useState(false);

  useEffect(() => {
    setStandalone(
      window.matchMedia("(display-mode: standalone)").matches ||
        window.navigator.standalone === true
    );

    if ("serviceWorker" in navigator) {
      const onController = () => {
        setUpdateReady(true);
        // 新 SW 接管后刷新一次，让新版本生效
        window.location.reload();
      };
      navigator.serviceWorker.addEventListener("controllerchange", onController);
      navigator.serviceWorker
        .register("./sw.js", { scope: "./" })
        .then((reg) => {
          if (reg.waiting) reg.waiting.postMessage({ type: "SKIP_WAITING" });
        })
        .catch((err) => console.warn("SW 注册失败", err));
      return () => navigator.serviceWorker.removeEventListener("controllerchange", onController);
    }
  }, []);

  useEffect(() => {
    const onPrompt = (e) => {
      e.preventDefault();
      setInstallEvent(e);
    };
    window.addEventListener("beforeinstallprompt", onPrompt);
    return () => window.removeEventListener("beforeinstallprompt", onPrompt);
  }, []);

  async function install() {
    if (!installEvent) return;
    installEvent.prompt();
    await installEvent.userChoice;
    setInstallEvent(null);
  }

  return { installEvent, install, standalone, updateReady };
}
