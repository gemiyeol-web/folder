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
      tr.title = state.activeSmarts.has("dup") ? "클릭하여 복사본 비교" : "Ctrl + 클릭으로 여러 문서 선택";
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
      return tr;
    }

    function createGridCardElement(file) {
      const isSelected = pickedPaths.has(file.path) || state.selectedFile && state.selectedFile.id === file.id;
      const isPinned = state.pinned.has(file.path);
      const isDup = state.activeSmarts.has("dup");
      const fileTags = getFileTags(file.path);
      const meta = getCategoryMeta(file.category);

      const card = document.createElement("div");
      card.dataset.fileId = file.id;
      card.dataset.docPath = file.path;
      card.style.setProperty("--cat-color", meta.color);
      const title=file.ext && file.name.toLowerCase().endsWith('.'+file.ext.toLowerCase())
        ? file.name.slice(0,-file.ext.length-1) : file.name;
      card.className = 'file-item-node file-card'+(isSelected?' is-selected':'');
      card.title = file.name + (isDup?' · 클릭하여 복사본 비교':' · Ctrl + 클릭으로 여러 문서 선택');
      const tags = fileTags.map(t=>'<span data-card-tag="'+escapeHtml(t)+'">#'+escapeHtml(t)+'</span>').join('');
      card.innerHTML = `
        <div class="doc-source">
          <svg aria-hidden="true" viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"><path d="M3 6a2 2 0 0 1 2-2h5l3 3h6a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2Z"/></svg>
          <span title="${escapeHtml(file.path)}">${escapeHtml(file.folderName)}</span>
          <div class="doc-file-tools"><button type="button" aria-label="문서 고정" aria-pressed="${isPinned}" class="pin-btn">★</button></div>
        </div>
        <div class="doc-identity">
          <div class="doc-extension" aria-hidden="true">${escapeHtml((file.ext||'FILE').toUpperCase())}</div>
          <h3 class="file-card-title" aria-label="${escapeHtml(file.name)}">${escapeHtml(title)}</h3>
        </div>
        ${tags?'<div class="doc-card-tags">'+tags+'</div>':''}
        <div class="doc-card-info"><span>수정 ${formatDate(file.mtime)}</span>${pinnedLabel(isPinned)}<b>${formatBytes(file.size)}</b></div>
      `;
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

      for(let i=state.renderedCount;i<end;i++) frag.appendChild(createGridCardElement(list[i]));
      host.appendChild(frag);
      state.renderedCount = end;
    }

    function renderFiles() {
      const matches = getDateAndSearchMatchedFiles();
      const scopedCount = matches.length;
      const files = getFilteredFiles(matches);
      if (state.dateRange !== "all" && state.selectedFile && !files.some(f => f.id === state.selectedFile.id)) closeQuickPreview();
      if (pickedPaths.size) clearPicked();
      state.currentFilteredList = files;
      state.renderedCount = 0;

      const container = document.getElementById("filesContainer");
      const oldBody=container.querySelector("tbody#filesRenderHost");
      if(oldBody) deskRows.clear(oldBody);
      bindFileActions(container, files);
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
        state.renderedCount=files.length;
        deskRows.render(wrap.querySelector("tbody"),files,createListRowElement,56);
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

    // One handler per container instead of a separate closure per action and file.
    function bindFileActions(host,files) {
      const byPath = new Map(files.map(file => [String(file.path),file]));
      const target = e => byPath.get(e.target.closest('.file-item-node')?.dataset.docPath);
      host.onclick = e => {
        const file=target(e);
        if (!file) return;
        const el=e.target;
        if (e.ctrlKey || e.metaKey) {
          e.preventDefault(); e.stopPropagation(); pickDocument(file); return;
        }
        const tag=el.closest('[data-card-tag]');
        if (tag) {
          clearTimeout(state.searchDebounceTimer);
          state.search='#'+tag.dataset.cardTag;
          document.getElementById('searchInput').value=state.search;
          document.getElementById('searchClear').classList.remove('hidden');
          updateCounts(); renderQuickTagBar(); renderFiles();
        } else if (el.closest('.pin-btn')) togglePin(file);
        else if (el.closest('.row-folder-btn')) revealFileLocation(file);
        else if (el.closest('.open-native-btn')) openNativeApp(file);
        else if (state.activeSmarts.has('dup')) reviewDuplicates(file);
        else if (pickedPaths.has(file.path)) pickDocument(file);
        else if (state.selectedFile?.path === file.path) closeQuickPreview();
        else openQuickPreview(file);
      };
      host.ondblclick = e => {
        const file=target(e);
        if (!state.activeSmarts.has("dup") && file && !e.ctrlKey && !e.metaKey && !e.target.closest('button,[data-card-tag]')) openNativeApp(file);
      };
    }
