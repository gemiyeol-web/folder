
    // =========================================================================
    // 1. ZALNET Tauri 런처 브릿지 (Direct invoke + Cross-Origin iframe postMessage)
    // =========================================================================
    const hubBridge = (() => {
      let directInvoke = null;
      let usePostMessage = false;
      let supportsCompare=false;
      const pending = new Map();
      let seq = 1;

      function findDirectInvoke() {
        try {
          if (window.__TAURI__?.core?.invoke) return window.__TAURI__.core.invoke;
        } catch (_) {}
        try {
          if (window.parent && window.parent !== window && window.parent.__TAURI__?.core?.invoke) {
            return window.parent.__TAURI__.core.invoke;
          }
        } catch (_) {}
        try {
          if (window.top && window.top !== window && window.top.__TAURI__?.core?.invoke) {
            return window.top.__TAURI__.core.invoke;
          }
        } catch (_) {}
        return null;
      }

      window.addEventListener("message", (event) => {
        const msg = event.data;
        if (!msg || typeof msg !== "object" || !msg.requestId) return;
        const entry = pending.get(msg.requestId);
        if (!entry) return;

        if (msg.type === "ZALNET_HUB_PONG") {
          pending.delete(msg.requestId);
          clearTimeout(entry.timer);
          supportsCompare = msg.compareDocuments===true;
          entry.resolve(true);
        } else if (msg.type === "ZALNET_HUB_RESPONSE") {
          pending.delete(msg.requestId);
          clearTimeout(entry.timer);
          if (msg.ok) entry.resolve(msg.data);
          else entry.reject(new Error(typeof msg.error === "string" ? msg.error : (msg.error?.message || JSON.stringify(msg.error) || "런처 호출 실패")));
        }
      });

      function sendRelay(type, payload = {}, timeoutMs = 60000) {
        return new Promise((resolve, reject) => {
          const requestId = "hub_" + Date.now() + "_" + (seq++);
          const timer = setTimeout(() => {
            pending.delete(requestId);
            reject(new Error("런처 응답 시간 초과"));
          }, timeoutMs);
          pending.set(requestId, { resolve, reject, timer });
          window.parent.postMessage({ type, requestId, ...payload }, "*");
        });
      }

      return {
        isTauri: false,
        async init() {
          directInvoke = findDirectInvoke();
          if (directInvoke) {
            this.isTauri = true;
            return true;
          }
          if (window.parent && window.parent !== window) {
            try {
              const ok = await sendRelay("ZALNET_HUB_PING", {}, 400);
              if (ok) {
                usePostMessage = true;
                this.isTauri = true;
                return true;
              }
            } catch (_) {}
          }
          this.isTauri = false;
          return false;
        },
        async pickFolders() {
          if (directInvoke) return await directInvoke("hub_pick_folders");
          if (usePostMessage) return await sendRelay("ZALNET_HUB_PICK_FOLDERS", {}, 300000);
          throw new Error("Tauri 런처 연결 없음");
        },
        async scanFolder(path, recursive, maxDepth = 3) {
          if (directInvoke) return await directInvoke("hub_scan_folder", { path, recursive, maxDepth });
          if (usePostMessage) return await sendRelay("ZALNET_HUB_SCAN_FOLDER", { path, recursive, maxDepth }, 60000);
          throw new Error("Tauri 런처 연결 없음");
        },
        async compareDocuments(left,right) {
          if (directInvoke) {
            try {return await directInvoke("hub_compare_documents",{left,right})}
            catch(e){if(!/not found|unknown command/i.test(String(e)))throw e}
          }
          if (usePostMessage && supportsCompare) return await sendRelay("ZALNET_HUB_COMPARE_DOCUMENTS",{left,right},300000);
          return null;
        },
        async readFileBase64(path) {
          if (directInvoke) return await directInvoke("hub_read_file_base64", { path });
          if (usePostMessage) return await sendRelay("ZALNET_HUB_READ_FILE", { path }, 60000);
          throw new Error("Tauri 런처 연결 없음");
        },
        async openPath(path) {
          if (directInvoke) return await directInvoke("hub_open_path", { path });
          if (usePostMessage) return await sendRelay("ZALNET_HUB_OPEN_PATH", { path }, 15000);
          throw new Error("Tauri 런처 연결 없음");
        },
        // [신규] 탐색기에서 해당 파일이 선택된 상태로 폴더 열기
        async revealInFolder(path) {
          if (directInvoke) return await directInvoke("hub_reveal_in_folder", { path });
          if (usePostMessage) return await sendRelay("ZALNET_HUB_REVEAL_FOLDER", { path }, 15000);
          throw new Error("Tauri 런처 연결 없음");
        },
        // [신규] 선택 파일을 OS 휴지통으로 안전 이동
        async deleteFile(path) {
          if (directInvoke) return await directInvoke("hub_delete_file", { path });
          if (usePostMessage) return await sendRelay("ZALNET_HUB_DELETE_FILE", { path }, 15000);
          throw new Error("Tauri 런처 연결 없음");
        }
      };
    })();

    const STORAGE_KEY_FOLDERS = "zalnet_dochub_folders_v1";
    const STORAGE_KEY_STARS   = "zalnet_dochub_stars_v1";
    const STORAGE_KEY_TAGS    = "zalnet_dochub_tags_v1";
    const STORAGE_KEY_CATS    = "zalnet_dochub_categories_v1";
    const STORAGE_KEY_PREFS   = "zalnet_dochub_prefs_v1";

    const COLOR_SWATCHES = [
      "#10B981", "#3B82F6", "#F59E0B", "#F43F5E",
      "#38BDF8", "#A855F7", "#F97316", "#14B8A6"
    ];

    const DEFAULT_CATEGORIES = [
      { id: "excel", label: "EXCEL", exts: ["xlsx", "xls", "xlsm", "csv"], color: "#10B981", enabled: true },
      { id: "word",  label: "WORD",  exts: ["docx", "doc", "rtf", "odt"],  color: "#3B82F6", enabled: true },
      { id: "ppt",   label: "PPT",   exts: ["pptx", "ppt", "ppsx"],        color: "#F59E0B", enabled: true },
      { id: "pdf",   label: "PDF",   exts: ["pdf"],                        color: "#F43F5E", enabled: true },
      { id: "img",   label: "IMAGE", exts: ["png", "jpg", "jpeg", "gif", "webp", "bmp", "svg"], color: "#38BDF8", enabled: true }
    ];

    const OTHER_CATEGORY_META = { id: "other", label: "FILE", color: "#64748B" };
    const IGNORED_DIRS = new Set(["node_modules", ".git", "$RECYCLE.BIN", "System Volume Information", "__pycache__"]);
    const IGNORED_FILES = new Set(["desktop.ini", "thumbs.db", ".ds_store", "iconcache.db"]);
    const IGNORED_EXTS = new Set(["css", "download", "crdownload", "part", "tmp", "temp", "lnk", "sys", "dll", "exe", "msi", "ini", "dat", "bak", "db"]);

    // =========================================================================
    // 2. 샘플 데모 데이터 (일반 브라우저 미리보기용)
    // =========================================================================
    function createDemoFiles() {
      const now = Date.now();
      const hr = 3600 * 1000;
      return [
        {
          id: "demo_1",
          name: "2026_12월_쿠팡_로켓배송_발주정산서.xlsx",
          path: "C:\\Users\\USER\\Downloads\\2026_12월_쿠팡_로켓배송_발주정산서.xlsx",
          ext: "xlsx",
          category: getCategory("xlsx"),
          size: 482304,
          mtime: now - hr * 1.5,
          folderId: "demo_dir_dl",
          folderName: "다운로드",
          isDemo: true,
          demoSheets: {
            "발주 요약": [
              ["발주번호", "물류센터", "품목코드", "상품명", "발주수량", "입고예정일", "정산예정액"],
              ["PO-261202-01", "인천4센터", "ZAL-B102", "보일러 스마트 온도조절기 Pro", "320", "2026-12-05", "14,400,000"],
              ["PO-261202-02", "동탄1센터", "ZAL-B205", "고효율 순환펌프 밸브 키트", "150", "2026-12-06", "8,250,000"]
            ]
          }
        },
        {
          id: "demo_word_1",
          name: "협력사_납품규격_및_검수기준서.docx",
          path: "C:\\Users\\USER\\Documents\\업무보고\\협력사_납품규격_및_검수기준서.docx",
          ext: "docx",
          category: getCategory("docx"),
          size: 742400,
          mtime: now - hr * 3,
          folderId: "demo_dir_doc",
          folderName: "업무보고",
          isDemo: true,
          demoDesc: "2026년 하반기 신규 물류 입고 검수 표준 절차 및 품질 보증 조항 문서"
        },
        {
          id: "demo_2",
          name: "4분기_광고캠페인_ROAS_성과보고.pptx",
          path: "C:\\Users\\USER\\Documents\\업무보고\\4분기_광고캠페인_ROAS_성과보고.pptx",
          ext: "pptx",
          category: getCategory("pptx"),
          size: 3840120,
          mtime: now - hr * 5,
          folderId: "demo_dir_doc",
          folderName: "업무보고",
          isDemo: true,
          demoDesc: "쿠팡 매출 최적화 및 브랜드 검색광고 ROAS 420% 달성 분석 프레젠테이션"
        },
        {
          id: "demo_3",
          name: "공급처_단가계약서_최종날인본.pdf",
          path: "D:\\계약 및 정산\\공급처_단가계약서_최종날인본.pdf",
          ext: "pdf",
          category: getCategory("pdf"),
          size: 1294000,
          mtime: now - hr * 26,
          folderId: "demo_dir_con",
          folderName: "계약 및 정산",
          isDemo: true,
          demoDesc: "주요 부품 공급 단가 합의서 및 물류 납품 조건 확약서"
        }
      ];
    }

    // =========================================================================
    // 3. 상태 관리
    // =========================================================================
    const state = {
      folders: [],
      categories: [],
      allFiles: [],
      pinned: new Set(),
      tagsMap: {},
      selectedFile: null,
      activeCategories: new Set(),
      activeSmarts: new Set(),
      multiSelectFilter: false,
      lastSingleFilter: null,
      dateRange: "all",
      sortBy: "mtime-desc",
      search: "",
      viewMode: "grid",
      gridCols: 3,
      onlyRegisteredDocs: true,
      recursive: true,
      isDemoMode: false,
      currentBlobUrl: null,
      selectedSwatchColor: COLOR_SWATCHES[5],
      activeSettingsTab: "folders",
      // 2단계 인라인 삭제 확인용 상태
      deleteArmedFileId: null,
      deleteArmTimer: null,
      isDeleting: false,
      // 점진적 렌더링 및 비동기 미리보기 취소 제어
      currentFilteredList: [],
      renderedCount: 0,
      previewLoadSeq: 0,
      searchDebounceTimer: null
    };

    const RENDER_BATCH_SIZE = 60;

    // =========================================================================
    // 4. 유틸리티
    // =========================================================================
    function getErrorMessage(err) {
      if (!err) return "알 수 없는 오류";
      if (typeof err === "string") return err;
      if (typeof err.message === "string" && err.message) return err.message;
      try { return JSON.stringify(err); } catch (_) { return String(err); }
    }

    {{shared:toast.js}}


    