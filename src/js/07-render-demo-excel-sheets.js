function renderDemoExcelSheets(sheetsObj, container) {
      const names = Object.keys(sheetsObj);
      if (!names.length) {
        container.innerHTML = `<div class="m-auto text-xs text-zal-muted">시트 데이터가 비어 있습니다.</div>`;
        return;
      }

      container.innerHTML = `
        <div id="pvExcelTabs" class="flex items-center gap-1.5 mb-2.5 overflow-x-auto no-scrollbar shrink-0"></div>
        <div id="pvExcelTableHost" class="flex-1 overflow-auto border border-zal-border rounded bg-[#0E1116]"></div>
      `;

      const tabsEl = container.querySelector("#pvExcelTabs");
      const tableHost = container.querySelector("#pvExcelTableHost");

      function renderSheet(name) {
        tabsEl.querySelectorAll("button").forEach(b => {
          const active = b.dataset.sheet === name;
          b.className = active
            ? "px-2.5 py-1 rounded bg-emerald-500/20 border border-emerald-500/50 text-emerald-300 font-mono text-[11px] font-bold shrink-0"
            : "px-2.5 py-1 rounded bg-zal-card border border-zal-border text-zal-muted hover:text-white font-mono text-[11px] shrink-0";
        });

        const rows = (sheetsObj[name] || []).slice(0, 150);
        if (!rows.length) {
          tableHost.innerHTML = `<div class="p-4 text-xs text-zal-muted">데이터가 없는 시트입니다.</div>`;
          return;
        }

        let html = `<table class="excel-preview-table"><tbody>`;
        rows.forEach((row, rIdx) => {
          html += `<tr>`;
          row.slice(0, 20).forEach(cell => {
            const tag = rIdx === 0 ? "th" : "td";
            html += `<${tag}>${escapeHtml(cell)}</${tag}>`;
          });
          html += `</tr>`;
        });
        html += `</tbody></table>`;
        tableHost.innerHTML = html;
      }

      names.forEach(name => {
        const btn = document.createElement("button");
        btn.dataset.sheet = name;
        btn.textContent = name;
        btn.onclick = () => renderSheet(name);
        tabsEl.appendChild(btn);
      });
      renderSheet(names[0]);
    }

    function renderJsonPreview(rawText, container) {
      let formatted = rawText;
      let validBadge = `<span class="font-mono text-[10px] px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-400 border border-emerald-500/30">VALID JSON</span>`;
      try {
        formatted = JSON.stringify(JSON.parse(rawText), null, 2);
      } catch (_) {
        validBadge = `<span class="font-mono text-[10px] px-2 py-0.5 rounded bg-amber-500/15 text-amber-400 border border-amber-500/30">RAW TEXT</span>`;
      }
      container.innerHTML = `
        <div class="flex items-center justify-between mb-2 shrink-0">
          ${validBadge}
          <button id="btnCopyJsonContent" class="px-2 py-0.5 rounded bg-zal-card border border-zal-border hover:border-sky-500 text-[11px] text-zal-text">내용 복사</button>
        </div>
        <div class="flex-1 overflow-auto bg-[#0E1116] border border-zal-border rounded p-3">
          <pre class="code-preview-pre">${escapeHtml(formatted.slice(0, 80000))}</pre>
        </div>
      `;
      container.querySelector("#btnCopyJsonContent").onclick = () => {
        copyTextSafe(formatted);
        showToast("JSON 내용이 복사되었습니다.");
      };
    }

    function renderHtmlPreview(rawHtml, container) {
      container.innerHTML = `
        <div class="flex items-center justify-between mb-2 shrink-0">
          <div class="flex items-center gap-1.5">
            <button id="btnHtmlRenderMode" class="px-2.5 py-1 rounded bg-orange-500/20 border border-orange-500/50 text-orange-300 font-mono text-[11px] font-bold">화면 렌더링</button>
            <button id="btnHtmlCodeMode" class="px-2.5 py-1 rounded bg-zal-card border border-zal-border text-zal-muted hover:text-white font-mono text-[11px]">소스 코드</button>
          </div>
          <span class="font-mono text-[10px] text-zal-dim">SANDBOXED PREVIEW</span>
        </div>
        <div id="htmlPreviewHost" class="flex-1 overflow-hidden bg-white rounded border border-zal-border"></div>
      `;
      const host = container.querySelector("#htmlPreviewHost");
      const btnRender = container.querySelector("#btnHtmlRenderMode");
      const btnCode = container.querySelector("#btnHtmlCodeMode");

      function showRender() {
        btnRender.className = "px-2.5 py-1 rounded bg-orange-500/20 border border-orange-500/50 text-orange-300 font-mono text-[11px] font-bold";
        btnCode.className = "px-2.5 py-1 rounded bg-zal-card border border-zal-border text-zal-muted hover:text-white font-mono text-[11px]";
        host.className = "flex-1 overflow-hidden bg-white rounded border border-zal-border";
        host.innerHTML = `<iframe sandbox="allow-scripts" class="w-full h-full border-none"></iframe>`;
        host.querySelector("iframe").srcdoc = rawHtml;
      }

      function showCode() {
        btnCode.className = "px-2.5 py-1 rounded bg-orange-500/20 border border-orange-500/50 text-orange-300 font-mono text-[11px] font-bold";
        btnRender.className = "px-2.5 py-1 rounded bg-zal-card border border-zal-border text-zal-muted hover:text-white font-mono text-[11px]";
        host.className = "flex-1 overflow-auto bg-[#0E1116] rounded border border-zal-border p-3";
        host.innerHTML = `<pre class="code-preview-pre">${escapeHtml(rawHtml.slice(0, 80000))}</pre>`;
      }

      btnRender.onclick = showRender;
      btnCode.onclick = showCode;
      showRender();
    }

    // =========================================================================
    // 9. 필터링, 정렬 및 렌더링
    // =========================================================================
    function getVisibleBaseFiles() {
      return state.allFiles.filter(f => {
        if (isSystemOrJunkFile(f.name, f.ext)) return false;
        if (state.onlyRegisteredDocs && f.category === "other") return false;
        return true;
      });
    }

    function localMidnight(ms) {
      const d = new Date(ms);
      return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
    }

    let todayTimer;
    function scheduleTodayRefresh() {
      clearTimeout(todayTimer);
      if (state.dateRange !== "today") return;
      const now = Date.now();
      const start = localMidnight(now);
      const end = new Date(start);
      end.setDate(end.getDate() + 1);
      todayTimer = setTimeout(() => {
        if (state.dateRange !== "today") return;
        scheduleTodayRefresh();
        updateCounts();
        renderFiles();
      }, end.getTime() - now + 50);
    }

    // 기간 필터 및 검색어 조건이 반영된 기준 목록 (카테고리 카운트 및 최종 필터 공용)
    function getDateAndSearchMatchedFiles() {
      const now = Date.now();
      const dayMs = 86400000;
      const todayStart = localMidnight(now);
      const rawQ = state.search.trim().toLowerCase();
      const isTagOnlySearch = rawQ.startsWith("#") && rawQ.length > 1;
      const cleanQ = rawQ.replace(/^#+/, "");

      return getVisibleBaseFiles()
        .filter(f => {
          // 고정 문서는 기간을 무시하되 검색과 유형 필터는 그대로 적용한다.
          if (state.pinned.has(f.path)) return true;
          if (state.dateRange === "today") return f.mtime >= todayStart && f.mtime <= now;
          if (state.dateRange === "7d") return now - f.mtime < dayMs * 7;
          if (state.dateRange === "30d") return now - f.mtime < dayMs * 30;
          return true;
        })
        .filter(f => {
          if (!cleanQ) return true;
          if (isTagOnlySearch) {
            const fileTags = getFileTags(f.path);
            return fileTags.some(t => t.toLowerCase().includes(cleanQ));
          }
          if (!f._searchIndex) buildSearchIndex(f);
          return f._searchIndex.includes(cleanQ);
        });
    }

    function getFilteredFiles(matches=getDateAndSearchMatchedFiles()) {
      const groups=state.activeSmarts.has("dup") ? duplicateGroups() : null;
      return matches
        .filter(f => {
          if (state.activeCategories.size > 0 && !state.activeCategories.has(f.category)) return false;
          if (state.activeSmarts.has("pinned") && !state.pinned.has(f.path)) return false;
          if (groups && !(groups.get(duplicateKey(f.name))?.size>1)) return false;
          return true;
        })
        .sort((a, b) => {
          if (state.sortBy === "mtime-desc") return b.mtime - a.mtime;
          if (state.sortBy === "name-asc") return a.name.localeCompare(b.name, "ko");
          if (state.sortBy === "size-desc") return b.size - a.size;
          if (state.sortBy === "folder-asc") return a.folderName.localeCompare(b.folderName, "ko");
          return 0;
        });
    }

    function getCategoryCounts() {
      const matchedFiles = getDateAndSearchMatchedFiles();
      const groups=duplicateGroups();
      const counts = { all: matchedFiles.length, pinned: 0, dup: 0 };
      state.categories.forEach(c => { counts[c.id] = 0; });
      matchedFiles.forEach(f => {
        if (counts[f.category] !== undefined) counts[f.category]++;
        if (state.pinned.has(f.path)) counts.pinned++;
        if (groups.get(duplicateKey(f.name))?.size>1) counts.dup++;
      });
      return counts;
    }

    function renderFilterBar() {
      const group = document.getElementById("categoryFilterGroup");
      const counts = getCategoryCounts();
      const isAllActive = state.activeCategories.size === 0 && state.activeSmarts.size === 0;
      group.innerHTML = "";

      function toggleFilterItem(kind, id) {
        if (state.multiSelectFilter) {
          const targetSet = kind === "cat" ? state.activeCategories : state.activeSmarts;
          if (targetSet.has(id)) {
            targetSet.delete(id);
          } else {
            targetSet.add(id);
            state.lastSingleFilter = { kind, id };
          }
        } else {
          const wasAlreadyOnlyActive =
            (kind === "cat" && state.activeCategories.size === 1 && state.activeCategories.has(id) && state.activeSmarts.size === 0) ||
            (kind === "smart" && state.activeSmarts.size === 1 && state.activeSmarts.has(id) && state.activeCategories.size === 0);

          state.activeCategories.clear();
          state.activeSmarts.clear();

          if (!wasAlreadyOnlyActive) {
            if (kind === "cat") state.activeCategories.add(id);
            else state.activeSmarts.add(id);
            state.lastSingleFilter = { kind, id };
          } else {
            state.lastSingleFilter = null;
          }
        }
        renderFilterBar();
        renderFiles();
      }


const find=id=>document.getElementById(id);
find('allDocs').onclick=()=>{
 state.activeCategories.clear();state.activeSmarts.clear();state.lastSingleFilter=null;
 renderFilterBar();renderFiles()
};
find('pinnedDocs').onclick=()=>toggleFilterItem('smart','pinned');
find('dupDocs').onclick=()=>toggleFilterItem('smart','dup');
const selected=[...state.activeSmarts].pop();
['allDocs','pinnedDocs','dupDocs'].forEach((id,i)=>{
 const key=[undefined,'pinned','dup'][i];
 find(id).setAttribute('aria-current',selected===key?'page':'false');
 find(id).classList.toggle('secondary',state.activeSmarts.has(key)&&selected!==key);
});
[counts.all,counts.pinned,counts.dup].forEach((value,i)=>{
 find(['nAll','nPin','nDup'][i]).textContent=value.toLocaleString();
});
const miniTypes=find('miniTypes');
      const miniFocus=miniTypes.contains(document.activeElement)?document.activeElement.dataset.typeId:null;
      const miniButtons=new Map([...miniTypes.children].map(b=>[b.dataset.typeId,b]));
      const shortNames=new Map([['excel','XLS'],['word','DOC'],['ppt','PPT'],['pdf','PDF'],['img','IMG']]);
      const activeButtons=[];
      // 3. 문서 카테고리 버튼 (EXCEL, WORD, PPT, PDF, IMAGE ...)
      state.categories.filter(c => c.enabled).forEach(cat => {
        const active = state.activeCategories.has(cat.id);
        const catCount = counts[cat.id] || 0;
        const btn = document.createElement("button");
        btn.className = active
          ? "h-8 px-3 rounded bg-white text-[#0B0D10] font-mono text-[11.5px] font-bold tracking-tight flex items-center gap-1.5 transition"
          : `h-8 px-3 rounded bg-zal-card border border-zal-border ${catCount === 0 ? "text-zal-dim" : "text-zal-muted"} hover:text-white font-mono text-[11.5px] font-semibold flex items-center gap-1.5 transition`;
        btn.innerHTML = `
          <span class="w-2 h-2 rounded-full shrink-0" style="background:${cat.color}; opacity:${catCount === 0 && !active ? "0.45" : "1"}"></span>
          <span class="typeName">${escapeHtml(cat.label)}</span><span class="typeCount">${catCount}</span>
        `;
btn.setAttribute('aria-pressed',String(active));        btn.onclick = () => toggleFilterItem("cat", cat.id);
        group.appendChild(btn);
        const mini=miniButtons.get(cat.id)||document.createElement('button');
        mini.type='button';
        mini.dataset.typeId=cat.id;
        mini.style.setProperty('--type-color',cat.color);
        mini.textContent=shortNames.get(cat.id)||Array.from(cat.label).slice(0,3).join('');
        mini.title=cat.label+' · '+catCount.toLocaleString()+'건';
        mini.setAttribute('aria-label',mini.title);
        mini.setAttribute('aria-pressed',String(active));
        mini.onclick=btn.onclick;
        activeButtons.push(mini);
      });
      if(miniTypes.children.length!==activeButtons.length||activeButtons.some((b,i)=>b!==miniTypes.children[i])){
        miniTypes.replaceChildren(...activeButtons);
        if(miniFocus)miniButtons.get(miniFocus)?.focus({preventScroll:true});
      }
      window.refreshGlass?.(true);

      // 5. 다중 선택 토글 버튼
      const multiBtn = document.createElement("button");
      multiBtn.title = "켜면 여러 문서 형식을 동시에 선택하여 교차 필터링할 수 있습니다";
      multiBtn.className = state.multiSelectFilter
        ? "h-8 px-2.5 rounded bg-sky-500/20 border border-sky-400 text-sky-300 font-mono text-[11px] font-bold flex items-center gap-1 transition"
        : "h-8 px-2.5 rounded bg-zal-card border border-zal-border text-zal-muted hover:text-sky-300 hover:border-sky-500/50 font-mono text-[11px] font-semibold flex items-center gap-1 transition";
      multiBtn.innerHTML = `<span>☑</span><span>다중 선택</span>`;multiBtn.setAttribute('aria-pressed',String(state.multiSelectFilter));
      multiBtn.onclick = () => {
        state.multiSelectFilter = !state.multiSelectFilter;
        if (!state.multiSelectFilter) {
          const totalSelected = state.activeCategories.size + state.activeSmarts.size;
          if (totalSelected > 1) {
            let keep = state.lastSingleFilter;
            if (!keep || (keep.kind === "cat" && !state.activeCategories.has(keep.id)) || (keep.kind === "smart" && !state.activeSmarts.has(keep.id))) {
              const firstCat = [...state.activeCategories][0];
              const firstSmart = [...state.activeSmarts][0];
              keep = firstCat ? { kind: "cat", id: firstCat } : firstSmart ? { kind: "smart", id: firstSmart } : null;
            }
            state.activeCategories.clear();
            state.activeSmarts.clear();
            if (keep) {
              if (keep.kind === "cat") state.activeCategories.add(keep.id);
              else state.activeSmarts.add(keep.id);
            }
          }
          showToast("단일 선택 모드로 전환되었습니다.");
        } else {
          showToast("다중 선택 모드가 켜졌습니다. 여러 필터를 함께 선택할 수 있습니다.");
        }
        renderFilterBar();
        renderFiles();
      };
      group.appendChild(multiBtn);

      // 6. 새로고침 버튼
      const refreshBtn = document.createElement("button");
      refreshBtn.title = "폴더 다시 스캔";
      refreshBtn.className = "h-8 w-8 rounded bg-zal-card border border-zal-border text-zal-muted hover:text-white flex items-center justify-center transition";
      refreshBtn.textContent = "↻ 새로고침";
      refreshBtn.onclick = async () => {
        await scanAllFolders();
        showToast("파일 목록을 갱신했습니다.");
      };
      group.appendChild(refreshBtn);
    }

    