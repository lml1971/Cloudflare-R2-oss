<template>
  <div class="main" @dragenter.prevent @dragover.prevent @drop.prevent="onDrop">
    <progress
      v-if="uploadProgress !== null"
      :value="uploadProgress"
      max="100"
    ></progress>
    <UploadPopup
      v-model="showUploadPopup"
      @upload="onUploadClicked"
      @createFolder="createFolder"
    ></UploadPopup>
    <button class="upload-button circle" @click="showUploadPopup = true">
      <img
        style="filter: invert(100%)"
        src="https://cdnjs.cloudflare.com/ajax/libs/material-design-icons/4.0.0/png/file/upload_file/materialicons/36dp/2x/baseline_upload_file_black_36dp.png"
        alt="Upload"
        width="36"
        height="36"
        @contextmenu.prevent
      />
    </button>
    <div class="app-bar">
      <input type="search" v-model="search" aria-label="Search" />
      <div class="menu-button">
        <button class="circle" @click="openMenu">
          <svg
            xmlns="http://www.w3.org/2000/svg"
            viewBox="0 0 448 512"
            width="24"
            height="24"
            title="Menu"
            style="display: block; margin: 4px"
          >
            <!--! Font Awesome Pro 6.2.1 by @fontawesome - https://fontawesome.com License - https://fontawesome.com/license (Commercial License) Copyright 2022 Fonticons, Inc. -->
            <path
              d="M120 256c0 30.9-25.1 56-56 56s-56-25.1-56-56s25.1-56 56-56s56 25.1 56 56zm160 0c0 30.9-25.1 56-56 56s-56-25.1-56-56s25.1-56 56-56s56 25.1 56 56zm104 56c-30.9 0-56-25.1-56-56s25.1-56 56-56s56 25.1 56 56s-25.1 56-56 56z"
            />
          </svg>
        </button>
        <Menu
          v-model="showMenu"
          :items="menuItems"
          @click="onMenuClick"
        />
      </div>
    </div>
    <ul class="file-list">
      <li v-if="cwd !== ''">
        <div
          tabindex="0"
          class="file-item"
          @click="cwd = cwd.replace(/[^\/]+\/$/, '')"
          @contextmenu.prevent
        >
          <div class="file-icon">
            <img
              src="https://cdnjs.cloudflare.com/ajax/libs/material-design-icons/4.0.0/png/file/folder/materialicons/36dp/2x/baseline_folder_black_36dp.png"
              width="36"
              height="36"
              alt="Folder"
            />
          </div>
          <span class="file-name">..</span>
        </div>
      </li>
      <li v-for="folder in filteredFolders" :key="folder">
        <div
          tabindex="0"
          class="file-item"
          @click="cwd = folder"
          @contextmenu.prevent="
            showContextMenu = true;
            focusedItem = folder;
          "
        >
          <div class="file-icon">
            <img
              src="https://cdnjs.cloudflare.com/ajax/libs/material-design-icons/4.0.0/png/file/folder/materialicons/36dp/2x/baseline_folder_black_36dp.png"
              width="36"
              height="36"
              alt="Folder"
            />
          </div>
          <span
            class="file-name"
            v-text="folder.match(/.*?([^/]*)\/?$/)[1]"
          ></span>
          <div style="margin-right: 10px;margin-left: auto;"
            @click.stop="
              showContextMenu = true;
              focusedItem = folder;
            "
            >
              <svg viewBox="0 0 24 24" style="height: 30px; width: 30px;"><path fill="currentColor" d="M10.5,12A1.5,1.5 0 0,1 12,10.5A1.5,1.5 0 0,1 13.5,12A1.5,1.5 0 0,1 12,13.5A1.5,1.5 0 0,1 10.5,12M10.5,16.5A1.5,1.5 0 0,1 12,15A1.5,1.5 0 0,1 13.5,16.5A1.5,1.5 0 0,1 12,18A1.5,1.5 0 0,1 10.5,16.5M10.5,7.5A1.5,1.5 0 0,1 12,6A1.5,1.5 0 0,1 13.5,7.5A1.5,1.5 0 0,1 12,9A1.5,1.5 0 0,1 10.5,7.5M12,2A10,10 0 0,1 22,12A10,10 0 0,1 12,22A10,10 0 0,1 2,12A10,10 0 0,1 12,2M12,4A8,8 0 0,0 4,12A8,8 0 0,0 12,20A8,8 0 0,0 20,12A8,8 0 0,0 12,4Z"></path></svg>
          </div>
        </div>
      </li>
      <li v-for="file in filteredFiles" :key="file.key">
        <div
          @click="preview(`/raw/${file.key}`)"
          @contextmenu.prevent="
            showContextMenu = true;
            focusedItem = file;
          "
        >
          <div class="file-item">
            <MimeIcon
              :content-type="file.httpMetadata.contentType"
              :thumbnail="
                file.customMetadata.thumbnail
                  ? `/raw/_$flaredrive$/thumbnails/${file.customMetadata.thumbnail}.png`
                  : null
              "
            />
            <div>
              <div class="file-name" v-text="file.key.split('/').pop()"></div>
              <div class="file-attr">
                <span v-text="new Date(file.uploaded).toLocaleString()"></span>
                <span v-text="formatSize(file.size)"></span>
              </div>
            </div>
            <div style="margin-right: 10px;margin-left: auto;"
            @click.stop="
              showContextMenu = true;
              focusedItem = file;
            "
            >
              <svg viewBox="0 0 24 24" style="height: 30px; width: 30px;"><path fill="currentColor" d="M10.5,12A1.5,1.5 0 0,1 12,10.5A1.5,1.5 0 0,1 13.5,12A1.5,1.5 0 0,1 12,13.5A1.5,1.5 0 0,1 10.5,12M10.5,16.5A1.5,1.5 0 0,1 12,15A1.5,1.5 0 0,1 13.5,16.5A1.5,1.5 0 0,1 12,18A1.5,1.5 0 0,1 10.5,16.5M10.5,7.5A1.5,1.5 0 0,1 12,6A1.5,1.5 0 0,1 13.5,7.5A1.5,1.5 0 0,1 12,9A1.5,1.5 0 0,1 10.5,7.5M12,2A10,10 0 0,1 22,12A10,10 0 0,1 12,22A10,10 0 0,1 2,12A10,10 0 0,1 12,2M12,4A8,8 0 0,0 4,12A8,8 0 0,0 12,20A8,8 0 0,0 20,12A8,8 0 0,0 12,4Z"></path></svg>
            </div>
          </div>
        </div>
      </li>
    </ul>
    <div v-if="loading" style="margin-top: 12px; text-align: center">
      <span>加载中...</span>
    </div>
    <div
      v-else-if="authRequired"
      style="margin-top: 12px; text-align: center"
    >
      <span>需要用户名和密码才能查看根目录；文件及文件夹直链仍可免登录访问。</span>
    </div>
    <div
      v-else-if="!filteredFiles.length && !filteredFolders.length"
      style="margin-top: 12px; text-align: center"
    >
      <span>没有文件</span>
    </div>
    <Dialog v-model="showContextMenu">
      <div
        v-text="focusedItem.key || focusedItem"
        class="contextmenu-filename"
        @click.stop.prevent
      ></div>
      <ul v-if="typeof focusedItem === 'string'" class="contextmenu-list">
        <li>
          <button @click="copyLink(`/?p=${encodeURIComponent(focusedItem)}`)">
            <span>复制链接</span>
          </button>
        </li>
        <li>
          <button @click="moveFile(focusedItem + '_$folder$')">
            <span>移动</span>
          </button>
        </li>
        <li>
          <button
            style="color: red"
            @click="removeFile(focusedItem + '_$folder$')"
          >
            <span>删除</span>
          </button>
        </li>
      </ul>
      <ul v-else class="contextmenu-list">
        <li v-if="canEditOnline(focusedItem.key)">
          <button @click="editOnline(focusedItem.key)">
            <span>在线编辑</span>
          </button>
        </li>
        <li>
          <button @click="renameFile(focusedItem.key)">
            <span>重命名</span>
          </button>
        </li>
        <li>
          <a :href="`/raw/${focusedItem.key}`" target="_blank" download>
            <span>下载</span>
          </a>
        </li>
        <li>
          <button @click="clipboard = focusedItem.key">
            <span>复制</span>
          </button>
        </li>
        <li>
          <button @click="moveFile(focusedItem.key)">
            <span>移动</span>
          </button>
        </li>
        <li>
          <button @click="copyLink(`/raw/${focusedItem.key}`)">
            <span>复制链接</span>
          </button>
        </li>
        <li>
          <button style="color: red" @click="removeFile(focusedItem.key)">
            <span>删除</span>
          </button>
        </li>
      </ul>
    </Dialog>
    <Dialog
      :model-value="uploadConflict !== null"
      @update:model-value="onUploadConflictVisibility"
    >
      <div
        v-if="uploadConflict"
        class="upload-conflict-dialog"
        @click.stop
      >
        <div class="contextmenu-filename">同名文件已存在</div>
        <div class="upload-conflict-name" v-text="uploadConflict.name"></div>
        <ul class="contextmenu-list">
          <li>
            <button @click="resolveUploadConflict('keep')">
              保留两者（自动改名）
            </button>
          </li>
          <li>
            <button @click="resolveUploadConflict('overwrite')">
              覆盖原文件
            </button>
          </li>
          <li>
            <button @click="resolveUploadConflict('cancel')">取消上传</button>
          </li>
        </ul>
      </div>
    </Dialog>
    <Dialog v-model="showUsers" @update:model-value="onUsersVisibility">
      <div class="users-dialog" @click.stop>
        <div class="contextmenu-filename">账号管理</div>
        <div class="users-body">
          <ul v-if="users.length" class="contextmenu-list users-list">
            <li v-for="user in users" :key="user.username" class="user-row">
              <div class="user-info">
                <span class="file-name" v-text="user.username"></span>
                <span
                  class="user-permissions"
                  v-text="user.permissions || '未授权目录（只读）'"
                ></span>
              </div>
              <button type="button" @click="editUser(user)">修改</button>
              <button
                type="button"
                class="user-delete"
                @click="deleteUser(user.username)"
              >
                删除
              </button>
            </li>
          </ul>
          <div v-else class="users-empty">暂无额外账号</div>
          <div v-if="userError" class="users-error" v-text="userError"></div>
          <form class="user-form" @submit.prevent="saveUser">
            <div
              class="user-form-title"
              v-text="
                userForm.originalUsername
                  ? `修改账号：${userForm.originalUsername}`
                  : '添加账号'
              "
            ></div>
            <input
              v-model.trim="userForm.username"
              placeholder="用户名"
              autocomplete="off"
            />
            <input
              v-model="userForm.password"
              type="password"
              :placeholder="
                userForm.originalUsername
                  ? '新密码（留空表示不修改）'
                  : '密码'
              "
              autocomplete="new-password"
            />
            <input
              v-model.trim="userForm.permissions"
              placeholder="可写目录，如 user1/ 或 *；留空为只读"
              autocomplete="off"
            />
            <div class="user-form-actions">
              <button type="submit" class="user-save">保存</button>
              <button
                v-if="userForm.originalUsername"
                type="button"
                @click="resetUserForm"
              >
                取消修改
              </button>
            </div>
            <div v-if="userMessage" class="users-message" v-text="userMessage"></div>
          </form>
          <p class="users-hint">
            环境变量中配置的账号仍可登录，需在 Cloudflare Pages 设置中修改。
          </p>
        </div>
      </div>
    </Dialog>
    <Dialog
      v-model="showRawIpBlacklist"
      @update:model-value="onRawIpBlacklistVisibility"
    >
      <div class="raw-ip-dialog" @click.stop>
        <div class="raw-ip-head">
          <div class="raw-ip-title">直链访问与IP黑名单</div>
          <p class="users-hint">
            默认全部放行，仅黑名单中的 IP 访问 /raw/ 直链时会被拒绝。
          </p>
        </div>
        <div class="raw-ip-body">
          <section class="raw-ip-section">
            <div class="raw-ip-section-head">
              <span class="raw-ip-section-title">
                最近访问
                <span
                  class="raw-ip-count"
                  v-text="rawIpAccess.length"
                ></span>
              </span>
              <button
                type="button"
                class="raw-ip-btn"
                @click="fetchRawIpAccess"
              >
                刷新
              </button>
            </div>
            <ul v-if="rawIpAccess.length" class="raw-ip-record-list">
              <li
                v-for="record in rawIpAccess"
                :key="record.ip + '|' + record.path"
                class="raw-ip-record"
              >
                <div class="raw-ip-record-main">
                  <div class="raw-ip-record-head">
                    <span
                      class="raw-ip-record-ip"
                      v-text="record.ip"
                    ></span>
                    <span
                      v-if="formatLocation(record)"
                      class="raw-ip-record-geo"
                      v-text="formatLocation(record)"
                    ></span>
                    <span
                      class="raw-ip-record-meta"
                      v-text="`${formatAccessTime(record.lastSeen)} · ${record.count} 次`"
                    ></span>
                  </div>
                  <span
                    class="raw-ip-record-path"
                    :title="record.path || '/'"
                    v-text="record.path || '/'"
                  ></span>
                </div>
                <span
                  v-if="rawIpBlacklist.includes(record.ip)"
                  class="raw-ip-tag"
                  >已拉黑</span
                >
                <button
                  v-else
                  type="button"
                  class="raw-ip-btn raw-ip-btn-danger"
                  @click="addRawIp(record.ip)"
                >
                  拉黑
                </button>
              </li>
            </ul>
            <div v-else class="users-empty">
              暂无访问记录，有人访问直链后会显示在这里
            </div>
          </section>

          <section class="raw-ip-section">
            <div class="raw-ip-section-head">
              <span class="raw-ip-section-title">
                黑名单
                <span
                  class="raw-ip-count"
                  v-text="rawIpBlacklist.length"
                ></span>
              </span>
            </div>
            <ul v-if="rawIpBlacklist.length" class="raw-ip-record-list">
              <li v-for="ip in rawIpBlacklist" :key="ip" class="raw-ip-record">
                <div class="raw-ip-record-main">
                  <div class="raw-ip-record-head">
                    <span class="raw-ip-record-ip" v-text="ip"></span>
                    <span
                      v-if="locationForIp(ip)"
                      class="raw-ip-record-geo"
                      v-text="locationForIp(ip)"
                    ></span>
                  </div>
                </div>
                <button
                  type="button"
                  class="raw-ip-btn"
                  @click="deleteRawIp(ip)"
                >
                  移出
                </button>
              </li>
            </ul>
            <div v-else class="users-empty">黑名单为空，所有 IP 均可访问直链</div>
          </section>

          <section class="raw-ip-section">
            <div class="raw-ip-section-head">
              <span class="raw-ip-section-title">添加 IP</span>
            </div>
            <form class="raw-ip-form-row" @submit.prevent="addRawIp">
              <input
                v-model.trim="rawIpInput"
                placeholder="单个 IPv4 或 IPv6 地址"
                autocomplete="off"
                required
              />
              <button type="submit" class="user-save">添加</button>
            </form>
          </section>

          <div
            v-if="rawIpError"
            class="users-error"
            v-text="rawIpError"
          ></div>
          <div
            v-if="rawIpMessage"
            class="users-message"
            v-text="rawIpMessage"
          ></div>
        </div>
      </div>
    </Dialog>
  </div>
