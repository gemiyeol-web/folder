function updateCounts() {
      renderFilterBar();
    }

    // 전체 목록 재렌더링 없이 선택 상태 클래스만 즉시 교체
    function syncSelectedFileVisuals(prevId, nextId) {
      const container = document.getElementById("filesContainer");
      if (!container) return;
      const items = container.querySelectorAll(".file-item-node");
      for (let i = 0; i < items.length; i++) {
        const el = items[i];
        const fid = el.dataset.fileId;
        if (prevId && fid === prevId) el.classList.remove("is-selected");
        if (nextId && fid === nextId) el.classList.add("is-selected");
      }
    }

    function pinnedLabel(pinned) {
      return pinned && state.dateRange !== 'all'
        ? '<span class="doc-pinned" title="고정 문서는 기간에 상관없이 표시됩니다">고정</span>' : '';
    }

    function createListRowElement(file) {
      const isSelected = pickedPaths.has(file.path) || state.selectedFile && state.selectedFile.id === file.id;
      const isPinned = state.pinned.has(file.path);
      const fileTags = getFileTags(file.path);
      const meta = getCategoryMeta(file.category);

      const tr = document.createElement("tr");
      tr.dataset.fileId = file.id;
      tr.dataset.docPath = file.path;
      tr.title = "Ctrl + 클릭으로 여러 문서 선택";
      tr.addEventListener("click", e => {
        if (e.ctrlKey || e.metaKey) {
          e.preventDefault();
          e.stopImmediatePropagation();
          pickDocument(file);
        }
      }, true);
      tr.style.setProperty("--cat-color", meta.color);
      tr.className = `file-item-node file-row cursor-pointer ${isSelected ? "is-selected" : ""}`;
      tr.innerHTML = `
        <td class="py-2.5 px-3 text-center">
          <button aria-label="문서 고정" aria-pressed="${isPinned}" class="pin-btn text-sm ${isPinned ? "text-amber-400" : "text-zal-dim hover:text-amber-300"}">★</button>
        </td>
        <td class="py-2.5 px-3">
          <div class="flex items-center gap-2 flex-wrap">
            <span class="font-mono text-[10px] font-bold px-1.5 py-0.5 rounded border uppercase" style="background:${hexToRgba(meta.color, 0.16)}; color:${meta.color}; border-color:${hexToRgba(meta.color, 0.35)}">${escapeHtml(file.ext || "FILE")}</span>
            <span class="file-row-title font-semibold text-white transition-colors">${escapeHtml(file.name)}</span>
            ${fileTags.map(t => `<span class="px-1.5 py-0.2 rounded bg-sky-500/10 border border-sky-500/25 text-sky-300 font-mono text-[10px]">#${escapeHtml(t)}</span>`).join("")}
          </div>
        </td>
        <td class="py-2.5 px-3">
          <button class="row-folder-btn font-mono text-[11px] text-zal-muted hover:text-sky-300 hover:underline truncate max-w-[130px] text-left" title="클릭하여 폴더 위치 열기">📁 ${escapeHtml(file.folderName)}</button>
        </td>
        <td class="py-2.5 px-3 font-mono text-[11px] text-zal-muted">${formatBytes(file.size)}</td>
        <td class="py-2.5 px-3 font-mono text-[11px] text-zal-muted">${formatDate(file.mtime)} ${pinnedLabel(isPinned)}</td>
        <td class="py-2.5 px-3 text-right">
          <button class="open-native-btn px-2.5 py-1 rounded bg-white text-[#0B0D10] font-bold text-[10.5px] hover:bg-slate-200">열기</button>
        </td>
      `;
      tr.querySelector(".pin-btn").onclick = e => { e.stopPropagation(); togglePin(file); };
      tr.querySelector(".row-folder-btn").onclick = e => { e.stopPropagation(); revealFileLocation(file); };
      tr.querySelector(".open-native-btn").onclick = e => { e.stopPropagation(); openNativeApp(file); };
      tr.onclick = () => openQuickPreview(file);
      tr.ondblclick = e => { if (!e.ctrlKey && !e.metaKey) openNativeApp(file); };
      return tr;
    }

    function createGridCardElement(file) {
      const isCompact5 = state.gridCols === 5;
      const isMedium4 = state.gridCols === 4;
      const isSelected = pickedPaths.has(file.path) || state.selectedFile && state.selectedFile.id === file.id;
      const isPinned = state.pinned.has(file.path);
      const isDup = isDuplicatePattern(file.name);
      const fileTags = getFileTags(file.path);
      const meta = getCategoryMeta(file.category);

      const cardPadClass = isCompact5 ? "p-3 gap-2.5" : isMedium4 ? "p-3.5 gap-3" : "p-4 gap-3.5";
      const iconSizeClass = isCompact5 ? "w-9 h-9 text-[10px]" : isMedium4 ? "w-10 h-10 text-[10.5px]" : "w-11 h-11 text-[11px]";
      const titleSizeClass = isCompact5 ? "text-[12.5px]" : isMedium4 ? "text-[13px]" : "text-[14px]";
      const actionBtnClass = isCompact5 ? "h-7 text-[10.5px]" : "h-8 text-[11px]";
      const previewBtnClass = isCompact5 ? "h-7 w-7 text-[11px]" : "h-8 w-8 text-xs";

      const card = document.createElement("div");
      card.dataset.fileId = file.id;
      card.dataset.docPath = file.path;
      card.title = "Ctrl + 클릭으로 여러 문서 선택";
      card.addEventListener("click", e => {
        if (e.ctrlKey || e.metaKey) {
          e.preventDefault();
          e.stopImmediatePropagation();
          pickDocument(file);
        }
      }, true);
      card.style.setProperty("--cat-color", meta.color);
      card.style.setProperty("--cat-glow", hexToRgba(meta.color, 0.24));
      card.className = `file-item-node file-card rounded-md ${cardPadClass} flex flex-col justify-between cursor-pointer ${isSelected ? "is-selected" : ""}`;

      const tagsHtml = fileTags.length > 0
        ? `<div class="flex items-center gap-1 flex-wrap mt-1">
            ${fileTags.map(t => `<span data-card-tag="${escapeHtml(t)}" class="px-1.5 py-0.5 rounded bg-sky-500/10 border border-sky-500/25 text-sky-300 hover:bg-sky-500/25 font-mono text-[10px]">#${escapeHtml(t)}</span>`).join("")}
          </div>`
        : "";

      card.innerHTML = `
        <div class="flex flex-col ${isCompact5 ? "gap-2" : "gap-3"}">
          <div class="flex items-center justify-between gap-1.5">
            <div class="flex items-center gap-1.5 min-w-0">
              <span class="font-mono text-[10px] font-bold text-zal-muted uppercase shrink-0">${escapeHtml(file.ext || "FILE")}</span>
              <span class="text-zal-dim">·</span>
              <button class="card-folder-btn font-mono text-[10px] text-zal-muted hover:text-sky-300 hover:underline truncate text-left" title="클릭하여 탐색기에서 폴더 위치 열기">📁 ${escapeHtml(file.folderName)}</button>
            </div>
            <div class="doc-file-tools flex items-center gap-1 shrink-0">
              ${isDup ? `<span class="font-mono text-[9px] px-1.5 py-0.5 rounded bg-rose-500/15 border border-rose-500/30 text-rose-400">중복 의심</span>` : ""}
              <button aria-label="문서 고정" aria-pressed="${isPinned}" class="pin-btn h-6 w-6 rounded bg-[#0E1116] border border-zal-border hover:border-amber-500/50 flex items-center justify-center text-xs ${
                isPinned ? "text-amber-400" : "text-zal-dim hover:text-amber-300"
              }" title="핀 고정">★</button>
            </div>
          </div>

          <div class="flex items-start ${isCompact5 ? "gap-2.5" : "gap-3"}">
            <div class="${iconSizeClass} rounded-lg flex items-center justify-center font-mono font-extrabold text-white shrink-0 shadow-md" style="background: linear-gradient(135deg, ${meta.color}, ${hexToRgba(meta.color, 0.72)})">
              ${escapeHtml((file.ext || meta.label).toUpperCase().slice(0, 4))}
            </div>
            <div class="min-w-0 flex-1">
              <h3 class="file-card-title font-bold text-white ${titleSizeClass} leading-snug line-clamp-2 break-all transition-colors" title="${escapeHtml(file.name)}">
                ${escapeHtml(file.name)}
              </h3>
              <div class="mt-1 flex items-center gap-1.5 font-mono text-[10px] text-zal-muted flex-wrap">
                <span class="px-1.5 py-0.2 rounded bg-[#0E1116] border border-zal-border text-[9.5px] uppercase" style="color:${meta.color}">${escapeHtml(meta.label)}</span>
                <span>${formatBytes(file.size)}</span>
              </div>
              ${tagsHtml}
            </div>
          </div>
        </div>

        <div class="flex flex-col ${isCompact5 ? "gap-2" : "gap-2.5"} pt-1">
          <div class="font-mono text-[10px] text-zal-muted leading-relaxed truncate">
            <div>수정일 ${formatDate(file.mtime)} ${pinnedLabel(isPinned)}</div>
          </div>
          <div class="flex items-center gap-1.5">
            <button class="card-open-btn flex-1 ${actionBtnClass} rounded bg-[#0E1116] hover:bg-white text-white hover:text-[#0B0D10] border border-zal-borderLight font-mono font-bold tracking-wider transition">
