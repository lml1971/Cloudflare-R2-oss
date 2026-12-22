(function () {
  const statusEl = document.getElementById("editor-status");
  const titleEl = document.getElementById("editor-title");
  const messageEl = document.getElementById("editor-message");
  const closeButton = document.getElementById("editor-close");

  const path = new URLSearchParams(location.search).get("p") || "";
  const directory = path.includes("/")
    ? path.slice(0, path.lastIndexOf("/") + 1)
    : "";
  const backUrl = directory ? `/?p=${encodeURIComponent(directory)}` : "/";
  const channel =
    "BroadcastChannel" in window ? new BroadcastChannel("flaredrive") : null;

  let editor = null;
  let hasEdited = false;
  let saved = false;

  function setStatus(text) {
    statusEl.textContent = text;
  }

  function showMessage(text) {
    messageEl.textContent = text;
    const link = document.createElement("a");
    link.href = backUrl;
    link.textContent = "返回文件库";
    messageEl.appendChild(document.createElement("br"));
    messageEl.appendChild(link);
    messageEl.hidden = false;
  }

  function fail(text) {
    setStatus("加载失败");
    showMessage(text);
  }

  function notifySaved() {
    if (saved || !channel) return;
    saved = true;
    channel.postMessage({ type: "file-saved", path });
  }

  function encodePath(key) {
    return key.split("/").map(encodeURIComponent).join("/");
  }

  function loadScript(src) {
    return new Promise((resolve, reject) => {
      const script = document.createElement("script");
      script.src = src;
      script.onload = () => resolve();
      script.onerror = () =>
        reject(new Error(`无法加载 OnlyOffice 编辑器脚本：${src}`));
      document.head.appendChild(script);
    });
  }

  function closeEditor() {
    try {
      editor?.destroyEditor();
    } catch (error) {
      console.error(error);
    }
    window.close();
    setTimeout(() => {
      if (!window.closed) location.href = backUrl;
    }, 200);
  }

  async function init() {
    if (!path) {
      fail("链接缺少文件路径，请返回文件库重新打开。");
      return;
    }

    const fileName = path.split("/").pop();
    titleEl.textContent = fileName;
    document.title = `${fileName} - 在线编辑`;

    let response;
    try {
      response = await fetch(`/api/onlyoffice/config/${encodePath(path)}`, {
        cache: "no-store",
        headers: { Accept: "application/json" },
      });
    } catch (error) {
      fail(`无法连接服务器：${error.message}`);
      return;
    }

    if (response.status === 401) {
      fail("需要登录后才能在线编辑。请刷新本页并输入账号密码后重试。");
      return;
    }
    if (response.status === 404) {
      fail("文件不存在或已被删除。");
      return;
    }
    if (!response.ok) {
      let detail = "";
      try {
        const data = await response.json();
        detail = data?.error || "";
      } catch {
        detail = await response.text().catch(() => "");
      }
      fail(detail || `加载编辑器配置失败：${response.status}`);
      return;
    }

    const data = await response.json();
    if (!data.editable) {
      setStatus("只读打开：当前账号没有该目录的写入权限");
    }

    try {
      await loadScript(data.apiUrl);
    } catch (error) {
      fail(error.message);
      return;
    }
    if (!window.DocsAPI) {
      fail("OnlyOffice 编辑器未能初始化，请检查 ONLYOFFICE_URL 是否可访问。");
      return;
    }

    try {
      editor = new DocsAPI.DocEditor("editor", {
        ...data.config,
        events: {
          onDocumentReady() {
            setStatus(
              data.editable ? "已连接，修改会自动保存到网盘" : "只读模式"
            );
          },
          onDocumentStateChange(event) {
            if (event.data) {
              hasEdited = true;
              saved = false;
              setStatus("有未保存的修改，正在自动保存...");
            } else if (hasEdited) {
              setStatus("已保存到网盘");
              notifySaved();
            }
          },
          onRequestClose() {
            closeEditor();
          },
          onError(event) {
            const description =
              event?.data?.errorDescription ||
              event?.data?.errorCode ||
              "未知错误";
            fail(`OnlyOffice 编辑器出错：${description}`);
          },
        },
      });
    } catch (error) {
      fail(`启动编辑器失败：${error.message}`);
    }
  }

  closeButton.addEventListener("click", closeEditor);
  window.addEventListener("pagehide", () => {
    if (hasEdited) notifySaved();
  });

  init();
})();