</template>

<script>
import {
  generateThumbnail,
  blobDigest,
  multipartUpload,
  SIZE_LIMIT,
} from "/assets/main.mjs";
import Dialog from "./Dialog.vue";
import Menu from "./Menu.vue";
import MimeIcon from "./MimeIcon.vue";
import UploadPopup from "./UploadPopup.vue";

const ONLINE_EDIT_EXTENSIONS = [
  "txt",
  "text",
  "md",
  "markdown",
  "csv",
  "tsv",
  "json",
  "xml",
  "html",
  "htm",
  "css",
  "js",
  "mjs",
  "cjs",
  "ts",
  "jsx",
  "tsx",
  "vue",
  "yml",
  "yaml",
  "ini",
  "conf",
  "log",
  "sql",
  "py",
  "java",
  "c",
  "cpp",
  "h",
  "hpp",
  "go",
  "rs",
  "php",
  "rb",
  "sh",
  "bash",
  "bat",
  "cmd",
  "ps1",
  "xlsx",
  "xls",
  "xlsm",
];

export default {
  data: () => ({
    authRequired: false,
    cwd: new URL(window.location).searchParams.get("p") || "",
    files: [],
    folders: [],
    clipboard: null,
    focusedItem: null,
    loading: false,
    order: null,
    search: "",
    showContextMenu: false,
    showMenu: false,
    showUploadPopup: false,
    uploadProgress: null,
    uploadQueue: [],
    uploadInProgress: false,
    uploadConflict: null,
    currentUser: null,
    isAdmin: false,
    showUsers: false,
    users: [],
    userForm: {
      originalUsername: "",
      username: "",
      password: "",
      permissions: "",
    },
    userError: "",
    userMessage: "",
    showRawIpBlacklist: false,
    rawIpBlacklist: [],
    rawIpAccess: [],
    rawIpInput: "",
    rawIpError: "",
    rawIpMessage: "",
  }),

  computed: {
    menuItems() {
      const items = [
        { text: "名称A-Z" },
        { text: "大小↑" },
        { text: "大小↓" },
        { text: "粘贴" },
      ];
      if (this.isAdmin) items.push({ text: "账号管理" });
      // 直链IP黑名单入口始终可见，实际权限由服务端接口校验
      items.push({ text: "直链IP黑名单" });
      return items;
    },

    filteredFiles() {
      let files = this.files;
      if (this.search) {
        files = files.filter((file) =>
          file.key.split("/").pop().includes(this.search)
        );
      }
      return files;
    },

    filteredFolders() {
      let folders = this.folders;
      if (this.search) {
        folders = folders.filter((folder) => folder.includes(this.search));
      }
      return folders;
    },
  },

  methods: {
    copyLink(link) {
      const url = new URL(link, window.location.origin);
      navigator.clipboard.writeText(url.toString());
    },

    async loadCurrentUser() {
      try {
        const response = await fetch("/api/users?me", { cache: "no-store" });
        if (!response.ok) return;
        const data = await response.json();
        this.currentUser = data.username;
        this.isAdmin = Boolean(data.admin);
      } catch (error) {
        console.error(error);
      }
    },

    async openMenu() {
      this.showMenu = true;
      if (this.isAdmin) return;

      // 尚未识别为管理员时，用需要认证的请求触发浏览器登录框，登录后立即刷新身份
      try {
        const response = await fetch("/api/children/", { cache: "no-store" });
        if (response.ok) await this.loadCurrentUser();
      } catch (error) {
        console.error(error);
      }
    },

    openUsers() {
      this.userError = "";
      this.userMessage = "";
      this.resetUserForm();
      this.showUsers = true;
      this.fetchUsers();
    },

    onUsersVisibility(visible) {
      if (visible) return;
      this.resetUserForm();
      this.userError = "";
      this.userMessage = "";
    },

    async fetchUsers() {
      this.userError = "";
      try {
        const response = await fetch("/api/users");
        if (response.status === 401) {
          this.users = [];
          this.userError = "仅管理员可以管理账号";
          return;
        }
        if (!response.ok) throw new Error(`加载账号失败: ${response.status}`);
        const data = await response.json();
        this.users = data.users;
      } catch (error) {
        this.userError = error.message || String(error);
      }
    },

    resetUserForm() {
      this.userForm = {
        originalUsername: "",
        username: "",
        password: "",
        permissions: "",
      };
    },

    editUser(user) {
      this.userError = "";
      this.userMessage = "";
      this.userForm = {
        originalUsername: user.username,
        username: user.username,
        password: "",
        permissions: user.permissions,
      };
    },

    async saveUser() {
      this.userError = "";
      this.userMessage = "";
      try {
        const response = await fetch("/api/users", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(this.userForm),
        });
        const data = await response.json().catch(() => null);
        if (!response.ok) {
          this.userError =
            typeof data === "string" ? data : `保存失败: ${response.status}`;
          return;
        }
        this.resetUserForm();
        this.userMessage = `已保存账号 ${data.username}`;
        await this.fetchUsers();
        await this.loadCurrentUser();
      } catch (error) {
        this.userError = error.message || String(error);
      }
    },

    async deleteUser(username) {
      if (!window.confirm(`确定删除账号 ${username} 吗？`)) return;
      this.userError = "";
      this.userMessage = "";
      try {
        const response = await fetch(
          `/api/users?name=${encodeURIComponent(username)}`,
          { method: "DELETE" }
        );
        const data = await response.json().catch(() => null);
        if (!response.ok) {
          this.userError =
            typeof data === "string" ? data : `删除失败: ${response.status}`;
          return;
        }
        if (this.userForm.originalUsername === username) this.resetUserForm();
        this.userMessage = `已删除账号 ${username}`;
        await this.fetchUsers();
      } catch (error) {
        this.userError = error.message || String(error);
      }
    },

    async openRawIpBlacklist() {
      this.rawIpInput = "";
      this.rawIpError = "";
      this.rawIpMessage = "";
      this.showRawIpBlacklist = true;

      if (!this.isAdmin) {
        // 未识别登录身份时先触发浏览器登录框，避免误提示无权限
        try {
          const response = await fetch("/api/children/", { cache: "no-store" });
          if (response.ok) await this.loadCurrentUser();
        } catch (error) {
          console.error(error);
        }
      }

      await this.fetchRawIpBlacklist();
      await this.fetchRawIpAccess();
    },

    onRawIpBlacklistVisibility(visible) {
      if (visible) return;
      this.rawIpInput = "";
      this.rawIpError = "";
      this.rawIpMessage = "";
    },

    async fetchRawIpBlacklist() {
      this.rawIpError = "";
      try {
        const response = await fetch("/api/raw-ip-blacklist");
        if (response.status === 401) {
          this.rawIpBlacklist = [];
          this.rawIpError = "仅管理员可以维护直链IP黑名单";
          return;
        }
        if (!response.ok) {
          throw new Error(
            (await response.text()) || `加载黑名单失败: ${response.status}`
          );
        }
        const data = await response.json();
        this.rawIpBlacklist = data.ips;
      } catch (error) {
        this.rawIpError = error.message || String(error);
      }
    },

    async fetchRawIpAccess() {
      try {
        const response = await fetch("/api/raw-ip-access", {
          cache: "no-store",
        });
        if (!response.ok) {
          this.rawIpAccess = [];
          return;
        }
        const data = await response.json();
        this.rawIpAccess = data.records;
      } catch (error) {
        console.error(error);
      }
    },

    formatAccessTime(timestamp) {
      if (!timestamp) return "";
      const date = new Date(timestamp);
      const pad = (value) => String(value).padStart(2, "0");
      return `${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(
        date.getHours()
      )}:${pad(date.getMinutes())}`;
    },

    formatLocation(record) {
      if (!record || !record.country) return "";
      const code = record.country.toUpperCase();
      if (!/^[A-Z]{2}$/.test(code)) return "";

      let flag = "";
      let name = code;
      try {
        flag = String.fromCodePoint(
          ...[...code].map((char) => 0x1f1e6 + char.charCodeAt(0) - 65)
        );
        name =
          new Intl.DisplayNames(["zh-CN"], { type: "region" }).of(code) || code;
      } catch (error) {
        console.error(error);
      }

      const parts = [name, record.city || record.region].filter(Boolean);
      return `${flag} ${parts.join(" · ")}`;
    },

    locationForIp(ip) {
      const record = this.rawIpAccess.find((item) => item.ip === ip);
      return record ? this.formatLocation(record) : "";
    },

    async addRawIp(ipArg) {
      this.rawIpError = "";
      this.rawIpMessage = "";
      const ip = (typeof ipArg === "string" ? ipArg : this.rawIpInput).trim();
      if (!ip) {
        this.rawIpError = "请输入 IP 地址";
        return;
      }

      try {
        const response = await fetch("/api/raw-ip-blacklist", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ ip }),
        });
        if (!response.ok) {
          this.rawIpError =
            (await response.text()) || `添加失败: ${response.status}`;
          return;
        }
        const data = await response.json();
        this.rawIpBlacklist = data.ips;
        this.rawIpInput = "";
        this.rawIpMessage = `已拉黑 ${data.ip}`;
      } catch (error) {
        this.rawIpError = error.message || String(error);
      }
    },

    async deleteRawIp(ip) {
      this.rawIpError = "";
      this.rawIpMessage = "";
      try {
        const response = await fetch(
          `/api/raw-ip-blacklist?ip=${encodeURIComponent(ip)}`,
          { method: "DELETE" }
        );
        if (!response.ok) {
          this.rawIpError =
            (await response.text()) || `移出失败: ${response.status}`;
          return;
        }
        const data = await response.json();
        this.rawIpBlacklist = data.ips;
        this.rawIpMessage = `已将 ${ip} 移出黑名单`;
      } catch (error) {
        this.rawIpError = error.message || String(error);
      }
    },

    async copyPaste(source, target) {
      const uploadUrl = `/api/write/items/${target}`;
      await axios.put(uploadUrl, "", {
        headers: { "x-amz-copy-source": encodeURIComponent(source) },
      });
    },

    async createFolder() {
      try {
        const folderName = window.prompt("请输入文件夹名称");
        if (!folderName) return;
        this.showUploadPopup = false;
        const uploadUrl = `/api/write/items/${this.cwd}${folderName}/_$folder$`;
        await axios.put(uploadUrl, "");
        this.fetchFiles();
      } catch (error) {
        fetch("/api/write/")
          .then((value) => {
            if (value.redirected) window.location.href = value.url;
          })
          .catch(() => {});
        console.log(`Create folder failed`);
      }
    },

    fetchFiles() {
      this.files = [];
      this.folders = [];
      this.authRequired = false;
      this.loading = true;
      fetch(`/api/children/${this.cwd}`)
        .then((res) => {
          if (res.status === 401) {
            this.authRequired = true;
            return null;
          }
          if (!res.ok) throw new Error(`加载文件列表失败: ${res.status}`);
          return res.json();
        })
        .then((files) => {
          if (!files) return;
          this.files = files.value;
          if (this.order) {
            this.files.sort((a, b) => {
              if (this.order === "size") {
                return b.size - a.size;
              }
            });
          }
          this.folders = files.folders;
          if (!this.currentUser) this.loadCurrentUser();
        })
        .catch((error) => console.error(error))
        .finally(() => {
          this.loading = false;
        });
    },

    formatSize(size) {
      const units = ["B", "KB", "MB", "GB", "TB"];
      let i = 0;
      while (size >= 1024) {
        size /= 1024;
        i++;
      }
      return `${size.toFixed(1)} ${units[i]}`;
    },

    onDrop(ev) {
      let files;
      if (ev.dataTransfer.items) {
        files = [...ev.dataTransfer.items]
          .filter((item) => item.kind === "file")
          .map((item) => item.getAsFile());
      } else files = ev.dataTransfer.files;
      this.uploadFiles(files);
    },

    onMenuClick(text) {
      switch (text) {
        case "名称A-Z":
          this.order = null;
          break;
        case "大小↑":
          this.order = "大小↑";
          break;
        case "大小↓":
          this.order = "大小↓";
          break;
        case "粘贴":
          return this.pasteFile();
        case "账号管理":
          return this.openUsers();
        case "直链IP黑名单":
          return this.openRawIpBlacklist();
      }
      this.files.sort((a, b) => {
        if (this.order === "大小↑") {
          return a.size - b.size;
        } else if (this.order === "大小↓") {
          return b.size - a.size;
        } else {
          return a.key.localeCompare(b.key);
        }
      });
    },

    onUploadClicked(fileElement) {
      if (!fileElement.value) return;
      this.uploadFiles(fileElement.files);
      this.showUploadPopup = false;
      fileElement.value = null;
    },

    preview(filePath){
      window.open(filePath);
    },

    canEditOnline(key) {
      if (typeof key !== "string") return false;
      const extensionIndex = key.lastIndexOf(".");
      if (extensionIndex <= 0) return false;
      return ONLINE_EDIT_EXTENSIONS.includes(
        key.slice(extensionIndex + 1).toLowerCase()
      );
    },

    editOnline(key) {
      window.open(`/editor.html?p=${encodeURIComponent(key)}`, "_blank");
    },

    async pasteFile() {
      if (!this.clipboard) return;
      let newName = window.prompt("Rename to:");
      if (newName === null) return;
      if (newName === "") newName = this.clipboard.split("/").pop();
      await this.copyPaste(this.clipboard, `${this.cwd}${newName}`);
      this.fetchFiles();
    },

    splitFileName(fileName) {
      const extensionIndex = fileName.lastIndexOf(".");
      if (extensionIndex <= 0) {
        return { baseName: fileName, extension: "" };
      }
      return {
        baseName: fileName.slice(0, extensionIndex),
        extension: fileName.slice(extensionIndex),
      };
    },

    async fileExists(key) {
      const encodedKey = key.split("/").map(encodeURIComponent).join("/");
      const response = await fetch(`/raw/${encodedKey}`, {
        method: "HEAD",
        cache: "no-store",
      });
      if (response.status === 404) return false;
      if (!response.ok) throw new Error(`检查文件失败: ${response.status}`);
      return true;
    },

    askUploadConflict(name) {
      return new Promise((resolve) => {
        this.uploadConflict = { name, resolve };
      });
    },

    onUploadConflictVisibility(visible) {
      if (!visible) this.resolveUploadConflict("cancel");
    },

    resolveUploadConflict(action) {
      if (!this.uploadConflict) return;
      const { resolve } = this.uploadConflict;
      this.uploadConflict = null;
      resolve(action);
    },

    async resolveUploadName(basedir, originalName) {
      if (!(await this.fileExists(`${basedir}${originalName}`))) {
        return originalName;
      }

      const action = await this.askUploadConflict(originalName);
      if (action === "cancel") return null;
      if (action === "overwrite") return originalName;

      const { baseName, extension } = this.splitFileName(originalName);
      let index = 1;
      let candidate;
      do {
        candidate = `${baseName} (${index})${extension}`;
        index++;
      } while (await this.fileExists(`${basedir}${candidate}`));
      return candidate;
    },

    async processUploadQueue() {
      if (this.uploadInProgress) return;
      if (!this.uploadQueue.length) {
        this.fetchFiles();
        this.uploadProgress = null;
        return;
      }

      this.uploadInProgress = true;
      /** @type File **/
      const { basedir, file } = this.uploadQueue.shift();

      try {
        const fileName = await this.resolveUploadName(basedir, file.name);
        if (fileName === null) return;

        let thumbnailDigest = null;
        if (file.type.startsWith("image/") || file.type === "video/mp4") {
          try {
            const thumbnailBlob = await generateThumbnail(file);
            const digestHex = await blobDigest(thumbnailBlob);

            const thumbnailUploadUrl = `/api/write/items/_$flaredrive$/thumbnails/${digestHex}.png`;
            try {
              await axios.put(thumbnailUploadUrl, thumbnailBlob);
              thumbnailDigest = digestHex;
            } catch (error) {
              fetch("/api/write/")
                .then((value) => {
                  if (value.redirected) window.location.href = value.url;
                })
                .catch(() => {});
              console.log(`Upload ${digestHex}.png failed`);
            }
          } catch (error) {
            console.log(`Generate thumbnail failed`);
          }
        }

        this.uploadProgress = 0;
        const uploadUrl = `/api/write/items/${basedir}${fileName}`;
        const headers = {};
        const onUploadProgress = (progressEvent) => {
          var percentCompleted =
            (progressEvent.loaded * 100) / progressEvent.total;
          this.uploadProgress = percentCompleted;
        };
        if (thumbnailDigest) headers["fd-thumbnail"] = thumbnailDigest;
        if (file.size >= SIZE_LIMIT) {
          await multipartUpload(`${basedir}${fileName}`, file, {
            headers,
            onUploadProgress,
          });
        } else {
          await axios.put(uploadUrl, file, { headers, onUploadProgress });
        }
      } catch (error) {
        fetch("/api/write/")
          .then((value) => {
            if (value.redirected) window.location.href = value.url;
          })
          .catch(() => {});
        console.log(`Upload ${file.name} failed`, error);
      } finally {
        this.uploadInProgress = false;
        setTimeout(this.processUploadQueue);
      }
    },

    async removeFile(key) {
      if (!window.confirm(`确定要删除 ${key} 吗？`)) return;
      await axios.delete(`/api/write/items/${key}`);
      this.fetchFiles();
    },

    async renameFile(key) {
      const oldName = key.split("/").pop();
      const { baseName, extension } = this.splitFileName(oldName);
      const newBaseName = window.prompt(
        "请输入新文件名（原扩展名会自动保留）:",
        baseName
      );
      if (
        newBaseName === null ||
        !newBaseName.trim() ||
        newBaseName === baseName
      )
        return;
      if (/[\\/]/.test(newBaseName)) {
        window.alert("文件名不能包含斜杠");
        return;
      }

      const directory = key.slice(0, key.length - oldName.length);
      await this.copyPaste(key, `${directory}${newBaseName}${extension}`);
      await axios.delete(`/api/write/items/${key}`);
      this.fetchFiles();
    },

    async moveFile(key) {
      // 获取当前的目录结构
      const currentPath = this.cwd; // 当前所在目录
      const allFolders = [...this.folders]; // 所有可用目录
      
      // 如果不在根目录，添加返回上级目录选项
      if (currentPath !== '') {
        const parentPath = currentPath.replace(/[^\/]+\/$/, '');
        if (!allFolders.includes(parentPath) && parentPath !== '') {
          allFolders.unshift(parentPath);
        }
      }
      
      // 添加根目录选项
      if (!allFolders.includes('')) {
        allFolders.unshift('');
      }
      
      // 构建选择列表
      const folderOptions = allFolders.map(folder => {
        const displayName = folder === '' ? '根目录' : 
                          folder === currentPath ? '当前目录' :
                          folder.replace(/.*\/(?!$)|\//g, '') + '/';
        return {
          display: displayName,
          value: folder
        };
      });
      
      // 创建选择提示
      const options = folderOptions.map((opt, index) => 
        `${index + 1}. ${opt.display}`
      ).join('\n');
      
      const promptText = `请选择目标目录(输入数字):\n${options}\n`;
      const selection = window.prompt(promptText);
      
      if (!selection) return;
      
      const selectedIndex = parseInt(selection) - 1;
      if (isNaN(selectedIndex) || selectedIndex < 0 || selectedIndex >= folderOptions.length) {
        alert('无效的选择');
        return;
      }
      
      const targetPath = folderOptions[selectedIndex].value;
      
      // 获取文件名
      const fileName = key.split('/').pop();
      // 如果是文件夹,需要移除_$folder$后缀
      const finalFileName = fileName.endsWith('_$folder$') ? fileName.slice(0, -9) : fileName;
      
      // 修复：正确处理目标路径，避免双斜杠
      const normalizedPath = targetPath === '' ? '' : (targetPath.endsWith('/') ? targetPath : targetPath + '/');
      
      try {
        // 如果是目录（以_$folder$结尾），则需要移动整个目录内容
        if (key.endsWith('_$folder$')) {
          // 获取源目录的基础路径（移除_$folder$后缀）
          const sourceBasePath = key.slice(0, -9);
          // 获取目标目录的基础路径，修复根目录的情况
          const targetBasePath = normalizedPath + finalFileName + '/';
          
          // 递归获取所有子文件和子目录
          const allItems = await this.getAllItems(sourceBasePath);
          
          // 显示进度提示
          const totalItems = allItems.length;
          let processedItems = 0;
          
          // 移动所有项目
          for (const item of allItems) {
            const relativePath = item.key.substring(sourceBasePath.length);
            const newPath = targetBasePath + relativePath;
            
            try {
              // 复制到新位置
              await this.copyPaste(item.key, newPath);
              // 删除原位置
              await axios.delete(`/api/write/items/${item.key}`);
              
              // 更新进度
              processedItems++;
              this.uploadProgress = (processedItems / totalItems) * 100;
            } catch (error) {
              console.error(`移动 ${item.key} 失败:`, error);
            }
          }
          
          // 移动目录标记
          const targetFolderPath = targetBasePath.slice(0, -1) + '_$folder$';
          await this.copyPaste(key, targetFolderPath);
          await axios.delete(`/api/write/items/${key}`);
          
          // 清除进度
          this.uploadProgress = null;
        } else {
          // 单文件移动逻辑，修复根目录的情况
          const targetFilePath = normalizedPath + finalFileName;
          await this.copyPaste(key, targetFilePath);
          await axios.delete(`/api/write/items/${key}`);
        }
        
        // 刷新文件列表
        this.fetchFiles();
      } catch (error) {
        console.error('移动失败:', error);
        alert('移动失败,请检查目标路径是否正确');
      }
    },

    // 新增：递归获取目录下所有文件和子目录
    async getAllItems(prefix) {
      const items = [];
      let marker = null;
      
      do {
        const url = new URL(`/api/children/${prefix}`, window.location.origin);
        if (marker) {
          url.searchParams.set('marker', marker);
        }
        
        const response = await fetch(url);
        const data = await response.json();
        
        // 添加文件
        items.push(...data.value);
        
        // 处理子目录
        for (const folder of data.folders) {
          // 添加目录标记
          items.push({
            key: folder + '_$folder$',
            size: 0,
            uploaded: new Date().toISOString(),
          });
          
          // 递归获取子目录内容
          const subItems = await this.getAllItems(folder);
          items.push(...subItems);
        }
        
        marker = data.marker;
      } while (marker);
      
      return items;
    },

    uploadFiles(files) {
      if (this.cwd && !this.cwd.endsWith("/")) this.cwd += "/";

      const uploadTasks = Array.from(files).map((file) => ({
        basedir: this.cwd,
        file,
      }));
      this.uploadQueue.push(...uploadTasks);
      setTimeout(() => this.processUploadQueue());
    },
  },

  watch: {
    cwd: {
      handler() {
        this.fetchFiles();
        const url = new URL(window.location);
        if ((url.searchParams.get("p") || "") !== this.cwd) {
          this.cwd
            ? url.searchParams.set("p", this.cwd)
            : url.searchParams.delete("p");
          window.history.pushState(null, "", url.toString());
        }
        document.title = `${
          this.cwd.replace(/.*\/(?!$)|\//g, "") || "/"
        } - 文件库`;
      },
      immediate: true,
    },
  },

  created() {
    this.loadCurrentUser();

    window.addEventListener("popstate", (ev) => {
      const searchParams = new URL(window.location).searchParams;
      if (searchParams.get("p") !== this.cwd)
        this.cwd = searchParams.get("p") || "";
    });

    if ("BroadcastChannel" in window) {
      this.savedChannel = new BroadcastChannel("flaredrive");
      this.savedChannel.addEventListener("message", (event) => {
        if (event.data?.type === "file-saved") this.fetchFiles();
      });
    }
  },

  beforeUnmount() {
    this.savedChannel?.close();
  },

  components: {
    Dialog,
    Menu,
    MimeIcon,
    UploadPopup,
  },
};
</script>

