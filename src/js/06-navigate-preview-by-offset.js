async function removeDocument(file) {
        let deletedLabel = "휴지통으로 이동했습니다.";
        if (file.isDemo) {
          deletedLabel = "샘플 목록에서 제거했습니다.";
        } else if (hubBridge.isTauri) {
          await hubBridge.deleteFile(file.path);
          deletedLabel = "휴지통으로 이동했습니다.";
        } else if (file.parentHandle && typeof file.parentHandle.removeEntry === "function") {
          if (typeof file.parentHandle.requestPermission === "function") {
            const perm = await file.parentHandle.requestPermission({ mode: "readwrite" });
            if (perm !== "granted") {
              throw new Error("브라우저 폴더 쓰기 권한이 거부되었습니다.");
            }
          }
          await file.parentHandle.removeEntry(file.name);
          deletedLabel = "로컬 폴더에서 삭제했습니다.";
        } else {
          throw new Error("ZALNET 런처(.exe) 환경에서만 파일 삭제가 지원됩니다.");
        }

      return deletedLabel;
    }

function navigatePreviewByOffset(offset) {
      const list = state.currentFilteredList;
      const current = state.selectedFile?.path ?? batchAnchor;
      const idx = list.findIndex(f => f.path === current);
      if (idx < 0) return;
      const host = document.getElementById("filesRenderHost");
      if (!host) return;
      const vertical = typeof offset === "string";
      const columns = state.viewMode === "list" ? 1 : getComputedStyle(host).gridTemplateColumns.trim().split(/\s+/).length;
      const step = vertical ? (offset === "ArrowUp" ? -columns : columns) : offset;
      let next = idx + step;
      if (vertical && next >= list.length && (Math.floor(idx / columns)+1)*columns < list.length) next = list.length - 1;
      if (!list[next]) return;
      if (next >= state.renderedCount) appendNextFileBatch(Math.max(RENDER_BATCH_SIZE, next + 1 - state.renderedCount));
      openQuickPreview(list[next]);
      if (getComputedStyle(document.getElementById("previewDrawer")).order !== "-1")
        (state.viewMode==="list" ? deskRows.at(host,next) : host.children[next])?.scrollIntoView({block:"nearest", inline:"nearest"});
    }

    // 2단계 인라인 확인 핸들러 (1회차: 확인 대기 전환 / 2회차: 실제 휴지통 이동 실행)
    async function handlePreviewDeleteClick() {
      const file = state.selectedFile;
      if (!file || state.isDeleting) return;

      if (state.pinned.has(file.path)) {
        showToast("핀 고정(★)된 중요 문서는 삭제할 수 없습니다. 먼저 별표를 해제해 주세요.", "warn");
        return;
      }

      // 1단계: 확인 대기 상태 진입 (3.5초 후 자동 복귀)
      if (state.deleteArmedFileId !== file.id) {
        resetDeleteArmState();
        state.deleteArmedFileId = file.id;
        updatePreviewActionControls(file);
        state.deleteArmTimer = setTimeout(() => {
          resetDeleteArmState();
        }, 3500);
        return;
      }

      // 2단계: 확인 완료 -> 실제 파일 휴지통 이동 실행
      if (pickedPaths.size) clearPicked();
      await executeDeletePreviewFile(file);
    }

    async function executeDeletePreviewFile(file) {
      if (!file || state.isDeleting) return;

      if (state.deleteArmTimer) {
        clearTimeout(state.deleteArmTimer);
        state.deleteArmTimer = null;
      }
      state.deleteArmedFileId = null;
      state.isDeleting = true;
      updatePreviewActionControls(file);

      // 삭제 후 자동으로 띄울 다음(또는 이전) 파일 미리 계산
      const currentFiltered = getFilteredFiles();
      const currentIdx = currentFiltered.findIndex(f => f.id === file.id);
      let nextFile = null;
      if (currentIdx !== -1 && currentFiltered.length > 1) {
        nextFile = currentFiltered[currentIdx + 1] || currentFiltered[currentIdx - 1] || null;
      }

      // 미리보기 스트림/Blob URL 먼저 해제 (파일 점유 방지)
      const body = document.getElementById("pvBody");
      body.innerHTML = `<div class="m-auto font-mono text-xs text-rose-400">MOVING TO TRASH...</div>`;
      revokeCurrentPreviewBlob();

      try {
        const deletedLabel = await removeDocument(file);

        // 내부 목록, 핀, 해시태그 메타데이터 동기화 제거
        state.allFiles = state.allFiles.filter(f => f.id !== file.id);
        state.pinned.delete(file.path);
        delete state.tagsMap[file.path];
        saveState();

        state.isDeleting = false;
        updateCounts();
        renderQuickTagBar();
        renderFiles();
        showToast(`'${file.name}' 파일을 ${deletedLabel}`, "danger");

        // 연속 정리를 위해 다음 파일 자동 오픈 (남은 파일 없으면 드로어 닫기)
        if (nextFile && state.allFiles.some(f => f.id === nextFile.id)) {
          await openQuickPreview(nextFile);
        } else {
          closeQuickPreview();
        }
      } catch (err) {
        state.isDeleting = false;
        showToast(`삭제 실패: ${getErrorMessage(err)}`, "warn");
        if (state.selectedFile && state.selectedFile.id === file.id) {
          await openQuickPreview(file);
        }
      }
    }

    function closeQuickPreview() {
      state.previewLoadSeq++;
      resetDeleteArmState();
      revokeCurrentPreviewBlob();
      const prevId = state.selectedFile ? state.selectedFile.id : null;
      state.selectedFile = null;
      document.getElementById("previewDrawer").classList.add("hidden");
      document.getElementById("previewDrawer").classList.remove("flex");
      syncSelectedFileVisuals(prevId, null);
      if (pickedPaths.size) showPicked();
    }

    async function openQuickPreview(file, keepSelection = false) {
      if (!keepSelection && pickedPaths.size) clearPicked();
      // 다른 파일로 전환되면 이전 파일의 삭제 대기 상태 초기화
      if (state.deleteArmedFileId && state.deleteArmedFileId !== file.id) {
        if (state.deleteArmTimer) {
          clearTimeout(state.deleteArmTimer);
          state.deleteArmTimer = null;
        }
        state.deleteArmedFileId = null;
      }

      const prevId = state.selectedFile ? state.selectedFile.id : null;
      state.selectedFile = file;
      const loadSeq = ++state.previewLoadSeq;

      // 전체 목록을 다시 그리지 않고 선택된 카드 1개만 즉시 하이라이트 전환
      syncSelectedFileVisuals(prevId, file.id);
      revokeCurrentPreviewBlob();

      const drawer = document.getElementById("previewDrawer");
      drawer.classList.remove("hidden");
      drawer.classList.add("flex"); if(!keepSelection && getComputedStyle(drawer).order==="-1")drawer.scrollIntoView({block:"nearest"});

      const meta = getCategoryMeta(file.category);
      const extBadge = document.getElementById("pvExtBadge");
      extBadge.textContent = (file.ext || meta.label).toUpperCase();
      extBadge.style.backgroundColor = hexToRgba(meta.color, 0.18);
      extBadge.style.color = meta.color;
      extBadge.style.borderColor = hexToRgba(meta.color, 0.38);

      document.getElementById("pvFolderBadge").textContent = file.folderName;
      document.getElementById("pvTitle").textContent = file.name;
      document.getElementById("pvPath").textContent = file.path;

      updatePreviewActionControls(file);
      renderPreviewTags(file);

      const body = document.getElementById("pvBody");
      body.innerHTML = `<div class="m-auto font-mono text-xs text-zal-muted">LOADING PREVIEW...</div>`;

      // UI 페인트가 먼저 완료된 직후 무거운 파일 파싱을 비동기 실행 (클릭 버벅임 방지)
      await new Promise(resolve => setTimeout(resolve, 40));
      if (state.previewLoadSeq !== loadSeq) return;

      if (file.isDemo) {
        if (file.ext === "xlsx" && file.demoSheets) {
          renderDemoExcelSheets(file.demoSheets, body);
        } else {
          body.innerHTML = `
            <div class="m-auto max-w-sm w-full p-5 bg-[#13171F] border border-zal-border rounded-lg flex flex-col gap-3 text-center">
              <div class="w-12 h-12 rounded-lg mx-auto flex items-center justify-center font-mono font-bold text-sm text-white" style="background:${meta.color}">
                ${escapeHtml(file.ext.toUpperCase())}
              </div>
              <div class="font-bold text-white text-sm">${escapeHtml(file.name)}</div>
              <p class="text-xs text-zal-muted leading-relaxed">${escapeHtml(file.demoDesc || "샘플 문서 항목입니다.")}</p>
            </div>
          `;
        }
        return;
      }

      if (file.size > 35 * 1024 * 1024) {
        body.innerHTML = `<div class="m-auto text-center text-xs text-zal-muted">파일 크기가 35MB를 초과하여(${formatBytes(file.size)}) 미리보기를 생략했습니다.<br/>상단 [앱에서 열기]을 이용하세요.</div>`;
        return;
      }

      const imgExts = ["png", "jpg", "jpeg", "gif", "webp", "bmp", "svg"];
      const excelExts = ["xlsx", "xls", "xlsm", "csv"];
      const textExts = ["txt", "md", "xml", "css", "js", "ts", "log", "yml", "yaml", "ini"];

      try {
        if (imgExts.includes(file.ext)) {
          const buf = await readBinaryData(file);
          if (state.previewLoadSeq !== loadSeq) return;
          const blob = new Blob([buf]);
          state.currentBlobUrl = URL.createObjectURL(blob);
          body.innerHTML = `<img src="${state.currentBlobUrl}" alt="${escapeHtml(file.name)}" class="max-w-full max-h-full object-contain m-auto rounded border border-zal-border" />`;
        } else if (file.ext === "pdf") {
          const buf = await readBinaryData(file);
          if (state.previewLoadSeq !== loadSeq) return;
          const blob = new Blob([buf], { type: "application/pdf" });
          state.currentBlobUrl = URL.createObjectURL(blob);
          body.innerHTML = `<iframe src="${state.currentBlobUrl}" class="w-full h-full rounded border border-zal-border bg-white"></iframe>`;
        } else if (excelExts.includes(file.ext) && window.XLSX) {
          const buf = await readBinaryData(file);
          if (state.previewLoadSeq !== loadSeq) return;
          const wb = XLSX.read(buf, { type: "array" });
          const sheetsObj = {};
          wb.SheetNames.forEach(sName => {
            sheetsObj[sName] = XLSX.utils.sheet_to_json(wb.Sheets[sName], { header: 1, defval: "" });
          });
          renderDemoExcelSheets(sheetsObj, body);
        } else if (file.ext === "json") {
          const buf = await readBinaryData(file);
          if (state.previewLoadSeq !== loadSeq) return;
          const text = new TextDecoder("utf-8").decode(buf);
          renderJsonPreview(text, body);
        } else if (file.ext === "html" || file.ext === "htm") {
          const buf = await readBinaryData(file);
          if (state.previewLoadSeq !== loadSeq) return;
          const text = new TextDecoder("utf-8").decode(buf);
          renderHtmlPreview(text, body);
        } else if (textExts.includes(file.ext)) {
          const buf = await readBinaryData(file);
          if (state.previewLoadSeq !== loadSeq) return;
          const text = new TextDecoder("utf-8").decode(buf);
          body.innerHTML = `<div class="flex-1 overflow-auto bg-[#0E1116] border border-zal-border rounded p-3"><pre class="code-preview-pre">${escapeHtml(text.slice(0, 60000))}</pre></div>`;
        } else {
          body.innerHTML = `
            <div class="m-auto max-w-sm w-full p-5 bg-[#13171F] border border-zal-border rounded-lg flex flex-col gap-3 text-center">
              <div class="w-12 h-12 rounded-lg mx-auto flex items-center justify-center font-mono font-bold text-sm text-white" style="background:${meta.color}">
                ${escapeHtml((file.ext || "FILE").toUpperCase())}
              </div>
              <div class="font-bold text-white text-sm break-all">${escapeHtml(file.name)}</div>
              <p class="text-xs text-zal-muted leading-relaxed">
                이 문서 형식은 전용 PC 앱에서 바로 편집·열람할 수 있습니다.<br/>카드를 더블클릭하거나 상단 버튼을 눌러 실행하세요.
              </p>
              <div class="pt-2 border-t border-zal-border flex justify-between font-mono text-[11px] text-zal-muted">
                <span>SIZE: ${formatBytes(file.size)}</span>
                <span>수정일 ${formatDate(file.mtime).split(" ")[0]}</span>
              </div>
            </div>
          `;
        }
      } catch (err) {
        if (state.previewLoadSeq !== loadSeq) return;
        body.innerHTML = `<div class="m-auto text-center text-xs text-rose-400">미리보기 로드 실패: ${escapeHtml(getErrorMessage(err))}</div>`;
      }
    }

    