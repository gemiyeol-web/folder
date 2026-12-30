function updateHeaderFolderStatus() {
      const enabledFolders = state.folders.filter(f => f.enabled);
      document.getElementById("topFolderBadge").textContent = state.folders.filter(f=>f.enabled).length;

      const envLabel = document.getElementById("envStatusLabel");
      const demoBtn = document.getElementById("btnLoadDemo");
      const dirSummary = document.getElementById("linkedDirsSummary");

      if (hubBridge.isTauri) {
envLabel.textContent="로컬 연결";
        envLabel.className = "text-emerald-400 font-semibold";
        demoBtn.classList.add("hidden");
      } else if (state.isDemoMode && state.folders.length === 0) {
envLabel.textContent="샘플 데이터";
        envLabel.className = "text-sky-400 font-semibold";
        demoBtn.classList.add("hidden");
      } else {
envLabel.textContent="브라우저 연결";
        envLabel.className = "text-amber-400 font-semibold";
        demoBtn.classList.remove("hidden");
      }

      if (enabledFolders.length === 0) {
        dirSummary.textContent = state.isDemoMode
          ? "샘플 워크스페이스 (다운로드 · 업무보고 · 계약 및 정산)"
          : "연동된 로컬 폴더 없음 ([⚙ 설정]에서 폴더를 추가하세요)";
      } else {
        dirSummary.textContent = enabledFolders.map(f => f.path).join("  |  ");
      }
      dirSummary.title=dirSummary.textContent;
    }

    function renderModalFolderList() {
      const listEl = document.getElementById("modalFolderList");
      if (state.folders.length === 0) {
        listEl.innerHTML = `<div class="py-6 text-center text-xs text-zal-dim">등록된 폴더가 없습니다. 위에서 폴더를 선택하거나 경로를 추가하세요.</div>`;
        return;
      }

      listEl.innerHTML = "";
      state.folders.forEach(folder => {
        const row = document.createElement("div");
        row.className = "flex items-center justify-between gap-2 px-2.5 py-2 rounded bg-[#13171F] border border-zal-border";
        row.innerHTML = `
          <label class="flex items-center gap-2 min-w-0 flex-1 cursor-pointer">
            <input type="checkbox" ${folder.enabled ? "checked" : ""} class="accent-sky-400 shrink-0" />
            <div class="min-w-0">
              <div class="text-xs font-bold text-white truncate">${escapeHtml(folder.name)}</div>
              <div class="font-mono text-[10.5px] text-zal-muted truncate">${escapeHtml(folder.path)}</div>
            </div>
          </label>
          <button class="del-folder px-2 py-1 rounded hover:bg-rose-950 text-zal-muted hover:text-rose-400 text-xs">삭제</button>
        `;
        row.querySelector("input").onchange = e => {
          folder.enabled = e.target.checked;
          saveState();
          updateHeaderFolderStatus();
        };
        row.querySelector(".del-folder").onclick = () => {
          state.folders = state.folders.filter(f => f.id !== folder.id);
          saveState();
          renderModalFolderList();
          updateHeaderFolderStatus();
        };
        listEl.appendChild(row);
      });
    }

    function renderColorSwatches() {
      const host = document.getElementById("colorSwatchPicker");
      host.innerHTML = COLOR_SWATCHES.map(hex => {
        const selected = state.selectedSwatchColor.toLowerCase() === hex.toLowerCase();
        return `<button type="button" data-swatch="${hex}" class="w-5 h-5 rounded-full transition ${selected ? "ring-2 ring-white scale-110" : "opacity-75 hover:opacity-100"}" style="background:${hex}"></button>`;
      }).join("");
      host.querySelectorAll("button[data-swatch]").forEach(btn => {
        btn.onclick = () => { state.selectedSwatchColor = btn.dataset.swatch; renderColorSwatches(); };
      });
    }

    function renderModalCategoryList() {
      const listEl = document.getElementById("modalCategoryList");
      listEl.innerHTML = "";
      state.categories.forEach((cat, idx) => {
        const row = document.createElement("div");
        row.className = "flex items-center justify-between gap-2 px-2.5 py-2 rounded bg-[#13171F] border border-zal-border";
        row.innerHTML = `
          <div class="flex items-center gap-2.5 min-w-0 flex-1">
            <input type="checkbox" ${cat.enabled ? "checked" : ""} title="상단 필터 바 노출 여부" class="cat-enable accent-sky-400 shrink-0" />
            <span class="w-3 h-3 rounded-full shrink-0" style="background:${cat.color}"></span>
            <div class="min-w-0 flex-1">
              <div class="font-mono text-xs font-bold text-white">${escapeHtml(cat.label)}</div>
              <div class="font-mono text-[10.5px] text-zal-muted truncate">${cat.exts.map(e => "." + e).join(", ")}</div>
            </div>
          </div>
          <div class="flex items-center gap-1 shrink-0">
            <button class="cat-up px-1.5 py-0.5 rounded bg-[#0B0D10] border border-zal-border text-zal-muted hover:text-white text-[10px]">▲</button>
            <button class="cat-down px-1.5 py-0.5 rounded bg-[#0B0D10] border border-zal-border text-zal-muted hover:text-white text-[10px]">▼</button>
            <button class="cat-del px-2 py-0.5 rounded hover:bg-rose-950 text-zal-muted hover:text-rose-400 text-xs">삭제</button>
          </div>
        `;
        row.querySelector(".cat-enable").onchange = e => {
          cat.enabled = e.target.checked;
          if (!cat.enabled) state.activeCategories.delete(cat.id);
          saveState();
          renderFilterBar();
        };
        row.querySelector(".cat-up").onclick = () => {
          if (idx === 0) return;
          [state.categories[idx - 1], state.categories[idx]] = [state.categories[idx], state.categories[idx - 1]];
          saveState();
          renderModalCategoryList();
          renderFilterBar();
        };
        row.querySelector(".cat-down").onclick = () => {
          if (idx >= state.categories.length - 1) return;
          [state.categories[idx + 1], state.categories[idx]] = [state.categories[idx], state.categories[idx + 1]];
          saveState();
          renderModalCategoryList();
          renderFilterBar();
        };
        row.querySelector(".cat-del").onclick = () => {
          state.activeCategories.delete(cat.id);
          state.categories = state.categories.filter(c => c.id !== cat.id);
          reclassifyAllFiles();
          saveState();
          renderModalCategoryList();
          renderFilterBar();
          renderFiles();
          showToast(`'${cat.label}' 카테고리가 삭제되었습니다.`);
        };
        listEl.appendChild(row);
      });
    }

    function switchSettingsTab(tabName) {
      state.activeSettingsTab = tabName;
      const btnFolders = document.getElementById("tabBtnFolders");
      const btnCats = document.getElementById("tabBtnCategories");
      const panelFolders = document.getElementById("tabPanelFolders");
      const panelCats = document.getElementById("tabPanelCategories");

      if (tabName === "folders") {
        btnFolders.className = "px-3 py-2 text-[12px] font-bold border-b-2 border-sky-400 text-white transition";
        btnCats.className = "px-3 py-2 text-[12px] font-semibold border-b-2 border-transparent text-zal-muted hover:text-white transition";
        panelFolders.classList.remove("hidden"); panelFolders.classList.add("flex");
        panelCats.classList.add("hidden"); panelCats.classList.remove("flex");
        renderModalFolderList();
      } else {
        btnCats.className = "px-3 py-2 text-[12px] font-bold border-b-2 border-sky-400 text-white transition";
        btnFolders.className = "px-3 py-2 text-[12px] font-semibold border-b-2 border-transparent text-zal-muted hover:text-white transition";
        panelCats.classList.remove("hidden"); panelCats.classList.add("flex");
        panelFolders.classList.add("hidden"); panelFolders.classList.remove("flex");
        renderColorSwatches();
        renderModalCategoryList();
      }
    }

    function openSettingsModal(defaultTab = "folders") {
      const modal = document.getElementById("settingsModal");
      modal.classList.remove("hidden");
      modal.classList.add("flex");
      switchSettingsTab(defaultTab);
    }

    function closeSettingsModal() {
      const modal = document.getElementById("settingsModal");
      modal.classList.add("hidden");
      modal.classList.remove("flex");
    }

    // =========================================================================
    // 11. 초기화 & 단축키 바인딩
    // =========================================================================
    function updateViewToggleButtons() {
      const btnGrid = document.getElementById("btnViewGrid");
      const btnList = document.getElementById("btnViewList");
      btnGrid.innerHTML = `<span>⊞</span><span>${state.gridCols}열</span>`;

      if (state.viewMode === "grid") {
        btnGrid.className = "h-8 px-2.5 bg-white text-[#0B0D10] flex items-center justify-center gap-1 font-mono text-[11px] font-bold transition";
        btnList.className = "h-8 w-8 bg-zal-card text-zal-muted hover:text-white flex items-center justify-center text-xs transition";
      } else {
        btnGrid.className = "h-8 px-2.5 bg-zal-card text-zal-muted hover:text-white flex items-center justify-center gap-1 font-mono text-[11px] font-semibold transition";
        btnList.className = "h-8 w-8 bg-white text-[#0B0D10] flex items-center justify-center text-xs font-bold transition";
      }window.refreshGlass?.(true);
    }

    async function init() {
      await hubBridge.init();
      loadState();
      updateViewToggleButtons();

      const chkDocOnly = document.getElementById("chkDocOnly");
      chkDocOnly.checked = state.onlyRegisteredDocs;
      chkDocOnly.onchange = e => {
        state.onlyRegisteredDocs = e.target.checked;
        saveState();
        updateCounts();
        renderFiles();
      };

      document.getElementById("btnOpenSettingsModal").onclick = () => openSettingsModal("categories");
      document.getElementById("btnChangeDirInline").onclick = () => openSettingsModal("folders");
      document.getElementById("btnCloseSettingsModal").onclick = closeSettingsModal;
      document.getElementById("btnDoneSettingsModal").onclick = async () => {
        closeSettingsModal();
        await scanAllFolders();
      };
      document.getElementById("tabBtnFolders").onclick = () => switchSettingsTab("folders");
      document.getElementById("tabBtnCategories").onclick = () => switchSettingsTab("categories");

      document.getElementById("btnPickSystemFolder").onclick = pickSystemFolder;
      document.getElementById("btnAddManualPath").onclick = () => {
        const input = document.getElementById("manualPathInput");
        if (!input.value.trim()) return;
        if (!hubBridge.isTauri) {
          showToast("경로 문자열 직접 입력은 ZALNET 런처(.exe) 환경에서 동작합니다.", "warn");
          return;
        }
        if (registerTauriPath(input.value)) {
          input.value = "";
          saveState();
          renderModalFolderList();
          updateHeaderFolderStatus();
          showToast("폴더 경로가 추가되었습니다.");
        }
      };
      document.getElementById("manualPathInput").onkeydown = e => {
        if (e.key === "Enter") document.getElementById("btnAddManualPath").click();
      };
      document.getElementById("chkRecursive").onchange = e => { state.recursive = e.target.checked; };

      document.querySelectorAll(".cat-preset-btn").forEach(btn => {
        btn.onclick = () => {
          document.getElementById("newCatName").value = btn.dataset.presetName;
          document.getElementById("newCatExts").value = btn.dataset.presetExts;
          state.selectedSwatchColor = btn.dataset.presetColor;
          renderColorSwatches();
        };
      });

      document.getElementById("btnAddCategory").onclick = () => {
        const nameInput = document.getElementById("newCatName");
        const extsInput = document.getElementById("newCatExts");
        const rawLabel = nameInput.value.trim();
        const rawExts = extsInput.value.split(",").map(s => s.trim().replace(/^\.+/, "").toLowerCase()).filter(Boolean);
        if (!rawLabel || rawExts.length === 0) {
          showToast("카테고리 이름과 확장자를 모두 입력해 주세요.", "warn");
          return;
        }
        const newCat = {
          id: "cat_" + Date.now() + "_" + Math.random().toString(36).slice(2, 5),
          label: rawLabel.toUpperCase(),
          exts: [...new Set(rawExts)],
          color: state.selectedSwatchColor,
          enabled: true
        };
        state.categories.push(newCat);
        reclassifyAllFiles();
        saveState();
        nameInput.value = "";
        extsInput.value = "";
        renderModalCategoryList();
        renderFilterBar();
        renderFiles();
        showToast(`'${newCat.label}' 카테고리가 추가되었습니다.`);
      };

      document.getElementById("btnResetCategories").onclick = () => {
        state.categories = JSON.parse(JSON.stringify(DEFAULT_CATEGORIES));
        state.activeCategories.clear();
        reclassifyAllFiles();
        saveState();
        renderModalCategoryList();
        renderFilterBar();
        renderFiles();
        showToast("기본 카테고리로 복원되었습니다.");
      };

      document.getElementById("btnLoadDemo").onclick = async () => {
        state.folders = [];
        state.isDemoMode = true;
        await scanAllFolders();
        showToast("샘플 워크스페이스 데이터를 복원했습니다.");
      };

      document.getElementById("docFilterReset").onclick = () => {
        clearTimeout(state.searchDebounceTimer);
        searchInput.value = state.search = "";
        searchClear.classList.add("hidden");
        document.getElementById("dateFilter").value = state.dateRange = "all";
        document.getElementById("sortSelect").value = state.sortBy = "mtime-desc";
        state.activeCategories.clear();
        state.activeSmarts.clear();
        state.lastSingleFilter = null;
        scheduleTodayRefresh();
        updateCounts();
        renderQuickTagBar();
        renderFilterBar();
        renderFiles();
      };
      document.getElementById("dateFilter").onchange = e => {
        state.dateRange = e.target.value;
        scheduleTodayRefresh();
        updateCounts();
        renderFiles();
      };
      document.getElementById("sortSelect").onchange = e => { state.sortBy = e.target.value; renderFiles(); };

      const searchInput = document.getElementById("searchInput");
      const searchClear = document.getElementById("searchClear");
      searchInput.oninput = e => {
        state.search = e.target.value;
        searchClear.classList.toggle("hidden", !state.search);
        if (state.searchDebounceTimer) clearTimeout(state.searchDebounceTimer);
        state.searchDebounceTimer = setTimeout(() => {
          updateCounts();
          renderQuickTagBar();
          renderFiles();
        }, 120);
      };
      searchClear.onclick = () => {
        if (state.searchDebounceTimer) clearTimeout(state.searchDebounceTimer);
        searchInput.value = "";
        state.search = "";
        searchClear.classList.add("hidden");
        updateCounts();
        renderQuickTagBar();
        renderFiles();
      };

      // 스크롤 하단 도달 시 다음 카드 묶음 자동 로드
      window.addEventListener("scroll",()=>{
        if (state.renderedCount >= state.currentFilteredList.length) return;
const nearBottom=window.scrollY+innerHeight>=document.documentElement.scrollHeight-450;
        if (nearBottom) {
          appendNextFileBatch(RENDER_BATCH_SIZE);
        }
      }, { passive: true });

      const btnGrid = document.getElementById("btnViewGrid");
      const btnList = document.getElementById("btnViewList");
      btnGrid.onclick = () => {
        if (state.viewMode === "grid") {
          state.gridCols = state.gridCols === 3 ? 4 : state.gridCols === 4 ? 5 : 3;
        } else {
          state.viewMode = "grid";
        }
        saveState();
        updateViewToggleButtons();
        renderFiles();
      };
      btnList.onclick = () => {
        state.viewMode = "list";
        updateViewToggleButtons();
        renderFiles();
      };

      // 우측 미리보기 드로어 컨트롤 이벤트
      document.getElementById("btnClosePreview").onclick = closeQuickPreview;
      document.getElementById("btnPvPrev").onclick = () => navigatePreviewByOffset(-1);
      document.getElementById("btnPvNext").onclick = () => navigatePreviewByOffset(1);
      document.getElementById("btnPvStar").onclick = () => { if (state.selectedFile) togglePin(state.selectedFile); };
      document.getElementById("btnPvDelete").onclick = handlePreviewDeleteClick;
      document.getElementById("btnPvOpenNative").onclick = () => { if (state.selectedFile) openNativeApp(state.selectedFile); };
      document.getElementById("btnPvRevealFolder").onclick = () => { if (state.selectedFile) revealFileLocation(state.selectedFile); };
      document.getElementById("pvPath").onclick = () => { if (state.selectedFile) revealFileLocation(state.selectedFile); };
      document.getElementById("btnPvCopyPath").onclick = () => {
        if (!state.selectedFile) return;
        copyTextSafe(state.selectedFile.path);
        showToast("전체 경로가 클립보드에 복사되었습니다.");
      };

      const pvTagInput = document.getElementById("pvTagInput");
      document.getElementById("btnPvAddTag").onclick = () => {
        if (!state.selectedFile) return;
        addTagToFile(state.selectedFile, pvTagInput.value);
        pvTagInput.value = "";
        pvTagInput.focus();
      };
      pvTagInput.onkeydown = e => {
        if (e.key === "Enter") { e.preventDefault(); document.getElementById("btnPvAddTag").click(); }
      };

      // 전역 키보드 단축키 (Ctrl+F 검색, 좌/우 화살표 연속 탐색, Delete 2단계 휴지통 이동)
      window.addEventListener("keydown", e => {
        if (reviewDialog.open || batchDialog.open || state.isDeleting || e.isComposing || e.defaultPrevented) return;
        const tag = document.activeElement?.tagName;
        const isTyping = tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || document.activeElement?.isContentEditable;

        if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "f") {
          e.preventDefault();
          window.focusDocSearch();
        } else if (e.key === "Escape") {
          if (pickedPaths.size) { clearPicked(); return; }
          if (state.deleteArmedFileId) {
            resetDeleteArmState();
          } else {
            closeSettingsModal();
          }
        } else if (!isTyping && (state.selectedFile || pickedPaths.size) && document.getElementById("settingsModal").classList.contains("hidden")) {
          if (e.altKey || e.ctrlKey || e.metaKey) return;
          if (e.key === "ArrowUp" || e.key === "ArrowDown") {
            e.preventDefault();
            navigatePreviewByOffset(e.key);
          } else if (e.key === "ArrowLeft") {
            e.preventDefault();
            navigatePreviewByOffset(-1);
          } else if (e.key === "ArrowRight") {
            e.preventDefault();
            navigatePreviewByOffset(1);
          } else if (e.key === "Delete") {
            e.preventDefault();
            if (e.repeat) return;
            if (pickedPaths.size) return requestBatchDelete();
            const wasArmed = state.deleteArmedFileId === state.selectedFile.id;
            handlePreviewDeleteClick();
            if (!wasArmed && !state.pinned.has(state.selectedFile.path)) {
              showToast("한 번 더 Delete 키 또는 [휴지통 이동 확인]을 누르면 휴지통으로 이동합니다.", "warn");
            }
          }
        }
      });

      await scanAllFolders();
    }

    init();
  