<style>
.main {
  height: 100%;
}

.app-bar {
  position: sticky;
  top: 0;
  padding: 8px;
  background-color: white;
  display: flex;
}

.menu-button {
  display: flex;
  position: relative;
  margin-left: 4px;
}

.menu-button > button {
  transition: background-color 0.2s ease;
}

.menu-button > button:hover {
  background-color: whitesmoke;
}

.menu {
  position: absolute;
  top: 100%;
  right: 0;
}

.upload-conflict-dialog {
  max-width: calc(100vw - 32px);
}

.upload-conflict-name {
  padding: 0 12px 12px;
  overflow-wrap: anywhere;
}

.users-dialog {
  width: min(440px, calc(100vw - 32px));
}

.users-body {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 0 12px 12px;
  max-height: 70vh;
  overflow-y: auto;
}

.users-list {
  display: flex;
  flex-direction: column;
}

.user-row {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 8px 0;
  border-bottom: 1px solid whitesmoke;
}

.user-info {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
}

.user-permissions {
  color: dimgray;
  font-size: 0.8em;
  overflow-wrap: anywhere;
}

.user-row > button {
  flex-shrink: 0;
  padding: 6px 10px;
  border-radius: 6px;
  background-color: whitesmoke;
}

.user-delete {
  color: crimson;
}