열기
            </button>
            <button class="card-folder-icon-btn ${previewBtnClass} rounded bg-[#0E1116] hover:bg-zal-border text-zal-muted hover:text-sky-300 border border-zal-border flex items-center justify-center transition" title="폴더 위치 열기">
              📂
            </button>
            <button class="card-preview-btn ${previewBtnClass} rounded bg-[#0E1116] hover:bg-zal-border text-zal-muted hover:text-white border border-zal-border flex items-center justify-center transition" title="우측 미리보기 열기">
              👁
            </button>
          </div>
        </div>
      `;

      card.querySelector(".pin-btn").onclick = e => { e.stopPropagation(); togglePin(file); };
      card.querySelector(".card-folder-btn").onclick = e => { e.stopPropagation(); revealFileLocation(file); };
      card.querySelector(".card-folder-icon-btn").onclick = e => { e.stopPropagation(); revealFileLocation(file); };
      card.querySelector(".card-open-btn").onclick = e => { e.stopPropagation(); openNativeApp(file); };
      card.querySelector(".card-preview-btn").onclick = e => { e.stopPropagation(); openQuickPreview(file); };
      card.querySelectorAll("[data-card-tag]").forEach(tagEl => {
        tagEl.onclick = e => {
          e.stopPropagation();
          const searchInput = document.getElementById("searchInput");
          const searchClear = document.getElementById("searchClear");
          state.search = `#${tagEl.dataset.cardTag}`;
          searchInput.value = state.search;
          searchClear.classList.remove("hidden");
          renderQuickTagBar();
          renderFiles();
        };
      });
      card.onclick = () => openQuickPreview(file);
      card.ondblclick = e => { if (!e.ctrlKey && !e.metaKey) openNativeApp(file); };
      return card;
    }

    // 점진적 청크 렌더링: 대량 파일도 60개씩 즉시 끊김 없이 출력
    function appendNextFileBatch(batchSize = RENDER_BATCH_SIZE) {
      const list = state.currentFilteredList;
      if (state.renderedCount >= list.length) return;

      const host = document.getElementById("filesRenderHost");
      if (!host) return;

      const end = Math.min(state.renderedCount + batchSize, list.length);
      const frag = document.createDocumentFragment();

      if (state.viewMode === "list") {
        for (let i = state.renderedCount; i < end; i++) {
          frag.appendChild(createListRowElement(list[i]));
        }
      } else {
        for (let i = state.renderedCount; i < end; i++) {
          frag.appendChild(createGridCardElement(list[i]));
        }
      }

      host.appendChild(frag);
      state.renderedCount = end;
    }

    function renderFiles() {
      const scopedCount = getDateAndSearchMatchedFiles().length;
      const files = getFilteredFiles();
      if (state.dateRange !== "all" && state.selectedFile && !files.some(f => f.id === state.selectedFile.id)) closeQuickPreview();
      if (pickedPaths.size) clearPicked();
      state.currentFilteredList = files;
      state.renderedCount = 0;

      const container = document.getElementById("filesContainer");
      const scrollArea = document.getElementById("mainScrollArea");
if(window.scrollY>0)window.scrollTo(0,0);

      document.getElementById("fileCountSummary").textContent = `문서 ${files.length} / ${scopedCount}건`;

      if (state.selectedFile) {
        updatePreviewActionControls(state.selectedFile);
      }

      if (files.length === 0) {
        container.innerHTML = `
          <div class="h-64 flex flex-col items-center justify-center text-center border border-dashed border-zal-border rounded-lg bg-[#0E1116]/60 p-6">
            <div class="font-mono text-xs text-zal-muted mb-1">NO MATCHING DOCUMENTS</div>
            <div class="text-xs text-zal-dim">필터 조합이나 검색어를 변경하거나 상단 [⚙ 설정]에서 로컬 폴더 및 문서 카테고리를 확인해 주세요.</div>
          </div>
        `;
        return;
      }

      if (state.viewMode === "list") {
        const wrap = document.createElement("div");
        wrap.className = "border border-zal-border rounded-lg overflow-hidden bg-zal-card";
        wrap.innerHTML = `
          <table class="w-full text-left border-collapse text-[12.5px]">
            <thead>
              <tr class="bg-[#161B24] border-b border-zal-border font-mono text-[10.5px] text-zal-muted">
                <th class="py-2.5 px-3 w-10 text-center">PIN</th>
                <th class="py-2.5 px-3">파일명 및 태그</th>
                <th class="py-2.5 px-3 w-36">원본 폴더</th>
                <th class="py-2.5 px-3 w-24">크기</th>
                <th class="py-2.5 px-3 w-36">수정일</th>
                <th class="py-2.5 px-3 w-24 text-right">작업</th>
              </tr>
            </thead>
            <tbody id="filesRenderHost" class="divide-y divide-zal-border/70"></tbody>
          </table>
        `;
        container.innerHTML = "";
        container.appendChild(wrap);
        appendNextFileBatch(RENDER_BATCH_SIZE);
        return;
      }

      const gridColClasses = {
        3: "grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5",
        4: "grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3",
        5: "grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-2.5"
      };

      const grid = document.createElement("div");
      grid.id = "filesRenderHost";
      grid.className = gridColClasses[state.gridCols] || gridColClasses[3];grid.style.setProperty('--cols',state.gridCols);

      container.innerHTML = "";
      container.appendChild(grid);
      appendNextFileBatch(RENDER_BATCH_SIZE);
    }

    // =========================================================================
    // 10. 설정 모달 & 상태 표시줄
    // =========================================================================
    