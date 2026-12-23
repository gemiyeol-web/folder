function escapeHtml(str) {
      return String(str)
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;");
    }

    function copyTextSafe(text) {
      const ta = document.createElement("textarea");
      ta.value = text;
      ta.style.position = "fixed";
      ta.style.opacity = "0";
      document.body.appendChild(ta);
      ta.select();
      try { document.execCommand("copy"); } catch (_) {}
      document.body.removeChild(ta);
    }

    function base64ToArrayBuffer(b64) {
      const binStr = atob(b64);
      const len = binStr.length;
      const bytes = new Uint8Array(len);
      for (let i = 0; i < len; i++) {
        bytes[i] = binStr.charCodeAt(i);
      }
      return bytes.buffer;
    }

    function getExt(filename) {
      const idx = filename.lastIndexOf(".");
      return idx > 0 ? filename.slice(idx + 1).toLowerCase() : "";
    }

    function getCategory(ext) {
      const cleanExt = (ext || "").toLowerCase();
      for (const cat of state.categories) {
        if (cat.exts.includes(cleanExt)) return cat.id;
      }
      return "other";
    }

    function getCategoryMeta(catId) {
      return state.categories.find(c => c.id === catId) || OTHER_CATEGORY_META;
    }

    function hexToRgba(hex, alpha) {
      const clean = (hex || "#64748B").replace("#", "");
      if (clean.length !== 6) return `rgba(100, 116, 139, ${alpha})`;
      const r = parseInt(clean.slice(0, 2), 16);
      const g = parseInt(clean.slice(2, 4), 16);
      const b = parseInt(clean.slice(4, 6), 16);
      return `rgba(${r}, ${g}, ${b}, ${alpha})`;
    }

    function reclassifyAllFiles() {
      state.allFiles.forEach(f => {
        f.category = getCategory(f.ext);
        buildSearchIndex(f);
      });
    }

    // 고속 검색을 위한 사전 소문자 인덱스 생성
    function buildSearchIndex(file) {
      const tags = (state.tagsMap[file.path] || []).join(" ");
      file._searchIndex = `${file.name} ${file.folderName} ${file.ext} ${tags}`.toLowerCase();
      return file;
    }

    function formatBytes(bytes) {
      if (!bytes || bytes === 0) return "-";
      const k = 1024;
      const sizes = ["B", "KB", "MB", "GB"];
      const i = Math.floor(Math.log(bytes) / Math.log(k));
      return parseFloat((bytes / Math.pow(k, i)).toFixed(1)) + " " + sizes[i];
    }

    function formatDate(ms) {
      if (!ms) return "-";
      const d = new Date(ms);
      const pad = n => String(n).padStart(2, "0");
      return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
    }

    function baseName(fullPath) {
      return fullPath.replace(/[\\/]+$/, "").split(/[\\/]/).pop() || fullPath;
    }

    function parentDirPath(fullPath) {
      const idx = Math.max(fullPath.lastIndexOf("\\"), fullPath.lastIndexOf("/"));
      if (idx <= 0) return "";
      const dir = fullPath.slice(0, idx);
      return /^[a-zA-Z]:$/.test(dir) ? dir + "\\" : dir;
    }

    function isDuplicatePattern(name) {
      return /\(\d+\)\.[^.]+$/.test(name) || /-\s*복사본/.test(name) || /copy/i.test(name);
    }

    function isSystemOrJunkFile(filename, ext) {
      const lowerName = (filename || "").toLowerCase();
      const lowerExt = (ext || "").toLowerCase();
      if (!lowerName || lowerName.startsWith("~$") || lowerName.startsWith(".")) return true;
      if (IGNORED_FILES.has(lowerName)) return true;
      if (IGNORED_EXTS.has(lowerExt)) return true;
      return false;
    }

    // =========================================================================
    // 5. 상태 저장/로드 및 폴더 선택/스캔
    // =========================================================================
    function saveState() {
      try {
        if (hubBridge.isTauri) {
          const serializable = state.folders.map(({ id, path, name, enabled }) => ({ id, path, name, enabled }));
          localStorage.setItem(STORAGE_KEY_FOLDERS, JSON.stringify(serializable));
        }
        localStorage.setItem(STORAGE_KEY_STARS, JSON.stringify([...state.pinned]));
        localStorage.setItem(STORAGE_KEY_TAGS, JSON.stringify(state.tagsMap));
        localStorage.setItem(STORAGE_KEY_CATS, JSON.stringify(state.categories));
        localStorage.setItem(STORAGE_KEY_PREFS, JSON.stringify({
          gridCols: state.gridCols,
          onlyRegisteredDocs: state.onlyRegisteredDocs
        }));
      } catch (e) {
        console.warn("설정 저장 오류:", e);
      }
    }

    function loadState() {
      try {
        const stars = JSON.parse(localStorage.getItem(STORAGE_KEY_STARS) || "[]");
        state.pinned = new Set(stars);
        const savedTags = JSON.parse(localStorage.getItem(STORAGE_KEY_TAGS) || "{}");
        if (savedTags && typeof savedTags === "object") state.tagsMap = savedTags;
        const savedCats = JSON.parse(localStorage.getItem(STORAGE_KEY_CATS) || "null");
        if (Array.isArray(savedCats) && savedCats.length > 0) {
          state.categories = savedCats;
          // 기존 사용자에게 WORD 기본 카테고리 1회 자동 추가
          if (!state.categories.some(c => c.id === "word") && !localStorage.getItem("zalnet_dochub_word_added_v1")) {
            const wordCat = DEFAULT_CATEGORIES.find(c => c.id === "word");
            const excelIdx = state.categories.findIndex(c => c.id === "excel");
            state.categories.splice(excelIdx >= 0 ? excelIdx + 1 : 0, 0, JSON.parse(JSON.stringify(wordCat)));
            localStorage.setItem("zalnet_dochub_word_added_v1", "1");
            localStorage.setItem(STORAGE_KEY_CATS, JSON.stringify(state.categories));
          }
        } else {
          state.categories = JSON.parse(JSON.stringify(DEFAULT_CATEGORIES));
        }

        const prefs = JSON.parse(localStorage.getItem(STORAGE_KEY_PREFS) || "{}");
        if ([3, 4, 5].includes(prefs.gridCols)) state.gridCols = prefs.gridCols;
        if (typeof prefs.onlyRegisteredDocs === "boolean") state.onlyRegisteredDocs = prefs.onlyRegisteredDocs;

        if (hubBridge.isTauri) {
          const savedFolders = JSON.parse(localStorage.getItem(STORAGE_KEY_FOLDERS) || "[]");
          state.folders = Array.isArray(savedFolders) ? savedFolders : [];
        }
      } catch (e) {
        console.warn("설정 로드 오류:", e);
        state.categories = JSON.parse(JSON.stringify(DEFAULT_CATEGORIES));
      }
      state.isDemoMode = !hubBridge.isTauri;
    }

    function normalizePath(p) {
      return p.trim().replace(/^["']|["']$/g, "").replace(/[\\/]+$/, "").toLowerCase();
    }

    function registerTauriPath(rawPath) {
      const cleanPath = rawPath.trim().replace(/^["']|["']$/g, "").replace(/[\\/]+$/, "");
      if (!cleanPath) return false;
      const norm = normalizePath(cleanPath);
      if (state.folders.some(f => normalizePath(f.path) === norm)) {
        showToast("이미 연동된 동일한 폴더입니다.", "warn");
        return false;
      }
      state.folders.push({
        id: "dir_" + Date.now() + "_" + Math.random().toString(36).slice(2, 6),
        path: cleanPath,
        name: baseName(cleanPath),
        enabled: true
      });
      return true;
    }

    async function pickSystemFolder() {
      if (hubBridge.isTauri) {
        try {
          const paths = await hubBridge.pickFolders();
          if (!paths || paths.length === 0) return;
          let addedCount = 0;
          paths.forEach(p => {
            if (registerTauriPath(p)) addedCount++;
          });
          saveState();
          renderModalFolderList();
          updateHeaderFolderStatus();
          if (addedCount > 0) showToast(`${addedCount}개 폴더가 목록에 추가되었습니다.`);
        } catch (err) {
          showToast(`폴더 선택 오류: ${getErrorMessage(err)}`, "warn");
        }
      } else if (window.showDirectoryPicker) {
        try {
          const handle = await window.showDirectoryPicker();
          for (const existing of state.folders) {
            if (existing.handle && typeof existing.handle.isSameEntry === "function") {
              if (await existing.handle.isSameEntry(handle)) {
                showToast("이미 연동된 동일한 폴더입니다.", "warn");
                return;
              }
            } else if (existing.name === handle.name) {
              showToast("이미 연동된 동일한 폴더입니다.", "warn");
              return;
            }
          }
          state.isDemoMode = false;
          state.folders.push({
            id: "web_" + Date.now() + "_" + Math.random().toString(36).slice(2, 6),
            path: `[로컬] ${handle.name}`,
            name: handle.name,
            enabled: true,
            handle
          });
          renderModalFolderList();
          updateHeaderFolderStatus();
          showToast(`'${handle.name}' 폴더가 연결되었습니다.`);
        } catch (err) {
          if (err?.name !== "AbortError") {
            showToast("브라우저 보안 제한으로 폴더를 열 수 없습니다. ZALNET 런처(.exe)에서 실행해 주세요.", "warn");
          }
        }
      } else {
        showToast("ZALNET 런처(.exe) 환경에서 실행해 주세요.", "warn");
      }
    }

    async function scanAllFolders() {
      updateHeaderFolderStatus();
      renderModalFolderList();

      if (!hubBridge.isTauri && state.folders.length === 0 && state.isDemoMode) {
        state.allFiles = createDemoFiles().map(buildSearchIndex);
        updateCounts();
        renderQuickTagBar();
        renderFiles();
        return;
      }

      const activeFolders = state.folders.filter(f => f.enabled);
      const collected = [];
      const maxDepth = state.recursive ? 3 : 0;

      for (const folder of activeFolders) {
        try {
          if (hubBridge.isTauri) {
            const entries = await hubBridge.scanFolder(folder.path, state.recursive, maxDepth);
            entries.forEach(item => {
              const ext = getExt(item.name);
              if (isSystemOrJunkFile(item.name, ext)) return;
              collected.push(buildSearchIndex({
                id: item.path,
                name: item.name,
                path: item.path,
                ext,
                category: getCategory(ext),
                size: item.size || 0,
                mtime: item.mtime || 0,
                folderId: folder.id,
                folderName: folder.name
              }));
            });
          } else if (folder.handle) {
            await walkWebDir(folder.handle, folder.name, folder, 0, maxDepth, collected);
          }
        } catch (err) {
          console.error(`폴더 스캔 실패 (${folder.path}):`, err);
          showToast(`스캔 실패: ${folder.name}`, "warn");
        }
      }

      state.allFiles = collected;
      updateCounts();
      renderQuickTagBar();
      renderFiles();
    }

    