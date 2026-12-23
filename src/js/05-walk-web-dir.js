async function walkWebDir(dirHandle, relPath, rootFolder, depth, maxDepth, outList) {
      for await (const [name, handle] of dirHandle.entries()) {
        if (name.startsWith("~$") || name.startsWith(".")) continue;
        const fullRel = `${relPath}/${name}`;
        if (handle.kind === "directory") {
          if (depth < maxDepth && !IGNORED_DIRS.has(name)) {
            await walkWebDir(handle, fullRel, rootFolder, depth + 1, maxDepth, outList);
          }
        } else {
          const ext = getExt(name);
          if (isSystemOrJunkFile(name, ext)) continue;
          const fileObj = await handle.getFile();
          outList.push(buildSearchIndex({
            id: fullRel,
            name,
            path: fullRel,
            ext,
            category: getCategory(ext),
            size: fileObj.size,
            mtime: fileObj.lastModified,
            folderId: rootFolder.id,
            folderName: rootFolder.name,
            handle,
            parentHandle: dirHandle
          }));
        }
      }
    }

    // =========================================================================
    // 6. OS 기본 앱 실행, 폴더 위치 열기 & 바이너리 읽기
    // =========================================================================
    async function openNativeApp(file) {
      if (!file) return;
      if (file.isDemo || !hubBridge.isTauri) {
        openQuickPreview(file);
        showToast("ZALNET 런처(.exe)에서 실행하면 PC의 기본 앱으로 즉시 열립니다.");
        return;
      }

      try {
        await hubBridge.openPath(file.path);
        showToast(`실행 중: ${file.name}`);
      } catch (err) {
        showToast(`실행 오류: ${getErrorMessage(err)}`, "warn");
      }
    }

    async function revealFileLocation(file) {
      if (!file) return;
      if (file.isDemo || !hubBridge.isTauri) {
        copyTextSafe(file.path);
        showToast("브라우저 보안 제한으로 탐색기를 직접 열 수 없어 경로를 클립보드에 복사했습니다.", "warn");
        return;
      }

      try {
        await hubBridge.revealInFolder(file.path);
        showToast(`폴더 위치 열기: ${file.folderName}`);
      } catch (err) {
        const reason = getErrorMessage(err);
        const parentDir = parentDirPath(file.path);
        // hub_reveal_in_folder 커맨드 미등록/호스트 미중계 시 상위 폴더 직접 오픈으로 폴백
        if (parentDir) {
          try {
            await hubBridge.openPath(parentDir);
            showToast(`상위 폴더 열기: ${file.folderName}`);
            return;
          } catch (_) {}
        }
        showToast(`폴더 열기 오류: ${reason}`, "warn");
      }
    }

    async function readBinaryData(file) {
      if (hubBridge.isTauri) {
        const b64 = await hubBridge.readFileBase64(file.path);
        return base64ToArrayBuffer(b64);
      } else if (file.handle) {
        const f = await file.handle.getFile();
        return await f.arrayBuffer();
      }
      throw new Error("파일 읽기 API를 찾을 수 없습니다.");
    }

    // =========================================================================
    // 7. 파일 해시태그 관리
    // =========================================================================
    function getFileTags(filePath) {
      return state.tagsMap[filePath] || [];
    }

    function getAllUniqueTags() {
      const set = new Set();
      Object.values(state.tagsMap).forEach(arr => {
        if (Array.isArray(arr)) arr.forEach(t => set.add(t));
      });
      return [...set];
    }

    function addTagToFile(file, rawTag) {
      if (!file) return;
      const clean = rawTag.trim().replace(/^#+/, "").replace(/\s+/g, "_");
      if (!clean) return;
      const current = getFileTags(file.path);
      if (current.includes(clean)) {
        showToast(`이미 '#${clean}' 태그가 등록되어 있습니다.`, "warn");
        return;
      }
      state.tagsMap[file.path] = [...current, clean];
      buildSearchIndex(file);
      saveState();
      renderPreviewTags(file);
      renderQuickTagBar();
      renderFiles();
      showToast(`'#${clean}' 태그가 추가되었습니다.`);
    }

    function removeTagFromFile(file, tagToRemove) {
      if (!file) return;
      const updated = getFileTags(file.path).filter(t => t !== tagToRemove);
      if (updated.length === 0) delete state.tagsMap[file.path];
      else state.tagsMap[file.path] = updated;
      buildSearchIndex(file);
      saveState();
      renderPreviewTags(file);
      renderQuickTagBar();
      renderFiles();
    }

    function renderPreviewTags(file) {
      const listEl = document.getElementById("pvTagList");
      const suggestEl = document.getElementById("pvSuggestedTags");
      const tags = getFileTags(file.path);

      if (tags.length === 0) {
        listEl.innerHTML = `<span class="text-[11px] text-zal-dim">등록된 태그 없음</span>`;
      } else {
        listEl.innerHTML = tags.map(tag => `
          <span class="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-sky-500/15 border border-sky-500/35 text-sky-300 font-mono text-[10.5px]">
            <span>#${escapeHtml(tag)}</span>
            <button data-del-tag="${escapeHtml(tag)}" class="hover:text-rose-400 text-[10px] ml-0.5">✕</button>
          </span>
        `).join("");
        listEl.querySelectorAll("button[data-del-tag]").forEach(btn => {
          btn.onclick = () => removeTagFromFile(file, btn.dataset.delTag);
        });
      }

      const allTags = [...new Set(["견적서", "발주서", "계약서", "거래명세서", "세금계산서", "보고서", ...getAllUniqueTags()])].filter(t => !tags.includes(t)).slice(0, 10);
      if (allTags.length === 0) {
        suggestEl.classList.add("hidden");
        suggestEl.classList.remove("flex");
      } else {
        suggestEl.classList.remove("hidden");
        suggestEl.classList.add("flex");
        suggestEl.innerHTML = `<span class="font-mono text-[9.5px] text-zal-dim mr-0.5">빠른 태그</span>` + allTags.map(t => `
          <button data-add-suggest="${escapeHtml(t)}" class="px-1.5 py-0.5 rounded bg-[#0B0D10] border border-zal-border hover:border-sky-500/50 text-zal-muted hover:text-sky-300 font-mono text-[10px] transition">
            +#${escapeHtml(t)}
          </button>
        `).join("");
        suggestEl.querySelectorAll("button[data-add-suggest]").forEach(btn => {
          btn.onclick = () => addTagToFile(file, btn.dataset.addSuggest);
        });
      }
    }

    function renderQuickTagBar() {
      const bar = document.getElementById("quickTagBar");
      const allTags = getAllUniqueTags();
      if (allTags.length === 0) {
        bar.classList.add("hidden");
        bar.classList.remove("flex");
        return;
      }

      bar.classList.remove("hidden");
      bar.classList.add("flex");
      const currentSearch = state.search.trim().toLowerCase();

      bar.innerHTML = `<span class="font-mono text-[10px] text-zal-dim mr-1">TAGS:</span>` + allTags.map(tag => {
        const isActive = currentSearch === `#${tag.toLowerCase()}`;
        return `
          <button data-quick-tag="${escapeHtml(tag)}" class="px-2 py-0.5 rounded font-mono text-[10.5px] transition ${
            isActive
              ? "bg-sky-500 text-[#0B0D10] font-bold"
              : "bg-zal-card border border-zal-border text-zal-muted hover:text-sky-300 hover:border-sky-500/40"
          }">
            #${escapeHtml(tag)}
          </button>
        `;
      }).join("");

      bar.querySelectorAll("button[data-quick-tag]").forEach(btn => {
        btn.onclick = () => {
          const target = `#${btn.dataset.quickTag}`;
          const searchInput = document.getElementById("searchInput");
          const searchClear = document.getElementById("searchClear");
          if (state.search.trim().toLowerCase() === target.toLowerCase()) {
            state.search = "";
            searchInput.value = "";
            searchClear.classList.add("hidden");
          } else {
            state.search = target;
            searchInput.value = target;
            searchClear.classList.remove("hidden");
          }
          renderQuickTagBar();
          renderFiles();
        };
      });
    }

    // =========================================================================
    // 8. 핀 고정, 미리보기 및 1건씩 연속 정리(휴지통 이동)
    // =========================================================================
    function togglePin(file) {
      if (state.pinned.has(file.path)) {
        state.pinned.delete(file.path);
      } else {
        state.pinned.add(file.path);
        // 핀 고정 시 삭제 대기 상태 즉시 해제
        if (state.deleteArmedFileId === file.id) resetDeleteArmState();
      }
      saveState();
      updateCounts();
      renderFiles();
      if (state.selectedFile && state.selectedFile.id === file.id) {
        updatePreviewActionControls(file);
      }
    }

    function revokeCurrentPreviewBlob() {
      if (state.currentBlobUrl) {
        URL.revokeObjectURL(state.currentBlobUrl);
        state.currentBlobUrl = null;
      }
    }

    function resetDeleteArmState() {
      if (state.deleteArmTimer) {
        clearTimeout(state.deleteArmTimer);
        state.deleteArmTimer = null;
      }
      state.deleteArmedFileId = null;
      if (state.selectedFile) {
        updatePreviewActionControls(state.selectedFile);
      }
    }

    // 미리보기 상단 핀/삭제/이전·다음 버튼 상태 동기화
    function updatePreviewActionControls(file) {
      if (!file) return;

      const isPinned = state.pinned.has(file.path);
      const starBtn = document.getElementById("btnPvStar");
      starBtn.classList.toggle("text-amber-400", isPinned);
      starBtn.classList.toggle("text-zal-muted", !isPinned);

      const delBtn = document.getElementById("btnPvDelete");
      const isArmed = state.deleteArmedFileId === file.id && !isPinned;

      if (state.isDeleting) {
        delBtn.disabled = true;
        delBtn.className = "h-8 px-2.5 rounded bg-rose-950 border border-rose-800 text-rose-300 font-bold text-[11px] flex items-center justify-center shrink-0 cursor-wait";
        delBtn.textContent = "이동 중...";
      } else if (isPinned) {
        delBtn.disabled = false;
        delBtn.className = "h-8 w-8 rounded bg-[#0E1116] border border-zal-border text-zal-dim opacity-55 hover:opacity-80 flex items-center justify-center text-xs transition shrink-0";
        delBtn.title = "핀 고정(★)된 문서는 삭제가 잠겨 있습니다";
        delBtn.textContent = "🔒";
      } else if (isArmed) {
        delBtn.disabled = false;
        delBtn.className = "h-8 px-2.5 rounded bg-rose-600 hover:bg-rose-500 border border-rose-400 text-white font-bold text-[11px] flex items-center justify-center gap-1 shadow-[0_0_12px_rgba(244,63,94,0.4)] transition shrink-0";
        delBtn.title = "한 번 더 클릭하면 휴지통으로 이동합니다";
        delBtn.textContent = "휴지통 이동 확인";
      } else {
        delBtn.disabled = false;
        delBtn.className = "h-8 w-8 rounded bg-zal-card border border-zal-borderLight hover:border-rose-500/60 text-zal-muted hover:text-rose-400 flex items-center justify-center text-xs transition shrink-0";
        delBtn.title = "휴지통으로 이동 (Delete)";
        delBtn.textContent = "🗑";
      }

      // 현재 필터링된 목록 기준 이전/다음 탐색 버튼 갱신
      const list = getFilteredFiles();
      const idx = list.findIndex(f => f.id === file.id);
      const navLabel = document.getElementById("pvNavIndex");
      const btnPrev = document.getElementById("btnPvPrev");
      const btnNext = document.getElementById("btnPvNext");

      if (idx === -1 || list.length === 0) {
        navLabel.textContent = `- / ${list.length}`;
        btnPrev.disabled = true;
        btnNext.disabled = true;
      } else {
        navLabel.textContent = `${idx + 1} / ${list.length}`;
        btnPrev.disabled = idx <= 0;
        btnNext.disabled = idx >= list.length - 1;
      }
    }