.users-empty,
.users-hint {
  color: dimgray;
}

.users-hint {
  font-size: 0.78em;
  margin: 0;
}

.users-error {
  color: crimson;
}

.users-message {
  color: seagreen;
}

.user-form {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding-top: 8px;
  border-top: 1px solid whitesmoke;
}

.user-form-title {
  font-weight: 600;
}

.user-form input {
  width: 100%;
  padding: 8px 10px;
  border: 1px solid #ddd;
  border-radius: 6px;
  font-size: 14px;
}

.user-form-actions {
  display: flex;
  gap: 8px;
}

.user-form-actions > button {
  padding: 8px 14px;
  border-radius: 6px;
  background-color: whitesmoke;
}

.user-save {
  background-color: rgb(243, 128, 32) !important;
  color: white;
}

.raw-ip-dialog {
  display: flex;
  flex-direction: column;
  width: min(480px, calc(100vw - 32px));
  max-height: 78vh;
}

.raw-ip-head {
  display: flex;
  flex-direction: column;
  gap: 4px;
  padding: 12px 14px 10px;
  border-bottom: 1px solid whitesmoke;
}

.raw-ip-title {
  font-weight: 600;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.raw-ip-body {
  display: flex;
  flex-direction: column;
  padding: 0 14px 14px;
  overflow-y: auto;
  overflow-x: hidden;
}

.raw-ip-section {
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding: 10px 0;
  border-bottom: 1px solid whitesmoke;
}

.raw-ip-section:last-of-type {
  border-bottom: none;
}

.raw-ip-section-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.raw-ip-section-title {
  display: flex;
  align-items: center;
  gap: 6px;
  font-weight: 600;
  font-size: 0.9em;
}

.raw-ip-count {
  padding: 1px 7px;
  border-radius: 9px;
  background-color: whitesmoke;
  color: dimgray;
  font-size: 0.75em;
  font-weight: 400;
}

.raw-ip-record-list {
  display: flex;
  flex-direction: column;
}

.raw-ip-record {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 7px 0;
}

.raw-ip-record + .raw-ip-record {
  border-top: 1px solid #f6f6f6;
}

.raw-ip-record-main {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.raw-ip-record-head {
  display: flex;
  align-items: baseline;
  gap: 8px;
}

.raw-ip-record-geo {
  min-width: 0;
  color: dimgray;
  font-size: 0.78em;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.raw-ip-record-ip {
  min-width: 0;
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  font-size: 0.88em;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.raw-ip-record-meta {
  flex-shrink: 0;
  margin-left: auto;
  color: dimgray;
  font-size: 0.74em;
  white-space: nowrap;
}

.raw-ip-record-path {
  color: #555;
  font-size: 0.78em;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.raw-ip-tag {
  flex-shrink: 0;
  padding: 3px 8px;
  border-radius: 4px;
  background-color: whitesmoke;
  color: dimgray;
  font-size: 0.74em;
  white-space: nowrap;
}

.raw-ip-btn {
  flex-shrink: 0;
  padding: 5px 10px;
  border-radius: 6px;
  background-color: whitesmoke;
  font-size: 0.8em;
  white-space: nowrap;
}

.raw-ip-btn-danger {
  color: crimson;
}

.raw-ip-form-row {
  display: flex;
  gap: 8px;
}

.raw-ip-form-row > input {
  flex: 1;
  min-width: 0;
  padding: 8px 10px;
  border: 1px solid #ddd;
  border-radius: 6px;
  font-size: 13px;
}

.raw-ip-form-row > button {
  flex-shrink: 0;
  padding: 8px 16px;
  border-radius: 6px;
}
</style>
