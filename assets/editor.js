(function () {
  const XLSX_CDN =
    "https://cdnjs.cloudflare.com/ajax/libs/xlsx/0.18.5/xlsx.full.min.js";
  const MARKED_CDN =
    "https://cdnjs.cloudflare.com/ajax/libs/marked/4.3.0/marked.min.js";
  const MAX_ROWS = 500;
  const MAX_COLS = 50;

  const TEXT_CONTENT_TYPES = {
    txt: "text/plain; charset=utf-8",
    text: "text/plain; charset=utf-8",
    md: "text/markdown; charset=utf-8",
    markdown: "text/markdown; charset=utf-8",
    csv: "text/csv; charset=utf-8",
    tsv: "text/tab-separated-values; charset=utf-8",
    json: "application/json; charset=utf-8",
    xml: "application/xml; charset=utf-8",
    html: "text/html; charset=utf-8",
    htm: "text/html; charset=utf-8",
    css: "text/css; charset=utf-8",
    js: "text/javascript; charset=utf-8",
    mjs: "text/javascript; charset=utf-8",
    cjs: "text/javascript; charset=utf-8",
    ts: "text/plain; charset=utf-8",
    jsx: "text/plain; charset=utf-8",
    tsx: "text/plain; charset=utf-8",
    vue: "text/plain; charset=utf-8",
    yml: "text/yaml; charset=utf-8",
    yaml: "text/yaml; charset=utf-8",
    ini: "text/plain; charset=utf-8",
    conf: "text/plain; charset=utf-8",
    log: "text/plain; charset=utf-8",
    sql: "text/plain; charset=utf-8",
    py: "text/x-python; charset=utf-8",
    java: "text/plain; charset=utf-8",
    c: "text/plain; charset=utf-8",
    cpp: "text/plain; charset=utf-8",
    h: "text/plain; charset=utf-8",
    hpp: "text/plain; charset=utf-8",
    go: "text/plain; charset=utf-8",
    rs: "text/plain; charset=utf-8",
    php: "text/plain; charset=utf-8",
    rb: "text/plain; charset=utf-8",
    sh: "text/x-shellscript; charset=utf-8",
    bash: "text/x-shellscript; charset=utf-8",
    bat: "text/plain; charset=utf-8",
    cmd: "text/plain; charset=utf-8",
    ps1: "text/plain; charset=utf-8",
  };

  const SHEET_CONTENT_TYPES = {
    xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    xlsm: "application/vnd.ms-excel.sheet.macroEnabled.12",
    xls: "application/vnd.ms-excel",
  };

  const SHEET_EXTENSIONS = new Set(Object.keys(SHEET_CONTENT_TYPES));
  const TEXT_EXTENSIONS = new Set(Object.keys(TEXT_CONTENT_TYPES));
  const MARKDOWN_EXTENSIONS = new Set(["md", "markdown"]);

  const params = new URLSearchParams(location.search);
  const path = params.get("p") || "";
  const fileName = path.split("/").pop() || "";
  const extension = fileName.includes(".")
    ? fileName.split(".").pop().toLowerCase()
    : "";
  const directory = path.includes("/")
    ? path.slice(0, path.lastIndexOf("/") + 1)
    : "";
  const backUrl = directory ? `/?p=${encodeURIComponent(directory)}` : "/";
  const channel =
    "BroadcastChannel" in window ? new BroadcastChannel("flaredrive") : null;

  const els = {
    title: document.getElementById("editor-title"),
    status: document.getElementById("editor-status"),
    textEditor: document.getElementById("text-editor"),
    textarea: document.getElementById("textarea"),
    preview: document.getElementById("preview"),
    previewFrame: document.getElementById("preview-frame"),
    previewButton: document.getElementById("preview-button"),
    sheetEditor: document.getElementById("sheet-editor"),
    sheetTabs: document.getElementById("sheet-tabs"),
    sheetScroll: document.getElementById("sheet-scroll"),
    message: document.getElementById("message"),
    saveButton: document.getElementById("save-button"),
    closeButton: document.getElementById("close-button"),
  };

  const loadedScripts = new Set();
  const sheetOriginals = new Map();

  let mode = "";
  let workbook = null;
  let activeSheet = 0;
  let currentTable = null;
  let dirty = false;
  let saving = false;
  let previewVisible = false;
  let lastContentType = "";

  function encodePath(key) {
    return key.split("/").map(encodeURIComponent).join("/");
  }

  function rawUrl() {
    return `/raw/${encodePath(path)}?v=${Date.now()}`;
  }

  function setStatus(text, isError = false) {
    els.status.textContent = text;
    els.status.classList.toggle("error", isError);
  }

  function updateTitle() {
    document.title = `${dirty ? "*" : ""}${fileName || "在线编辑"} - 在线编辑`;
  }

  function showMessage(text, download = false) {
    els.message.replaceChildren();
    const description = document.createElement("div");
    description.textContent = text;
    els.message.appendChild(description);

    if (download && path) {
      const downloadLink = document.createElement("a");
      downloadLink.href = `/raw/${encodePath(path)}`;
      downloadLink.download = fileName;
      downloadLink.textContent = "下载文件";
      els.message.appendChild(downloadLink);
    }

    const backLink = document.createElement("a");
    backLink.href = backUrl;
    backLink.textContent = "返回文件库";
    els.message.appendChild(backLink);
    els.message.hidden = false;
  }

  function fail(text) {
    setStatus(text, true);
    showMessage(text);
  }

  function markDirty() {
    dirty = true;
    updateTitle();
  }

  function loadScript(src) {
    if (loadedScripts.has(src)) return Promise.resolve();
    return new Promise((resolve, reject) => {
      const script = document.createElement("script");
      script.src = src;
      script.onload = () => {
        loadedScripts.add(src);
        resolve();
      };
      script.onerror = () =>
        reject(new Error(`组件加载失败，请检查网络：${src}`));
      document.head.appendChild(script);
    });
  }

  function getOriginals(name) {
    if (!sheetOriginals.has(name)) sheetOriginals.set(name, new Map());
    return sheetOriginals.get(name);
  }

  async function loadText() {
    setStatus("正在读取文件...");
    try {
      const response = await fetch(rawUrl(), { cache: "no-store" });
      if (!response.ok) {
        throw new Error(
          response.status === 404
            ? "文件不存在或已被删除"
            : `读取文件失败：HTTP ${response.status}`
        );
      }
      lastContentType = response.headers.get("content-type") || "";
      els.textarea.value = await response.text();
      setStatus(`已加载 · ${els.textarea.value.length} 字符`);
    } catch (error) {
      fail(error.message);
    }
  }

  async function loadSheet() {
    setStatus("正在加载表格组件...");
    try {
      await loadScript(XLSX_CDN);
      setStatus("正在读取表格...");
      const response = await fetch(rawUrl(), { cache: "no-store" });
      if (!response.ok) {
        throw new Error(
          response.status === 404
            ? "文件不存在或已被删除"
            : `读取表格失败：HTTP ${response.status}`
        );
      }
      const data = await response.arrayBuffer();
      workbook = XLSX.read(data, { type: "array" });
      if (!workbook.SheetNames.length) throw new Error("表格中没有工作表");
      renderTabs();
      renderSheet(0);
    } catch (error) {
      fail(error.message);
    }
  }

  function renderTabs() {
    els.sheetTabs.replaceChildren();
    workbook.SheetNames.forEach((name, index) => {
      const button = document.createElement("button");
      button.type = "button";
      button.textContent = name;
      if (index === activeSheet) button.classList.add("active");
      button.addEventListener("click", () => switchSheet(index));
      els.sheetTabs.appendChild(button);
    });
  }

  function switchSheet(index) {
    if (index === activeSheet) return;
    applyDomEdits();
    renderTabs();
    renderSheet(index);
  }

  function renderSheet(index) {
    activeSheet = index;
    const name = workbook.SheetNames[index];
    const sheet = workbook.Sheets[name];
    if (!sheet["!ref"]) sheet["!ref"] = "A1";
    const range = XLSX.utils.decode_range(sheet["!ref"]);
    const rowCount = Math.min(range.e.r + 1, MAX_ROWS);
    const colCount = Math.min(range.e.c + 1, MAX_COLS);
    const originals = getOriginals(name);

    const table = document.createElement("table");
    table.className = "sheet";

    const thead = document.createElement("thead");
    const headRow = document.createElement("tr");
    const corner = document.createElement("th");
    corner.className = "corner";
    headRow.appendChild(corner);
    for (let column = 0; column < colCount; column++) {
      const th = document.createElement("th");
      th.textContent = XLSX.utils.encode_col(column);
      headRow.appendChild(th);
    }
    thead.appendChild(headRow);
    table.appendChild(thead);

    const tbody = document.createElement("tbody");
    for (let row = 0; row < rowCount; row++) {
      const tr = document.createElement("tr");
      const rowHeader = document.createElement("th");
      rowHeader.className = "row-number";
      rowHeader.textContent = String(row + 1);
      tr.appendChild(rowHeader);

      for (let column = 0; column < colCount; column++) {
        const td = document.createElement("td");
        td.contentEditable = "true";
        td.spellcheck = false;
        td.dataset.r = String(row);
        td.dataset.c = String(column);

        const address = XLSX.utils.encode_cell({ r: row, c: column });
        const cell = sheet[address];
        const text = cell ? XLSX.utils.format_cell(cell) : "";
        td.textContent = text;
        originals.set(address, text);
        tr.appendChild(td);
      }
      tbody.appendChild(tr);
    }
    table.appendChild(tbody);

    table.addEventListener("input", markDirty);
    table.addEventListener("keydown", onCellKeydown);
    table.addEventListener("paste", onCellPaste);
    currentTable = table;
    els.sheetScroll.replaceChildren(table);

    const limited =
      range.e.r + 1 > MAX_ROWS || range.e.c + 1 > MAX_COLS;
    setStatus(
      limited
        ? `已加载 ${workbook.SheetNames.length} 个工作表，仅显示前 ${MAX_ROWS} 行 / ${MAX_COLS} 列`
        : `已加载 ${workbook.SheetNames.length} 个工作表，编辑后点击保存`
    );
  }

  function onCellKeydown(event) {
    if (event.key !== "Enter" || event.shiftKey) return;
    const td = event.target.closest?.("td[data-r]");
    if (!td) return;
    event.preventDefault();
    const next = currentTable?.querySelector(
      `td[data-r="${Number(td.dataset.r) + 1}"][data-c="${td.dataset.c}"]`
    );
    if (next) next.focus();
  }

  function onCellPaste(event) {
    const td = event.target.closest?.("td[data-r]");
    if (!td) return;
    const text = event.clipboardData?.getData("text/plain");
    if (typeof text !== "string") return;
    event.preventDefault();
    document.execCommand("insertText", false, text.replace(/\r?\n/g, " "));
  }

  function applyDomEdits() {
    if (!workbook || !currentTable) return false;
    const name = workbook.SheetNames[activeSheet];
    const sheet = workbook.Sheets[name];
    const originals = getOriginals(name);
    let changed = false;

    currentTable.querySelectorAll("td[data-r]").forEach((td) => {
      const row = Number(td.dataset.r);
      const column = Number(td.dataset.c);
      const address = XLSX.utils.encode_cell({ r: row, c: column });
      const value = td.textContent ?? "";
      const previous = originals.has(address) ? originals.get(address) : "";
      if (value === previous) return;

      changed = true;
      if (value === "") {
        delete sheet[address];
      } else {
        const trimmed = value.trim();
        const isNumber = /^-?(0|[1-9]\d*)(\.\d+)?$/.test(trimmed);
        const cell = sheet[address];
        if (isNumber) {
          if (cell) {
            cell.t = "n";
            cell.v = Number(trimmed);
            delete cell.f;
            delete cell.w;
          } else {
            sheet[address] = { t: "n", v: Number(trimmed) };
          }
        } else if (cell) {
          cell.t = "s";
          cell.v = value;
          delete cell.f;
          delete cell.w;
        } else {
          sheet[address] = { t: "s", v: value };
        }
      }
      originals.set(address, value);
    });

    return changed;
  }

  function buildWorkbook() {
    applyDomEdits();
    const bookType =
      extension === "xls" ? "xls" : extension === "xlsm" ? "xlsm" : "xlsx";
    return XLSX.write(workbook, { bookType, type: "array" });
  }

  async function saveFile() {
    if (!mode || saving) return;
    saving = true;
    els.saveButton.disabled = true;
    setStatus("正在保存...");

    try {
      let body;
      let contentType;
      if (mode === "sheet") {
        body = buildWorkbook();
        contentType = SHEET_CONTENT_TYPES[extension];
      } else {
        body = els.textarea.value;
        contentType =
          TEXT_CONTENT_TYPES[extension] ||
          (lastContentType.startsWith("text/")
            ? lastContentType
            : "text/plain; charset=utf-8");
      }

      const response = await fetch(`/api/write/items/${encodePath(path)}`, {
        method: "PUT",
        headers: { "Content-Type": contentType },
        body,
      });

      if (!response.ok) {
        throw new Error(
          response.status === 401
            ? "需要登录并拥有该目录的写权限"
            : `保存失败：HTTP ${response.status}`
        );
      }

      dirty = false;
      updateTitle();
      setStatus("已保存到网盘");
      if (channel) channel.postMessage({ type: "file-saved", path });
    } catch (error) {
      setStatus(error.message, true);
    } finally {
      saving = false;
      els.saveButton.disabled = false;
    }
  }

  function escapeHtml(value) {
    return value
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;");
  }

  function buildPreviewDocument(html) {
    return `<!DOCTYPE html><html lang="zh-CN"><head><meta charset="utf-8">
<style>
body{margin:0;padding:24px 32px;font-family:-apple-system,BlinkMacSystemFont,"Segoe UI","Liberation Sans",sans-serif;line-height:1.7;color:#222;word-wrap:break-word}
h1,h2{border-bottom:1px solid #eee;padding-bottom:.3em}
code{background:#f5f5f5;padding:2px 4px;border-radius:4px;font-family:ui-monospace,Menlo,Consolas,monospace;font-size:.9em}
pre{background:#f6f8fa;padding:12px;border-radius:6px;overflow:auto}
pre code{background:none;padding:0}
table{border-collapse:collapse}
th,td{border:1px solid #ddd;padding:6px 10px}
blockquote{margin:0;padding-left:12px;border-left:4px solid #eee;color:#666}
img{max-width:100%}
</style></head><body>${html}</body></html>`;
  }

  async function togglePreview() {
    if (mode !== "text") return;
    if (!previewVisible) {
      try {
        await loadScript(MARKED_CDN);
      } catch (error) {
        setStatus(error.message, true);
        return;
      }
      const html = window.marked
        ? window.marked.parse(els.textarea.value)
        : escapeHtml(els.textarea.value).replace(/\n/g, "<br>");
      els.previewFrame.srcdoc = buildPreviewDocument(html);
      els.textEditor.hidden = true;
      els.preview.hidden = false;
      previewVisible = true;
      els.previewButton.textContent = "编辑";
    } else {
      els.preview.hidden = true;
      els.textEditor.hidden = false;
      previewVisible = false;
      els.previewButton.textContent = "预览";
    }
  }

  function closeEditor() {
    if (dirty && !window.confirm("有未保存的修改，确定关闭吗？")) return;
    window.close();
    setTimeout(() => {
      if (!window.closed) location.href = backUrl;
    }, 200);
  }

  function bindEvents() {
    els.saveButton.addEventListener("click", saveFile);
    els.closeButton.addEventListener("click", closeEditor);
    els.previewButton.addEventListener("click", togglePreview);

    els.textarea.addEventListener("input", () => {
      markDirty();
      setStatus(`共 ${els.textarea.value.length} 字符`);
    });

    document.addEventListener("keydown", (event) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "s") {
        event.preventDefault();
        saveFile();
      }
    });

    window.addEventListener("beforeunload", (event) => {
      if (!dirty) return;
      event.preventDefault();
      event.returnValue = "";
    });
  }

  async function init() {
    bindEvents();
    if (!path) {
      fail("链接缺少文件路径，请返回文件库重新打开。");
      return;
    }

    els.title.textContent = fileName || path;
    updateTitle();

    if (SHEET_EXTENSIONS.has(extension)) {
      mode = "sheet";
      els.sheetEditor.hidden = false;
      await loadSheet();
      return;
    }

    if (TEXT_EXTENSIONS.has(extension)) {
      mode = "text";
      els.textEditor.hidden = false;
      els.previewButton.hidden = !MARKDOWN_EXTENSIONS.has(extension);
      await loadText();
      return;
    }

    fail("该文件类型暂不支持在线编辑，请下载后使用本地软件打开。", true);
  }

  init();
})();
