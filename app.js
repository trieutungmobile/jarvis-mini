/* Jarvis Mini - Trợ lý AI Đôi Mắt Biểu Cảm (Mobile PWA) */
(() => {
  'use strict';

  // ==================== CONSTANTS & DEFAULT STATE ====================
  const STORAGE_KEY = 'jarvis_mini_state_v1';
  const DB_NAME = 'jarvis_mini_memory_db';
  const DB_VERSION = 1;
  const STORE_FILES = 'files';
  const STORE_HANDLES = 'handles';

  const EMOTION_LABELS = {
    neutral: 'Bình thường',
    happy: 'Vui vẻ',
    sad: 'Buồn',
    surprised: 'Ngạc nhiên',
    thinking: 'Đang suy nghĩ',
    angry: 'Nghiêm nghị',
    sleepy: 'Buồn ngủ',
    love: 'Yêu thích',
    listening: 'Đang lắng nghe',
    speaking: 'Đang nói'
  };

  const defaultSettings = {
    volume: 85,
    rate: 1.0,
    voiceURI: '',
    speakerOn: true,
    internetOn: true,
    wikiOn: true,
    weatherOn: true,
    city: '21.0285,105.8542,Hà Nội',
    aiProvider: 'local', // 'local' | 'gemini' | 'openai'
    aiEndpoint: '',
    aiModel: '',
    aiKey: '',
    facingMode: 'user',
    customSources: []
  };

  function createWelcomeTopic() {
    const now = Date.now();
    return {
      id: 'topic_' + now,
      title: 'Trò chuyện chung',
      createdAt: now,
      updatedAt: now,
      messages: [
        {
          id: 'msg_' + now,
          role: 'bot',
          text: 'Xin chào! Tôi là Jarvis Mini. Bạn có thể chạm vào đôi mắt để nói chuyện, hoặc mở nút bánh răng ⚙ để bật camera nửa màn hình, chỉnh âm lượng, quản lý bộ nhớ điện thoại và các mục trò chuyện.',
          emotion: 'happy',
          source: 'Hệ thống',
          ts: now
        }
      ]
    };
  }

  function loadPersistedState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        const settings = { ...defaultSettings, ...(parsed.settings || {}) };
        const topics = Array.isArray(parsed.topics) && parsed.topics.length ? parsed.topics : [createWelcomeTopic()];
        const activeTopicId = topics.some(t => t.id === parsed.activeTopicId) ? parsed.activeTopicId : topics[0].id;
        return { settings, topics, activeTopicId };
      }
    } catch (_) {}
    const welcome = createWelcomeTopic();
    return { settings: { ...defaultSettings }, topics: [welcome], activeTopicId: welcome.id };
  }

  const state = {
    ...loadPersistedState(),
    emotion: 'neutral',
    manualEmotion: false,
    micActive: false,
    cameraActive: false,
    demoCameraActive: false,
    speaking: false,
    thinking: false,
    lastSnapshotDataUrl: null,
    memoryItems: [],
    activeTab: 'controls',
    chatView: 'list', // 'list' | 'detail'
    deferredPrompt: null,
    pendingDeleteConfirm: null
  };

  function saveState() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({
        settings: state.settings,
        topics: state.topics,
        activeTopicId: state.activeTopicId
      }));
    } catch (_) {}
  }

  // ==================== DOM REFERENCES ====================
  const $ = (id) => document.getElementById(id);
  const el = {
    body: document.body,
    statusPill: $('status-pill'),
    statusText: $('status-text'),
    settingsBtn: $('settings-btn'),
    eyeStage: $('eye-stage'),
    faceContainer: $('face-container'),
    voiceDots: $('voice-dots'),
    dotEls: Array.from(document.querySelectorAll('#voice-dots .dot')),
    emotionBadge: $('emotion-badge'),
    captionBar: $('caption-bar'),
    statusLine: $('status-line'),

    videoPane: $('video-pane'),
    cameraVideo: $('camera-video'),
    videoCanvas: $('video-canvas'),
    demoVideoCanvas: $('demo-video-canvas'),
    videoOverlayMsg: $('video-overlay-msg'),
    videoErrorText: $('video-error-text'),
    videoTag: $('video-tag'),
    retryCameraBtn: $('retry-camera-btn'),
    demoCameraBtn: $('demo-camera-btn'),
    flipCameraBtn: $('flip-camera-btn'),
    snapCameraBtn: $('snap-camera-btn'),
    closeCameraBtn: $('close-camera-btn'),

    drawerBackdrop: $('drawer-backdrop'),
    settingsDrawer: $('settings-drawer'),
    closeDrawerBtn: $('close-drawer-btn'),
    drawerSubtitle: $('drawer-subtitle'),
    tabBtns: Array.from(document.querySelectorAll('.tab-btn')),
    tabPanels: {
      controls: $('tab-controls'),
      chats: $('tab-chats'),
      memory: $('tab-memory'),
      web: $('tab-web')
    },

    // Controls
    toggleMicBtn: $('toggle-mic-btn'),
    micStateLabel: $('mic-state-label'),
    toggleCameraBtn: $('toggle-camera-btn'),
    cameraStateLabel: $('camera-state-label'),
    toggleSpeakerBtn: $('toggle-speaker-btn'),
    speakerStateLabel: $('speaker-state-label'),
    toggleInternetBtn: $('toggle-internet-btn'),
    internetStateLabel: $('internet-state-label'),
    volDownBtn: $('vol-down-btn'),
    volUpBtn: $('vol-up-btn'),
    volumeSlider: $('volume-slider'),
    volumeReadout: $('volume-readout'),
    rateSlider: $('rate-slider'),
    rateReadout: $('rate-readout'),
    voiceSelect: $('voice-select'),
    testVoiceBtn: $('test-voice-btn'),
    quickAskForm: $('quick-ask-form'),
    quickAskInput: $('quick-ask-input'),
    openChatsShortcut: $('open-chats-shortcut'),
    emotionGrid: $('emotion-grid'),
    autoEmotionBtn: $('auto-emotion-btn'),

    // Chats
    chatListView: $('chat-list-view'),
    chatDetailView: $('chat-detail-view'),
    topicsCountLabel: $('topics-count-label'),
    newTopicBtn: $('new-topic-btn'),
    clearTopicsBtn: $('clear-topics-btn'),
    topicsList: $('topics-list'),
    backToTopicsBtn: $('back-to-topics-btn'),
    activeTopicTitle: $('active-topic-title'),
    deleteActiveTopicBtn: $('delete-active-topic-btn'),
    messagesList: $('messages-list'),
    chatSendForm: $('chat-send-form'),
    chatMicBtn: $('chat-mic-btn'),
    chatInput: $('chat-input'),

    // Memory
    addFilesBtn: $('add-files-btn'),
    addFolderBtn: $('add-folder-btn'),
    addNoteToggleBtn: $('add-note-toggle-btn'),
    syncFolderBtn: $('sync-folder-btn'),
    filePicker: $('file-picker'),
    folderPicker: $('folder-picker'),
    noteForm: $('note-form'),
    cancelNoteBtn: $('cancel-note-btn'),
    noteFolderInput: $('note-folder-input'),
    noteTitleInput: $('note-title-input'),
    noteContentInput: $('note-content-input'),
    memorySearchInput: $('memory-search-input'),
    clearMemoryBtn: $('clear-memory-btn'),
    memoryStats: $('memory-stats'),
    memoryList: $('memory-list'),
    memoryPreview: $('memory-preview'),
    previewTitle: $('preview-title'),
    previewMeta: $('preview-meta'),
    previewBody: $('preview-body'),
    closePreviewBtn: $('close-preview-btn'),

    // Web & Export
    internetSwitch: $('internet-switch'),
    networkStatusText: $('network-status-text'),
    wikiSwitch: $('wiki-switch'),
    weatherSwitch: $('weather-switch'),
    citySelect: $('city-select'),
    sourceForm: $('source-form'),
    sourceInput: $('source-input'),
    sourcesList: $('sources-list'),
    aiProviderSelect: $('ai-provider-select'),
    aiConfigFields: $('ai-config-fields'),
    aiEndpointInput: $('ai-endpoint-input'),
    aiModelInput: $('ai-model-input'),
    aiKeyInput: $('ai-key-input'),
    saveAiBtn: $('save-ai-btn'),
    clearAiBtn: $('clear-ai-btn'),
    installPwaBtn: $('install-pwa-btn'),
    exportHtmlBtn: $('export-html-btn'),
    exportBackupBtn: $('export-backup-btn'),
    importBackupBtn: $('import-backup-btn'),
    importBackupInput: $('import-backup-input'),

    toast: $('toast')
  };

  // ==================== UTILITIES ====================
  let toastTimer = null;
  function showToast(msg, ms = 2500) {
    el.toast.textContent = msg;
    el.toast.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { el.toast.hidden = true; }, ms);
  }

  function escapeHtml(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function normalizeVi(str) {
    return String(str || '')
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/đ/g, 'd')
      .replace(/[^a-z0-9\s]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  }

  function formatTime(ts) {
    try {
      const d = new Date(ts);
      return d.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' }) + ' · ' +
        d.toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit' });
    } catch (_) {
      return '';
    }
  }

  function formatBytes(bytes) {
    if (!bytes) return '0 B';
    const units = ['B', 'KB', 'MB', 'GB'];
    let i = 0;
    let val = bytes;
    while (val >= 1024 && i < units.length - 1) { val /= 1024; i++; }
    return `${val.toFixed(i === 0 ? 0 : 1)} ${units[i]}`;
  }

  function confirmInline(btn, key, confirmLabel, onConfirm) {
    if (state.pendingDeleteConfirm === key) {
      state.pendingDeleteConfirm = null;
      onConfirm();
      return;
    }
    const orig = btn.textContent;
    state.pendingDeleteConfirm = key;
    btn.textContent = confirmLabel;
    btn.classList.add('is-alert');
    setTimeout(() => {
      if (state.pendingDeleteConfirm === key) {
        state.pendingDeleteConfirm = null;
        btn.textContent = orig;
        btn.classList.remove('is-alert');
      }
    }, 3200);
  }

  function setStatusLine(text) {
    el.statusLine.textContent = text;
  }

  // ==================== INDEXEDDB (PHONE MEMORY & FOLDERS) ====================
  let dbPromise = null;
  function openMemoryDB() {
    if (dbPromise) return dbPromise;
    dbPromise = new Promise((resolve, reject) => {
      if (!('indexedDB' in window)) {
        reject(new Error('IndexedDB không được hỗ trợ'));
        return;
      }
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = (e) => {
        const db = e.target.result;
        if (!db.objectStoreNames.contains(STORE_FILES)) {
          db.createObjectStore(STORE_FILES, { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains(STORE_HANDLES)) {
          db.createObjectStore(STORE_HANDLES, { keyPath: 'id' });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
    return dbPromise;
  }

  async function dbGetAll(storeName) {
    try {
      const db = await openMemoryDB();
      return await new Promise((resolve, reject) => {
        const tx = db.transaction(storeName, 'readonly');
        const req = tx.objectStore(storeName).getAll();
        req.onsuccess = () => resolve(req.result || []);
        req.onerror = () => reject(req.error);
      });
    } catch (_) {
      return [];
    }
  }

  async function dbPut(storeName, value) {
    const db = await openMemoryDB();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(storeName, 'readwrite');
      tx.objectStore(storeName).put(value);
      tx.oncomplete = () => resolve(true);
      tx.onerror = () => reject(tx.error);
    });
  }

  async function dbDelete(storeName, key) {
    const db = await openMemoryDB();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(storeName, 'readwrite');
      tx.objectStore(storeName).delete(key);
      tx.oncomplete = () => resolve(true);
      tx.onerror = () => reject(tx.error);
    });
  }

  async function dbClear(storeName) {
    const db = await openMemoryDB();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(storeName, 'readwrite');
      tx.objectStore(storeName).clear();
      tx.oncomplete = () => resolve(true);
      tx.onerror = () => reject(tx.error);
    });
  }

  async function loadMemoryItems() {
    const items = await dbGetAll(STORE_FILES);
    items.sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
    state.memoryItems = items;
    renderMemoryList();
  }

  function isTextReadable(file) {
    const t = (file.type || '').toLowerCase();
    if (t.startsWith('text/')) return true;
    if (/json|xml|javascript|csv|yaml/.test(t)) return true;
    const ext = (file.name.split('.').pop() || '').toLowerCase();
    return ['txt', 'md', 'markdown', 'json', 'csv', 'tsv', 'html', 'htm', 'css', 'js', 'ts', 'py', 'java', 'c', 'cpp', 'xml', 'log', 'ini', 'yaml', 'yml', 'sql', 'sh'].includes(ext);
  }

  async function ingestFileList(fileList, defaultFolder = 'Tệp đã chọn') {
    const files = Array.from(fileList || []);
    if (!files.length) return;
    let added = 0;

    for (const file of files) {
      const rel = file.webkitRelativePath || '';
      let folder = defaultFolder;
      if (rel && rel.includes('/')) {
        const parts = rel.split('/');
        parts.pop();
        folder = parts.join('/');
      }
      let content = '';
      let kind = 'binary';
      if (isTextReadable(file)) {
        kind = 'text';
        try {
          content = (await file.text()).slice(0, 120000);
        } catch (_) {
          content = '';
        }
      } else if ((file.type || '').startsWith('image/')) {
        kind = 'image';
        content = `[Tệp hình ảnh] ${file.name} (${formatBytes(file.size)})`;
      } else {
        content = `[Tệp đính kèm] ${file.name} (${file.type || 'không rõ loại'}, ${formatBytes(file.size)})`;
      }

      const id = 'mem_' + normalizeVi(folder + '/' + file.name).replace(/\s+/g, '_') + '_' + file.size;
      const item = {
        id,
        name: file.name,
        folder,
        kind,
        mime: file.type || 'application/octet-stream',
        size: file.size || content.length,
        content,
        enabled: true,
        updatedAt: file.lastModified || Date.now()
      };
      await dbPut(STORE_FILES, item);
      added++;
    }

    await loadMemoryItems();
    setEmotion('happy', true, 1800);
    showToast(`Đã cập nhật ${added} tệp vào bộ nhớ bot!`);
  }

  async function pickFolderWithSync() {
    if ('showDirectoryPicker' in window) {
      try {
        const dirHandle = await window.showDirectoryPicker({ mode: 'read' });
        await dbPut(STORE_HANDLES, { id: 'dir_' + dirHandle.name, name: dirHandle.name, handle: dirHandle });
        await syncDirectoryHandle(dirHandle);
        return;
      } catch (err) {
        if (err && err.name === 'AbortError') return;
      }
    }
    el.folderPicker.click();
  }

  async function syncDirectoryHandle(dirHandle, prefix = '') {
    const folderName = prefix ? `${prefix}/${dirHandle.name}` : dirHandle.name;
    let count = 0;
    const batch = [];
    try {
      for await (const entry of dirHandle.values()) {
        if (entry.kind === 'file') {
          batch.push(await entry.getFile());
        } else if (entry.kind === 'directory' && folderName.split('/').length < 4) {
          count += await syncDirectoryHandle(entry, folderName);
        }
      }
      if (batch.length) {
        await ingestFileList(batch, folderName);
        count += batch.length;
      }
    } catch (_) {}
    return count;
  }

  async function syncSavedFolders() {
    const handles = await dbGetAll(STORE_HANDLES);
    if (!handles.length) {
      showToast('Chọn thư mục để Jarvis đồng bộ & cập nhật!');
      el.folderPicker.click();
      return;
    }
    let total = 0;
    for (const h of handles) {
      if (h.handle && h.handle.queryPermission) {
        let perm = await h.handle.queryPermission({ mode: 'read' });
        if (perm !== 'granted' && h.handle.requestPermission) {
          perm = await h.handle.requestPermission({ mode: 'read' });
        }
        if (perm === 'granted') {
          total += await syncDirectoryHandle(h.handle);
        }
      }
    }
    showToast(total > 0 ? `Đã đồng bộ ${total} tệp từ thư mục máy!` : 'Chưa có quyền thư mục, hãy chọn lại.');
  }

  function searchMemory(query, topK = 3) {
    const enabled = state.memoryItems.filter(i => i.enabled && i.content);
    if (!enabled.length) return [];
    const qNorm = normalizeVi(query);
    const stopWords = new Set(['la', 'gi', 'cua', 'cho', 'toi', 'ban', 'va', 'co', 'trong', 've', 'nay', 'do', 'hay', 'xem', 'tim', 'biet', 'noi', 'cac', 'mot', 'nhung', 'duoc', 'o', 'dau', 'sao', 'nhu', 'the', 'nao', 'file', 'thu', 'muc']);
    const tokens = qNorm.split(' ').filter(t => t.length >= 2 && !stopWords.has(t));
    if (!tokens.length) return [];

    const scored = [];
    for (const item of enabled) {
      const hay = normalizeVi(`${item.folder} ${item.name} ${item.content}`);
      let score = 0;
      for (const tok of tokens) {
        if (normalizeVi(item.name).includes(tok)) score += 6;
        if (normalizeVi(item.folder).includes(tok)) score += 3;
        const matches = hay.split(tok).length - 1;
        score += Math.min(matches, 8) * 1.5;
      }
      if (score > 0) {
        // Extract best snippet
        const lines = item.content.split(/\n+/).filter(l => l.trim());
        let bestLine = lines[0] || item.content.slice(0, 260);
        let bestLineScore = -1;
        for (const line of lines) {
          const ln = normalizeVi(line);
          let ls = 0;
          for (const tok of tokens) if (ln.includes(tok)) ls++;
          if (ls > bestLineScore) {
            bestLineScore = ls;
            bestLine = line;
          }
        }
        scored.push({
          item,
          score,
          snippet: bestLine.slice(0, 320).trim()
        });
      }
    }
    return scored.sort((a, b) => b.score - a.score).slice(0, topK);
  }

  // ==================== EMOTION & EYES ENGINE ====================
  let emotionResetTimer = null;
  function setEmotion(emo, temporary = false, durationMs = 2600) {
    if (!EMOTION_LABELS[emo]) emo = 'neutral';
    state.emotion = emo;
    Object.keys(EMOTION_LABELS).forEach(k => el.body.classList.remove('emotion-' + k));
    el.body.classList.add('emotion-' + emo);

    // Update emotion chips
    el.emotionGrid.querySelectorAll('.emo-chip').forEach(btn => {
      btn.classList.toggle('active', btn.dataset.emo === emo);
    });

    // Subtle emotion label below dots
    if (emo !== 'neutral') {
      el.emotionBadge.textContent = EMOTION_LABELS[emo];
      el.emotionBadge.classList.add('show');
    } else {
      el.emotionBadge.classList.remove('show');
      el.emotionBadge.textContent = '';
    }

    clearTimeout(emotionResetTimer);
    if (temporary && !state.manualEmotion) {
      emotionResetTimer = setTimeout(() => {
        if (state.speaking) setEmotion('speaking');
        else if (state.micActive) setEmotion('listening');
        else if (state.thinking) setEmotion('thinking');
        else setEmotion('neutral');
      }, durationMs);
    }
  }

  // Natural auto-blinking
  function scheduleBlink() {
    const delay = state.emotion === 'sleepy' ? 2200 + Math.random() * 1800 : 2800 + Math.random() * 3400;
    setTimeout(() => {
      if (state.emotion !== 'love' && state.emotion !== 'happy') {
        el.body.classList.add('is-blinking');
        setTimeout(() => {
          el.body.classList.remove('is-blinking');
          // Occasional double blink
          if (Math.random() < 0.16) {
            setTimeout(() => {
              el.body.classList.add('is-blinking');
              setTimeout(() => el.body.classList.remove('is-blinking'), 110);
            }, 130);
          }
        }, 125);
      }
      scheduleBlink();
    }, delay);
  }
  scheduleBlink();

  // Gentle idle glance & pointer tracking
  let pointerIdleTimer = null;
  let isUserTracking = false;
  function setLook(x, y) {
    const maxX = state.cameraActive ? 14 : 20;
    const maxY = state.cameraActive ? 10 : 14;
    const cx = Math.max(-maxX, Math.min(maxX, x));
    const cy = Math.max(-maxY, Math.min(maxY, y));
    el.faceContainer.style.setProperty('--look-x', `${cx.toFixed(1)}px`);
    el.faceContainer.style.setProperty('--look-y', `${cy.toFixed(1)}px`);
  }

  el.eyeStage.addEventListener('pointermove', (e) => {
    const rect = el.eyeStage.getBoundingClientRect();
    const dx = ((e.clientX - (rect.left + rect.width / 2)) / (rect.width / 2)) * 18;
    const dy = ((e.clientY - (rect.top + rect.height / 2)) / (rect.height / 2)) * 12;
    isUserTracking = true;
    setLook(dx, dy);
    clearTimeout(pointerIdleTimer);
    pointerIdleTimer = setTimeout(() => {
      isUserTracking = false;
      setLook(0, 0);
    }, 2000);
  });

  setInterval(() => {
    if (!isUserTracking && !state.thinking && !state.speaking) {
      if (Math.random() < 0.45) {
        setLook((Math.random() - 0.5) * 18, (Math.random() - 0.5) * 9);
      } else {
        setLook(0, 0);
      }
    }
  }, 3600);

  function detectEmotionFromText(text) {
    const n = normalizeVi(text);
    if (/(yeu|thuong|tim|de thuong|cute|cam on nhieu|tuyet voi)/.test(n)) return 'love';
    if (/(vui|cuoi|haha|hihi|tuyet|gioi|hay qua|chao|xin chao|tot)/.test(n)) return 'happy';
    if (/(buon|khoc|chan|met moi|tuyet vong|co don|dau)/.test(n)) return 'sad';
    if (/(gian|tuc|boc minh|kho chiu|ghet|sai roi)/.test(n)) return 'angry';
    if (/(ngac nhien|wow|troi oi|that sao|khong the tin|oi)/.test(n)) return 'surprised';
    if (/(ngu|buon ngu|khuya|di ngu|chuc ngu ngon|met qua)/.test(n)) return 'sleepy';
    if (/(tai sao|nhu the nao|la gi|tinh|tim|tra cuu|phai khong|giai thich)/.test(n)) return 'thinking';
    return 'neutral';
  }

  // ==================== STATUS PILL & NETWORK ====================
  function isOnlineActive() {
    return state.settings.internetOn && navigator.onLine;
  }

  function updateStatusUI() {
    const realNet = navigator.onLine;
    let label = 'Jarvis Mini • AI Online';
    let offline = false;

    if (state.speaking) {
      label = 'Jarvis Mini • Đang nói';
    } else if (state.micActive) {
      label = 'Jarvis Mini • Đang nghe';
    } else if (state.thinking) {
      label = 'Jarvis Mini • Đang suy nghĩ';
    } else if (!state.settings.internetOn) {
      label = 'Jarvis Mini • Offline';
      offline = true;
    } else if (!realNet) {
      label = 'Jarvis Mini • Mất mạng';
      offline = true;
    } else if (state.cameraActive) {
      label = 'Jarvis Mini • Video bật';
    }

    el.statusText.textContent = label;
    el.statusPill.classList.toggle('is-offline', offline);

    el.networkStatusText.textContent = state.settings.internetOn
      ? (realNet ? 'Đang bật & có kết nối mạng' : 'Đã bật nhưng thiết bị đang mất mạng')
      : 'Đã tắt (chỉ dùng dữ liệu trên máy)';

    // Sync tiles
    el.toggleMicBtn.classList.toggle('is-on', state.micActive);
    el.toggleMicBtn.setAttribute('aria-pressed', String(state.micActive));
    el.micStateLabel.textContent = state.micActive ? 'Đang bật' : 'Đang tắt';
    el.chatMicBtn.classList.toggle('is-on', state.micActive);

    el.toggleCameraBtn.classList.toggle('is-on', state.cameraActive);
    el.toggleCameraBtn.setAttribute('aria-pressed', String(state.cameraActive));
    el.cameraStateLabel.textContent = state.cameraActive ? 'Đang bật' : 'Đang tắt';

    const spkOn = state.settings.speakerOn && state.settings.volume > 0;
    el.toggleSpeakerBtn.classList.toggle('is-on', spkOn);
    el.toggleSpeakerBtn.setAttribute('aria-pressed', String(spkOn));
    el.speakerStateLabel.textContent = spkOn ? `Bật (${state.settings.volume}%)` : 'Đang tắt';

    el.toggleInternetBtn.classList.toggle('is-on', state.settings.internetOn);
    el.toggleInternetBtn.setAttribute('aria-pressed', String(state.settings.internetOn));
    el.internetStateLabel.textContent = state.settings.internetOn ? (realNet ? 'Đang bật' : 'Không mạng') : 'Đã tắt';
    el.internetSwitch.checked = state.settings.internetOn;

    el.volumeSlider.value = state.settings.volume;
    el.volumeReadout.textContent = `${state.settings.volume}%`;
    el.rateSlider.value = state.settings.rate;
    el.rateReadout.textContent = `${Number(state.settings.rate).toFixed(2).replace(/\.00$/, '.0')}x`;
    el.wikiSwitch.checked = state.settings.wikiOn;
    el.weatherSwitch.checked = state.settings.weatherOn;
    el.citySelect.value = state.settings.city;
    el.aiProviderSelect.value = state.settings.aiProvider;
    el.aiConfigFields.hidden = state.settings.aiProvider === 'local';
    el.aiEndpointInput.value = state.settings.aiEndpoint || '';
    el.aiModelInput.value = state.settings.aiModel || '';
    el.aiKeyInput.value = state.settings.aiKey || '';
  }

  window.addEventListener('online', () => {
    updateStatusUI();
    showToast('Đã kết nối lại Internet');
  });
  window.addEventListener('offline', () => {
    updateStatusUI();
    showToast('Thiết bị đã mất mạng — chuyển sang chế độ cục bộ');
  });

  // ==================== SPEAKER / TTS ENGINE ====================
  let cachedVoices = [];
  function populateVoices() {
    if (!('speechSynthesis' in window)) return;
    cachedVoices = window.speechSynthesis.getVoices() || [];
    const viVoices = cachedVoices.filter(v => /vi/i.test(v.lang));
    const otherVoices = cachedVoices.filter(v => !/vi/i.test(v.lang)).slice(0, 12);
    const list = [...viVoices, ...otherVoices];
    const current = state.settings.voiceURI;
    el.voiceSelect.innerHTML = '<option value="">Giọng tiếng Việt mặc định</option>';
    list.forEach(v => {
      const opt = document.createElement('option');
      opt.value = v.voiceURI;
      opt.textContent = `${v.name} (${v.lang})`;
      if (v.voiceURI === current) opt.selected = true;
      el.voiceSelect.appendChild(opt);
    });
  }
  if ('speechSynthesis' in window) {
    populateVoices();
    window.speechSynthesis.onvoiceschanged = populateVoices;
  }

  let speakTimer = null;
  let speakGuardTimer = null;
  let ttsUnlocked = false;

  function unlockTTS() {
    if (ttsUnlocked || !('speechSynthesis' in window)) return;
    ttsUnlocked = true;
    try {
      const warm = new SpeechSynthesisUtterance(' ');
      warm.volume = 0;
      warm.rate = 2;
      window.speechSynthesis.speak(warm);
    } catch (_) {}
  }

  function stopSpeaking() {
    clearTimeout(speakTimer);
    clearTimeout(speakGuardTimer);
    if ('speechSynthesis' in window) {
      try { window.speechSynthesis.cancel(); } catch (_) {}
    }
    state.speaking = false;
    updateStatusUI();
  }

  function speakText(text, afterEmo = 'neutral') {
    if (!state.settings.speakerOn || state.settings.volume <= 0 || !('speechSynthesis' in window)) {
      return;
    }
    clearTimeout(speakTimer);
    clearTimeout(speakGuardTimer);
    const clean = String(text || '').replace(/[*_#`~>]/g, '').replace(/\s+/g, ' ').trim();
    if (!clean) return;

    try {
      if (window.speechSynthesis.speaking || window.speechSynthesis.pending) {
        window.speechSynthesis.cancel();
      }
      if (window.speechSynthesis.paused) {
        window.speechSynthesis.resume();
      }
    } catch (_) {}

    // Small delay avoids Chrome/Android cancelling the newly queued utterance right after cancel()
    speakTimer = setTimeout(() => {
      try {
        const utter = new SpeechSynthesisUtterance(clean.slice(0, 500));
        utter.lang = 'vi-VN';
        utter.volume = Math.max(0, Math.min(1, state.settings.volume / 100));
        utter.rate = Math.max(0.7, Math.min(1.5, Number(state.settings.rate) || 1));

        const voices = window.speechSynthesis.getVoices() || cachedVoices || [];
        let voice = voices.find(v => v.voiceURI === state.settings.voiceURI);
        if (!voice) voice = voices.find(v => /vi[-_]?VN/i.test(v.lang)) || voices.find(v => /vi/i.test(v.lang));
        if (voice) utter.voice = voice;

        utter.onstart = () => {
          state.speaking = true;
          if (!state.manualEmotion) setEmotion('speaking');
          updateStatusUI();
        };
        const finishSpeak = () => {
          clearTimeout(speakGuardTimer);
          state.speaking = false;
          if (!state.manualEmotion && !state.thinking) {
            setEmotion(state.micActive ? 'listening' : afterEmo, afterEmo !== 'neutral', 2400);
          }
          updateStatusUI();
        };
        utter.onend = finishSpeak;
        utter.onerror = finishSpeak;

        // Safety fallback if mobile browser drops onend event
        const estMs = Math.min(20000, Math.max(3500, clean.length * 85));
        speakGuardTimer = setTimeout(() => {
          if (state.speaking) finishSpeak();
        }, estMs);

        window.speechSynthesis.resume();
        window.speechSynthesis.speak(utter);
      } catch (_) {
        state.speaking = false;
        updateStatusUI();
      }
    }, 80);
  }

  function adjustVolume(delta) {
    const next = Math.max(0, Math.min(100, Number(state.settings.volume) + delta));
    state.settings.volume = next;
    if (next > 0) state.settings.speakerOn = true;
    saveState();
    updateStatusUI();
    showToast(`Âm lượng loa: ${next}%`);
  }

  // ==================== MIC & SPEECH RECOGNITION ====================
  // Note: Do NOT open getUserMedia({ audio: true }) at the same time as SpeechRecognition,
  // because Android Chrome locks the mic exclusively and causes SpeechRecognition to receive silence!
  let recognition = null;
  let micStarting = false;

  function resetDotsTransform() {
    el.dotEls.forEach(d => { d.style.transform = ''; });
  }

  function stopAudioVisualizer() {
    resetDotsTransform();
  }

  function stopMic() {
    state.micActive = false;
    micStarting = false;
    if (recognition) {
      const r = recognition;
      recognition = null;
      try { r.stop(); } catch (_) {}
    }
    stopAudioVisualizer();
    if (!state.manualEmotion && !state.speaking && !state.thinking) setEmotion('neutral');
    updateStatusUI();
  }

  function startMic() {
    if (micStarting) return;
    unlockTTS();
    stopSpeaking();

    const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRec) {
      setStatusLine('Trình duyệt chưa hỗ trợ Mic nhận giọng nói — hãy gõ câu hỏi trong ⚙.');
      showToast('Hãy mở bằng Chrome hoặc gõ tin nhắn trong ⚙ Trò chuyện');
      return;
    }

    if (recognition) {
      try { recognition.abort(); } catch (_) {}
      recognition = null;
    }

    let lastTranscript = '';
    let handledResult = false;
    let hadError = false;
    micStarting = true;

    try {
      const rec = new SpeechRec();
      recognition = rec;
      rec.lang = 'vi-VN';
      rec.continuous = false;
      rec.interimResults = true;
      rec.maxAlternatives = 1;

      rec.onstart = () => {
        micStarting = false;
        state.micActive = true;
        state.manualEmotion = false;
        setEmotion('listening');
        setStatusLine('Đang nghe bạn nói...');
        updateStatusUI();
      };

      rec.onspeechstart = () => {
        setStatusLine('Đang nhận giọng nói...');
      };

      rec.onresult = (event) => {
        let fullFinal = '';
        let fullInterim = '';
        for (let i = 0; i < event.results.length; i++) {
          const seg = event.results[i];
          const text = seg && seg[0] ? String(seg[0].transcript || '').trim() : '';
          if (!text) continue;
          if (seg.isFinal) fullFinal += (fullFinal ? ' ' : '') + text;
          else fullInterim += (fullInterim ? ' ' : '') + text;
        }
        const combined = (fullFinal + (fullInterim ? ' ' + fullInterim : '')).trim();
        if (combined) {
          lastTranscript = combined;
          setStatusLine(`“${combined}”`);
        }
        if (fullFinal.trim() && !handledResult) {
          handledResult = true;
          const spoken = combined || fullFinal.trim();
          state.micActive = false;
          try { rec.stop(); } catch (_) {}
          handleUserMessage(spoken, 'mic');
        }
      };

      rec.onerror = (event) => {
        micStarting = false;
        hadError = true;
        const err = event.error || 'unknown';
        state.micActive = false;
        if (err === 'aborted') return;
        if (err === 'not-allowed' || err === 'service-not-allowed') {
          const hint = location.protocol === 'content:' || location.protocol === 'file:'
            ? 'Lỗi mic: not-allowed (hãy mở qua HTTPS hoặc localhost)'
            : 'Lỗi mic hoặc chưa cấp quyền: not-allowed';
          setStatusLine(hint);
          showToast('Chưa được cấp quyền Mic. Hãy kiểm tra cài đặt trình duyệt.');
        } else if (err === 'no-speech') {
          setStatusLine('Chưa nghe thấy giọng nói. Chạm đôi mắt để thử lại.');
        } else if (err === 'network') {
          setStatusLine('Nhận diện giọng nói cần mạng Internet.');
          showToast('Không kết nối được dịch vụ nhận giọng nói.');
        } else if (err === 'audio-capture') {
          setStatusLine('Mic đang bị ứng dụng khác sử dụng hoặc chưa sẵn sàng.');
        } else {
          setStatusLine(`Lỗi mic: ${err}`);
        }
        if (!state.manualEmotion && !state.thinking && !state.speaking) setEmotion('neutral');
        updateStatusUI();
      };

      rec.onend = () => {
        micStarting = false;
        state.micActive = false;
        if (recognition === rec) recognition = null;

        // Android Chrome often ends without marking the last interim result as isFinal!
        if (!handledResult && lastTranscript.trim()) {
          handledResult = true;
          handleUserMessage(lastTranscript.trim(), 'mic');
          return;
        }
        if (!handledResult && !hadError && !state.thinking && !state.speaking) {
          setStatusLine('Chưa nghe rõ câu hỏi — chạm đôi mắt để nói lại hoặc gõ trong ⚙.');
        }
        if (!state.thinking && !state.speaking && !state.manualEmotion) {
          setEmotion('neutral');
        }
        updateStatusUI();
      };

      rec.start();
    } catch (e) {
      micStarting = false;
      state.micActive = false;
      recognition = null;
      setStatusLine('Không thể bật mic: ' + (e.message || 'unknown'));
      updateStatusUI();
    }
  }

  function toggleMic() {
    if (state.micActive) {
      stopMic();
      setStatusLine('Đã tắt mic.');
    } else {
      startMic();
    }
  }

  // ==================== CAMERA SPLIT-SCREEN (BOTTOM HALF) ====================
  let cameraStream = null;
  let demoAnimId = null;

  function stopDemoCamera() {
    if (demoAnimId) cancelAnimationFrame(demoAnimId);
    demoAnimId = null;
    state.demoCameraActive = false;
    el.demoVideoCanvas.classList.add('hidden');
  }

  function startDemoCamera() {
    el.videoOverlayMsg.hidden = true;
    el.cameraVideo.classList.add('hidden');
    el.demoVideoCanvas.classList.remove('hidden');
    state.demoCameraActive = true;
    el.videoTag.textContent = 'Xem trước Video';
    const canvas = el.demoVideoCanvas;
    const ctx = canvas.getContext('2d');
    let t = 0;

    function draw() {
      if (!state.cameraActive || !state.demoCameraActive) return;
      const w = canvas.clientWidth || 360;
      const h = canvas.clientHeight || 360;
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
      }
      t += 0.025;
      const grad = ctx.createLinearGradient(0, 0, w, h);
      grad.addColorStop(0, '#071b24');
      grad.addColorStop(0.5, '#0b2f3d');
      grad.addColorStop(1, '#051218');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, h);

      // Clean radar-like camera focus frame
      ctx.strokeStyle = 'rgba(0, 236, 255, 0.22)';
      ctx.lineWidth = 1.5;
      const cx = w / 2, cy = h / 2;
      const r = Math.min(w, h) * (0.24 + Math.sin(t) * 0.02);
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.stroke();

      ctx.strokeStyle = 'rgba(0, 236, 255, 0.48)';
      ctx.beginPath();
      ctx.arc(cx, cy, r * 0.55, t, t + Math.PI * 0.65);
      ctx.stroke();

      // Corner brackets
      const pad = 26, len = 22;
      ctx.strokeStyle = 'rgba(0, 240, 255, 0.55)';
      ctx.lineWidth = 2;
      [[pad, pad, 1, 1], [w - pad, pad, -1, 1], [pad, h - pad, 1, -1], [w - pad, h - pad, -1, -1]].forEach(([x, y, dx, dy]) => {
        ctx.beginPath();
        ctx.moveTo(x + len * dx, y);
        ctx.lineTo(x, y);
        ctx.lineTo(x, y + len * dy);
        ctx.stroke();
      });

      ctx.fillStyle = 'rgba(205, 246, 255, 0.85)';
      ctx.font = '500 13px -apple-system, BlinkMacSystemFont, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('Vùng Video nửa dưới (Chế độ mô phỏng)', cx, cy + r + 26);

      demoAnimId = requestAnimationFrame(draw);
    }
    draw();
  }

  async function startCamera() {
    el.body.classList.add('camera-active');
    el.videoPane.hidden = false;
    state.cameraActive = true;
    el.videoOverlayMsg.hidden = true;
    stopDemoCamera();
    el.cameraVideo.classList.remove('hidden');
    el.cameraVideo.classList.toggle('mirrored', state.settings.facingMode === 'user');
    el.videoTag.textContent = state.settings.facingMode === 'user' ? 'Camera trước' : 'Camera sau';
    updateStatusUI();

    if (cameraStream) {
      cameraStream.getTracks().forEach(t => t.stop());
      cameraStream = null;
    }

    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      el.videoErrorText.textContent = 'Trình duyệt hoặc đường dẫn này chưa hỗ trợ mở Camera (cần HTTPS hoặc localhost).';
      el.videoOverlayMsg.hidden = false;
      return;
    }

    try {
      cameraStream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: state.settings.facingMode } },
        audio: false
      });
      el.cameraVideo.srcObject = cameraStream;
      await el.cameraVideo.play().catch(() => {});
      setEmotion('happy', true, 1600);
      setStatusLine('Camera đang mở ở nửa màn hình phía dưới.');
    } catch (err) {
      el.videoErrorText.textContent = 'Không thể mở camera (' + (err && err.name ? err.name : 'permission') + '). Hãy cấp quyền hoặc bấm xem trước.';
      el.videoOverlayMsg.hidden = false;
    }
  }

  function stopCamera() {
    if (cameraStream) {
      cameraStream.getTracks().forEach(t => t.stop());
      cameraStream = null;
    }
    stopDemoCamera();
    el.cameraVideo.srcObject = null;
    state.cameraActive = false;
    el.body.classList.remove('camera-active');
    el.videoPane.hidden = true;
    updateStatusUI();
    setStatusLine('Đã tắt camera.');
  }

  function toggleCamera() {
    if (state.cameraActive) stopCamera();
    else startCamera();
  }

  function flipCamera() {
    state.settings.facingMode = state.settings.facingMode === 'user' ? 'environment' : 'user';
    saveState();
    if (state.cameraActive) startCamera();
  }

  async function captureAndAnalyzeFrame() {
    const canvas = el.videoCanvas;
    let width = 320, height = 240;
    let sourceEl = null;

    if (state.demoCameraActive) {
      sourceEl = el.demoVideoCanvas;
      width = sourceEl.width || 320;
      height = sourceEl.height || 240;
    } else if (cameraStream && el.cameraVideo.videoWidth > 0) {
      sourceEl = el.cameraVideo;
      width = el.cameraVideo.videoWidth;
      height = el.cameraVideo.videoHeight;
    } else {
      showToast('Chưa có khung hình camera để chụp!');
      return;
    }

    const scale = Math.min(1, 512 / Math.max(width, height));
    canvas.width = Math.round(width * scale);
    canvas.height = Math.round(height * scale);
    const ctx = canvas.getContext('2d');
    ctx.drawImage(sourceEl, 0, 0, canvas.width, canvas.height);
    state.lastSnapshotDataUrl = canvas.toDataURL('image/jpeg', 0.78);

    // Quick local lighting analysis
    const px = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
    let lumSum = 0, rSum = 0, gSum = 0, bSum = 0, count = 0;
    for (let i = 0; i < px.length; i += 16) {
      rSum += px[i]; gSum += px[i + 1]; bSum += px[i + 2];
      lumSum += 0.299 * px[i] + 0.587 * px[i + 1] + 0.114 * px[i + 2];
      count++;
    }
    const avgLum = Math.round(lumSum / Math.max(1, count));
    const tone = avgLum > 165 ? 'khá sáng' : avgLum > 85 ? 'đủ sáng' : 'hơi tối';
    const r = rSum / count, g = gSum / count, b = bSum / count;
    const dominant = b > r && b > g ? 'xanh dương/lạnh' : r > g && r > b ? 'ấm/đỏ cam' : 'xanh lá/trung tính';

    const promptMsg = state.settings.aiProvider !== 'local' && state.settings.aiKey && isOnlineActive()
      ? 'Hãy mô tả những gì bạn thấy trong ảnh camera này bằng tiếng Việt ngắn gọn.'
      : null;

    if (promptMsg) {
      await handleUserMessage(promptMsg, 'camera');
    } else {
      const reply = `Tôi đã chụp khung hình camera (${width}×${height}px). Ánh sáng hiện tại ${tone} (mức ${avgLum}/255), tông màu chủ đạo ${dominant}. Bạn có thể gắn API Key Gemini/OpenAI trong mục Web & Xuất để tôi nhận diện đồ vật chi tiết hơn.`;
      addMessage('user', '[Chụp ảnh từ Camera]', 'neutral', 'Camera');
      addMessage('bot', reply, 'surprised', 'Camera cục bộ');
      setEmotion('surprised', true, 2200);
      setStatusLine(reply);
      speakText(reply, 'happy');
      showToast('Đã chụp & phân tích khung hình!');
    }
  }

  // ==================== CONVERSATIONS & TOPICS ====================
  function getActiveTopic() {
    let t = state.topics.find(x => x.id === state.activeTopicId);
    if (!t) {
      t = createWelcomeTopic();
      state.topics.unshift(t);
      state.activeTopicId = t.id;
      saveState();
    }
    return t;
  }

  function addMessage(role, text, emotion = 'neutral', source = '') {
    const topic = getActiveTopic();
    const msg = {
      id: 'msg_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6),
      role,
      text,
      emotion,
      source,
      ts: Date.now()
    };
    topic.messages.push(msg);
    topic.updatedAt = msg.ts;

    // Auto-title new topic from first user question
    if (role === 'user' && topic.title === 'Mục trò chuyện mới') {
      topic.title = text.slice(0, 34) + (text.length > 34 ? '…' : '');
    }

    saveState();
    renderTopicsList();
    renderActiveMessages();
    return msg;
  }

  function createNewTopic(openDetail = true) {
    const now = Date.now();
    const topic = {
      id: 'topic_' + now,
      title: 'Mục trò chuyện mới',
      createdAt: now,
      updatedAt: now,
      messages: []
    };
    state.topics.unshift(topic);
    state.activeTopicId = topic.id;
    saveState();
    if (openDetail) state.chatView = 'detail';
    renderChatTab();
    showToast('Đã tạo mục trò chuyện mới');
  }

  function deleteTopic(id) {
    state.topics = state.topics.filter(t => t.id !== id);
    if (!state.topics.length) {
      const fresh = createWelcomeTopic();
      state.topics.push(fresh);
      state.activeTopicId = fresh.id;
      state.chatView = 'list';
    } else if (state.activeTopicId === id) {
      state.activeTopicId = state.topics[0].id;
      state.chatView = 'list';
    }
    saveState();
    renderChatTab();
    showToast('Đã xóa mục trò chuyện');
  }

  function deleteMessage(msgId) {
    const topic = getActiveTopic();
    topic.messages = topic.messages.filter(m => m.id !== msgId);
    topic.updatedAt = Date.now();
    saveState();
    renderTopicsList();
    renderActiveMessages();
    showToast('Đã xóa câu hỏi/tin nhắn');
  }

  // ==================== SAFE MATH HELPER ====================
  function trySafeMath(text) {
    let expr = text.toLowerCase()
      .replace(/tính|bao nhiêu|bằng mấy|bằng|kết quả/g, '')
      .replace(/cộng/g, '+')
      .replace(/trừ/g, '-')
      .replace(/nhân|×|x(?=\s*\d)/g, '*')
      .replace(/chia|÷/g, '/')
      .replace(/,/g, '.')
      .replace(/[^\d+\-*/().%\s]/g, '')
      .trim();
    if (!expr || !/\d/.test(expr) || !/[+\-*/]/.test(expr)) return null;
    if (!/^[\d+\-*/().%\s]+$/.test(expr)) return null;
    try {
      const val = Function('"use strict"; return (' + expr + ');')();
      if (typeof val === 'number' && Number.isFinite(val)) {
        return Number.isInteger(val) ? String(val) : String(Number(val.toFixed(4)));
      }
    } catch (_) {}
    return null;
  }

  // ==================== INTERNET SOURCES & AI BRAIN ====================
  async function fetchWeather() {
    const [lat, lon, cityName] = (state.settings.city || '21.0285,105.8542,Hà Nội').split(',');
    const url = `https://api.open-meteo.com/v1/forecast?latitude=${encodeURIComponent(lat)}&longitude=${encodeURIComponent(lon)}&current=temperature_2m,relative_humidity_2m,weather_code,wind_speed_10m&timezone=auto`;
    const res = await fetch(url);
    if (!res.ok) throw new Error('weather_failed');
    const data = await res.json();
    const c = data.current || {};
    const codeMap = {
      0: 'trời quang đãng', 1: 'ít mây', 2: 'có mây rải rác', 3: 'nhiều mây',
      45: 'có sương mù', 51: 'mưa phùn nhẹ', 61: 'mưa nhẹ', 63: 'mưa vừa',
      65: 'mưa to', 80: 'mưa rào nhẹ', 95: 'có dông'
    };
    const desc = codeMap[c.weather_code] || 'ổn định';
    return `Thời tiết tại ${cityName || 'khu vực đã chọn'} hiện tại: ${Math.round(c.temperature_2m)}°C, ${desc}, độ ẩm ${c.relative_humidity_2m}%, gió ${c.wind_speed_10m} km/h.`;
  }

  async function fetchWikipediaSummary(query) {
    const cleaned = query
      .replace(/là gì|la gi|ở đâu|o dau|ai là|ai la|tìm hiểu về|giải thích|cho tôi biết về|nói về|hãy cho biết|là ai|\?/gi, '')
      .trim();
    if (!cleaned || cleaned.length < 2) return null;
    const searchUrl = `https://vi.wikipedia.org/w/api.php?action=query&list=search&srsearch=${encodeURIComponent(cleaned)}&srlimit=1&utf8=1&format=json&origin=*`;
    const sRes = await fetch(searchUrl);
    if (!sRes.ok) return null;
    const sJson = await sRes.json();
    const first = sJson?.query?.search?.[0];
    if (!first) return null;

    const sumUrl = `https://vi.wikipedia.org/w/api.php?action=query&prop=extracts&exintro=1&explaintext=1&exsentences=3&titles=${encodeURIComponent(first.title)}&format=json&origin=*`;
    const eRes = await fetch(sumUrl);
    if (!eRes.ok) return null;
    const eJson = await eRes.json();
    const pages = eJson?.query?.pages || {};
    const page = Object.values(pages)[0];
    if (!page || !page.extract) return null;
    return {
      title: page.title,
      text: page.extract.trim()
    };
  }

  async function callExternalAI(userText, localHits, includeImage) {
    const { aiProvider, aiKey, aiEndpoint, aiModel } = state.settings;
    if (!aiKey) throw new Error('missing_key');

    const memoryContext = localHits.length
      ? '\n\nDữ liệu tham khảo từ bộ nhớ điện thoại người dùng:\n' +
        localHits.map(h => `- [${h.item.folder}/${h.item.name}]: ${h.snippet}`).join('\n')
      : '';

    const systemPrompt = 'Bạn là Jarvis Mini, một bot AI trợ lý tiếng Việt thân thiện có đôi mắt biểu cảm trên điện thoại. Trả lời ngắn gọn, tự nhiên, rõ ràng, dễ đọc thành tiếng.' + memoryContext;

    const history = getActiveTopic().messages.slice(-8).map(m => ({
      role: m.role === 'bot' ? 'assistant' : 'user',
      content: m.text
    }));

    if (aiProvider === 'gemini') {
      const model = (aiModel || 'gemini-2.5-flash').trim();
      const base = (aiEndpoint || 'https://generativelanguage.googleapis.com/v1beta/models').replace(/\/$/, '');
      const url = `${base}/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(aiKey)}`;
      const parts = [{ text: userText }];
      if (includeImage && state.lastSnapshotDataUrl) {
        const b64 = state.lastSnapshotDataUrl.split(',')[1];
        if (b64) parts.push({ inline_data: { mime_type: 'image/jpeg', data: b64 } });
      }
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          system_instruction: { parts: [{ text: systemPrompt }] },
          contents: [
            ...history.slice(0, -1).map(h => ({ role: h.role === 'assistant' ? 'model' : 'user', parts: [{ text: h.content }] })),
            { role: 'user', parts }
          ]
        })
      });
      if (!res.ok) throw new Error('Gemini API HTTP ' + res.status);
      const data = await res.json();
      const out = data?.candidates?.[0]?.content?.parts?.map(p => p.text).filter(Boolean).join('\n');
      if (!out) throw new Error('empty_response');
      return { text: out.trim(), source: `Gemini (${model})` };
    }

    if (aiProvider === 'openai') {
      const url = (aiEndpoint || 'https://api.openai.com/v1/chat/completions').trim();
      const model = (aiModel || 'gpt-4o-mini').trim();
      let userContent = userText;
      if (includeImage && state.lastSnapshotDataUrl) {
        userContent = [
          { type: 'text', text: userText },
          { type: 'image_url', image_url: { url: state.lastSnapshotDataUrl } }
        ];
      }
      const res = await fetch(url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${aiKey}`
        },
        body: JSON.stringify({
          model,
          messages: [
            { role: 'system', content: systemPrompt },
            ...history.slice(0, -1),
            { role: 'user', content: userContent }
          ]
        })
      });
      if (!res.ok) throw new Error('OpenAI API HTTP ' + res.status);
      const data = await res.json();
      const out = data?.choices?.[0]?.message?.content;
      if (!out) throw new Error('empty_response');
      return { text: String(out).trim(), source: `AI (${model})` };
    }
    throw new Error('unsupported');
  }

  function handleDirectCommand(raw) {
    const n = normalizeVi(raw);

    if (/^(bat|mo) camera|bat video|mo video/.test(n)) {
      startCamera();
      return { text: 'Đã bật camera ở nửa màn hình phía dưới rồi nhé!', emotion: 'happy', source: 'Lệnh hệ thống' };
    }
    if (/^(tat|dong) camera|tat video/.test(n)) {
      stopCamera();
      return { text: 'Đã tắt camera. Tôi quay lại toàn màn hình rồi!', emotion: 'neutral', source: 'Lệnh hệ thống' };
    }
    if (/doi camera|camera sau|camera truoc/.test(n)) {
      flipCamera();
      return { text: `Đã chuyển sang ${state.settings.facingMode === 'user' ? 'camera trước' : 'camera sau'}.`, emotion: 'happy', source: 'Lệnh hệ thống' };
    }
    if (/tang am luong|noi to len|to hon/.test(n)) {
      adjustVolume(15);
      return { text: `Đã tăng âm lượng lên ${state.settings.volume}%.`, emotion: 'happy', source: 'Lệnh hệ thống' };
    }
    if (/giam am luong|noi nho lai|nho hon/.test(n)) {
      adjustVolume(-15);
      return { text: `Đã giảm âm lượng xuống ${state.settings.volume}%.`, emotion: 'neutral', source: 'Lệnh hệ thống' };
    }
    if (/tat tieng|tat loa|im lang/.test(n)) {
      state.settings.speakerOn = false;
      saveState(); updateStatusUI();
      return { text: 'Đã tắt tiếng loa.', emotion: 'sleepy', source: 'Lệnh hệ thống' };
    }
    if (/bat tieng|bat loa/.test(n)) {
      state.settings.speakerOn = true;
      if (state.settings.volume === 0) state.settings.volume = 60;
      saveState(); updateStatusUI();
      return { text: `Đã bật lại loa ở mức ${state.settings.volume}%.`, emotion: 'happy', source: 'Lệnh hệ thống' };
    }
    if (/tat mang|tat internet|ngat internet|che do offline/.test(n)) {
      state.settings.internetOn = false;
      saveState(); updateStatusUI();
      return { text: 'Đã tắt kết nối Internet. Tôi chỉ dùng dữ liệu lưu trên máy.', emotion: 'neutral', source: 'Lệnh hệ thống' };
    }
    if (/bat mang|bat internet|che do online/.test(n)) {
      state.settings.internetOn = true;
      saveState(); updateStatusUI();
      return { text: 'Đã bật kết nối Internet để tăng nguồn thông tin!', emotion: 'happy', source: 'Lệnh hệ thống' };
    }
    if (/mo cai dat|mo setting/.test(n)) {
      openDrawer('controls');
      return { text: 'Đã mở bảng cài đặt hình bánh răng.', emotion: 'neutral', source: 'Lệnh hệ thống' };
    }
    if (/dong cai dat|dong setting/.test(n)) {
      closeDrawer();
      return { text: 'Đã đóng bảng cài đặt.', emotion: 'neutral', source: 'Lệnh hệ thống' };
    }
    if (/may gio|bay gio la may gio|gio hien tai/.test(n)) {
      const now = new Date();
      return {
        text: `Bây giờ là ${now.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })}, ngày ${now.toLocaleDateString('vi-VN')}.`,
        emotion: 'happy',
        source: 'Đồng hồ máy'
      };
    }
    if (/hom nay ngay may|ngay bao nhieu|thu may/.test(n)) {
      const now = new Date();
      return {
        text: `Hôm nay là ${now.toLocaleDateString('vi-VN', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}.`,
        emotion: 'neutral',
        source: 'Đồng hồ máy'
      };
    }
    // Emotion test commands
    if (/bieu cam vui|cuoi len|vui len/.test(n)) return { text: 'Hehe, tôi đang rất vui đây!', emotion: 'happy', source: 'Cảm xúc' };
    if (/bieu cam buon|buon di/.test(n)) return { text: 'Ôi, tôi hơi buồn một chút...', emotion: 'sad', source: 'Cảm xúc' };
    if (/bieu cam yeu|tha tim/.test(n)) return { text: 'Gửi bạn thật nhiều trái tim nè!', emotion: 'love', source: 'Cảm xúc' };
    if (/bieu cam gian|tuc gian/.test(n)) return { text: 'Hừm, tôi đang nghiêm túc đấy nhé!', emotion: 'angry', source: 'Cảm xúc' };
    if (/bieu cam ngac nhien/.test(n)) return { text: 'Ồ! Thật bất ngờ quá!', emotion: 'surprised', source: 'Cảm xúc' };
    if (/di ngu|buon ngu/.test(n)) return { text: 'Khò... tôi nghỉ ngơi một chút nhé.', emotion: 'sleepy', source: 'Cảm xúc' };

    const mathVal = trySafeMath(raw);
    if (mathVal !== null) {
      return { text: `Kết quả là ${mathVal}.`, emotion: 'happy', source: 'Máy tính cục bộ' };
    }
    return null;
  }

  async function handleUserMessage(rawText, origin = 'text') {
    const text = String(rawText || '').trim();
    if (!text) return;

    state.manualEmotion = false;
    addMessage('user', text, detectEmotionFromText(text), origin === 'mic' ? 'Mic' : origin === 'camera' ? 'Camera' : 'Nhập tay');
    setStatusLine(`Bạn: “${text}”`);

    // 1. Direct commands
    const cmd = handleDirectCommand(text);
    if (cmd) {
      addMessage('bot', cmd.text, cmd.emotion, cmd.source);
      setEmotion(cmd.emotion, true, 3200);
      setStatusLine(cmd.text);
      speakText(cmd.text, cmd.emotion);
      return;
    }

    // 2. Search local phone memory
    const localHits = searchMemory(text, 3);
    state.thinking = true;
    setEmotion('thinking');
    updateStatusUI();
    setStatusLine('Đang suy nghĩ...');

    let replyText = '';
    let replySource = 'Jarvis cục bộ';
    let replyEmotion = detectEmotionFromText(text);

    try {
      const online = isOnlineActive();
      const n = normalizeVi(text);

      // 3. External configured AI API (Gemini / OpenAI)
      if (online && state.settings.aiProvider !== 'local' && state.settings.aiKey) {
        try {
          const aiRes = await callExternalAI(text, localHits, origin === 'camera');
          replyText = aiRes.text;
          replySource = aiRes.source;
          replyEmotion = detectEmotionFromText(replyText);
        } catch (err) {
          showToast('Lỗi API AI, chuyển sang trả lời nội bộ');
        }
      }

      // 4. Weather query via Open-Meteo
      if (!replyText && online && state.settings.weatherOn && /(thoi tiet|nhiet do|troi mua|troi nang|do am)/.test(n)) {
        try {
          replyText = await fetchWeather();
          replySource = 'Internet · Open-Meteo';
          replyEmotion = 'happy';
        } catch (_) {}
      }

      // 5. Local phone folder knowledge hit
      if (!replyText && localHits.length > 0 && localHits[0].score >= 3) {
        const best = localHits[0];
        replyText = `Theo thư mục “${best.item.folder}/${best.item.name}” trong bộ nhớ máy:\n${best.snippet}`;
        if (localHits.length > 1) {
          replyText += `\n\n(Ngoài ra còn liên quan tới: ${localHits.slice(1).map(h => h.item.name).join(', ')})`;
        }
        replySource = `Bộ nhớ máy (${best.item.name})`;
        replyEmotion = 'happy';
      }

      // 6. Wikipedia Vietnamese lookup if Internet ON
      if (!replyText && online && state.settings.wikiOn && text.length >= 4 && !/(chao|hello|hi|tam biet|cam on|khoe khong|ten gi)/.test(n)) {
        try {
          const wiki = await fetchWikipediaSummary(text);
          if (wiki && wiki.text) {
            replyText = wiki.text;
            replySource = `Internet · Wikipedia (${wiki.title})`;
            replyEmotion = 'surprised';
          }
        } catch (_) {}
      }

      // 7. Friendly built-in Vietnamese brain
      if (!replyText) {
        if (/(chao|hello|hi|hey)/.test(n)) {
          replyText = 'Chào bạn! Hôm nay bạn muốn tôi hỗ trợ gì nào?';
          replyEmotion = 'happy';
        } else if (/(ten gi|ban la ai|gioi thieu)/.test(n)) {
          replyText = 'Tôi là Jarvis Mini, bot AI chạy ngay trên điện thoại của bạn. Tôi có thể nghe, nói, mở camera nửa màn hình, đọc dữ liệu từ thư mục máy và tra cứu Internet khi bật mạng.';
          replyEmotion = 'happy';
        } else if (/(khoe khong|on khong)/.test(n)) {
          replyText = 'Đôi mắt tôi vẫn sáng rực và sẵn sàng giúp bạn đây! Còn bạn thì sao?';
          replyEmotion = 'love';
        } else if (/(cam on|thank)/.test(n)) {
          replyText = 'Không có gì đâu! Luôn sẵn sàng đồng hành cùng bạn.';
          replyEmotion = 'love';
        } else if (/(ke chuyen cuoi|chuyen cuoi|hai huoc)/.test(n)) {
          const jokes = [
            'Hỏi: Vì sao con cá không bao giờ nói dối? Đáp: Vì ai nhìn cũng thấy… trong suốt!',
            'Robot vào quán cà phê: “Cho tôi một ly RAM nóng ít bug nhé!”',
            'Hôm nay tôi thử chớp mắt 1.000 lần cho giống người, giờ thấy tỉnh táo hẳn luôn!'
          ];
          replyText = jokes[Math.floor(Math.random() * jokes.length)];
          replyEmotion = 'happy';
        } else if (!state.settings.internetOn) {
          replyText = `Hiện đang tắt Internet nên tôi chưa tìm trực tuyến cho “${text}”. Tôi đã lưu câu hỏi này vào mục trò chuyện; bạn có thể thêm tệp vào Bộ nhớ máy hoặc bật Internet trong nút ⚙.`;
          replySource = 'Offline · Cục bộ';
          replyEmotion = 'thinking';
        } else {
          replyText = `Tôi đã lưu câu hỏi “${text}” vào mục trò chuyện. Bạn có thể thêm tài liệu vào tab Bộ nhớ hoặc gắn API Key Gemini/OpenAI trong mục Web & Xuất để tôi trả lời chuyên sâu hơn.`;
          replyEmotion = 'thinking';
        }
      }
    } finally {
      state.thinking = false;
      updateStatusUI();
    }

    addMessage('bot', replyText, replyEmotion, replySource);
    setEmotion(replyEmotion, true, 3200);
    setStatusLine(replyText);
    speakText(replyText, replyEmotion);
  }

  // ==================== RENDERING UI ====================
  function renderTopicsList() {
    el.topicsCountLabel.textContent = `${state.topics.length} mục trò chuyện`;
    if (!state.topics.length) {
      el.topicsList.innerHTML = '<div class="empty-state">Chưa có mục trò chuyện nào. Bấm “+ Mục mới” để bắt đầu.</div>';
      return;
    }

    el.topicsList.innerHTML = '';
    state.topics.forEach(topic => {
      const card = document.createElement('div');
      card.className = 'list-card' + (topic.id === state.activeTopicId ? ' is-active' : '');

      const qCount = topic.messages.filter(m => m.role === 'user').length;
      const lastMsg = topic.messages[topic.messages.length - 1];

      const main = document.createElement('div');
      main.className = 'list-card-main';
      main.innerHTML = `
        <div class="list-card-title">${escapeHtml(topic.title)}</div>
        <div class="list-card-sub">${qCount} câu hỏi · ${escapeHtml(lastMsg ? lastMsg.text.slice(0, 48) : 'Chưa có tin nhắn')}</div>
      `;
      main.addEventListener('click', () => {
        state.activeTopicId = topic.id;
        state.chatView = 'detail';
        saveState();
        renderChatTab();
      });

      const actions = document.createElement('div');
      actions.className = 'list-card-actions';

      const delBtn = document.createElement('button');
      delBtn.type = 'button';
      delBtn.className = 'icon-danger-btn';
      delBtn.title = 'Xóa mục trò chuyện';
      delBtn.setAttribute('aria-label', 'Xóa mục trò chuyện');
      delBtn.innerHTML = '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/></svg>';
      delBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        deleteTopic(topic.id);
      });

      actions.appendChild(delBtn);
      card.appendChild(main);
      card.appendChild(actions);
      el.topicsList.appendChild(card);
    });
  }

  function renderActiveMessages() {
    const topic = getActiveTopic();
    el.activeTopicTitle.value = topic.title;
    if (!topic.messages.length) {
      el.messagesList.innerHTML = '<div class="empty-state">Chưa có câu hỏi nào trong mục này. Hãy nhập hoặc bấm Mic để hỏi Jarvis!</div>';
      return;
    }

    el.messagesList.innerHTML = '';
    topic.messages.forEach(msg => {
      const bubble = document.createElement('div');
      bubble.className = 'msg-bubble ' + (msg.role === 'user' ? 'user' : 'bot');

      const header = document.createElement('div');
      header.className = 'msg-header';
      header.innerHTML = `<span>${msg.role === 'user' ? 'Bạn' : 'Jarvis'} · ${formatTime(msg.ts)}</span>`;

      const del = document.createElement('button');
      del.type = 'button';
      del.className = 'msg-del-btn';
      del.textContent = 'Xóa';
      del.title = 'Xóa câu hỏi/tin nhắn này';
      del.addEventListener('click', () => deleteMessage(msg.id));
      header.appendChild(del);

      const textEl = document.createElement('div');
      textEl.className = 'msg-text';
      textEl.textContent = msg.text;

      bubble.appendChild(header);
      bubble.appendChild(textEl);

      if (msg.source) {
        const src = document.createElement('div');
        src.className = 'msg-source-tag';
        src.textContent = msg.source;
        bubble.appendChild(src);
      }

      el.messagesList.appendChild(bubble);
    });
    el.messagesList.scrollTop = el.messagesList.scrollHeight;
  }

  function renderChatTab() {
    const showList = state.chatView === 'list';
    el.chatListView.hidden = !showList;
    el.chatDetailView.hidden = showList;
    renderTopicsList();
    if (!showList) renderActiveMessages();
  }

  function renderMemoryList() {
    const q = normalizeVi(el.memorySearchInput.value || '');
    const filtered = state.memoryItems.filter(item => {
      if (!q) return true;
      return normalizeVi(`${item.folder} ${item.name} ${item.content}`).includes(q);
    });

    const folderMap = new Map();
    filtered.forEach(item => {
      const f = item.folder || 'Chung';
      if (!folderMap.has(f)) folderMap.set(f, []);
      folderMap.get(f).push(item);
    });

    const totalFolders = new Set(state.memoryItems.map(i => i.folder || 'Chung')).size;
    el.memoryStats.textContent = `${state.memoryItems.length} nội dung • ${totalFolders} thư mục`;

    if (!filtered.length) {
      el.memoryList.innerHTML = `<div class="empty-state">${state.memoryItems.length ? 'Không tìm thấy nội dung phù hợp.' : 'Chưa có tệp/thư mục nào. Bấm “+ Thêm tệp”, “+ Thêm thư mục” hoặc “+ Ghi chú”.'}</div>`;
      return;
    }

    el.memoryList.innerHTML = '';
    folderMap.forEach((items, folderName) => {
      const group = document.createElement('div');
      group.className = 'folder-group';

      const header = document.createElement('div');
      header.className = 'folder-header';
      header.innerHTML = `<span>📁 ${escapeHtml(folderName)} (${items.length})</span>`;

      const delFolderBtn = document.createElement('button');
      delFolderBtn.type = 'button';
      delFolderBtn.className = 'link-btn';
      delFolderBtn.style.color = '#ff8e9b';
      delFolderBtn.textContent = 'Xóa thư mục';
      delFolderBtn.addEventListener('click', async () => {
        for (const it of items) await dbDelete(STORE_FILES, it.id);
        await loadMemoryItems();
        showToast(`Đã xóa thư mục “${folderName}”`);
      });
      header.appendChild(delFolderBtn);
      group.appendChild(header);

      items.forEach(item => {
        const card = document.createElement('div');
        card.className = 'list-card';

        const cb = document.createElement('input');
        cb.type = 'checkbox';
        cb.className = 'checkbox-toggle';
        cb.checked = item.enabled !== false;
        cb.title = 'Cho phép bot sử dụng nội dung này';
        cb.addEventListener('change', async () => {
          item.enabled = cb.checked;
          await dbPut(STORE_FILES, item);
        });

        const main = document.createElement('div');
        main.className = 'list-card-main';
        main.innerHTML = `
          <div class="list-card-title">${escapeHtml(item.name)}</div>
          <div class="list-card-sub">${item.kind === 'note' ? 'Ghi chú' : item.kind === 'image' ? 'Hình ảnh' : formatBytes(item.size)} · ${formatTime(item.updatedAt)}</div>
        `;
        main.addEventListener('click', () => {
          el.previewTitle.textContent = item.name;
          el.previewMeta.textContent = `Thư mục: ${item.folder} · ${formatBytes(item.size)}`;
          el.previewBody.textContent = item.content || '(Tệp không có nội dung văn bản)';
          el.memoryPreview.hidden = false;
        });

        const delBtn = document.createElement('button');
        delBtn.type = 'button';
        delBtn.className = 'icon-danger-btn';
        delBtn.title = 'Xóa nội dung này';
        delBtn.setAttribute('aria-label', 'Xóa nội dung này');
        delBtn.innerHTML = '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/></svg>';
        delBtn.addEventListener('click', async () => {
          await dbDelete(STORE_FILES, item.id);
          await loadMemoryItems();
          el.memoryPreview.hidden = true;
          showToast(`Đã xóa “${item.name}”`);
        });

        card.appendChild(cb);
        card.appendChild(main);
        card.appendChild(delBtn);
        group.appendChild(card);
      });

      el.memoryList.appendChild(group);
    });
  }

  function renderCustomSources() {
    const list = state.settings.customSources || [];
    if (!list.length) {
      el.sourcesList.innerHTML = '<div class="section-meta" style="padding:4px 2px;">Chưa thêm nguồn web tùy chỉnh.</div>';
      return;
    }
    el.sourcesList.innerHTML = '';
    list.forEach((url, idx) => {
      const card = document.createElement('div');
      card.className = 'list-card';
      const main = document.createElement('div');
      main.className = 'list-card-main';
      main.innerHTML = `<div class="list-card-title" style="font-size:12.5px;font-weight:500;">${escapeHtml(url)}</div>`;
      main.addEventListener('click', () => window.open(url, '_blank', 'noopener'));

      const del = document.createElement('button');
      del.type = 'button';
      del.className = 'icon-danger-btn';
      del.textContent = '×';
      del.title = 'Xóa nguồn web';
      del.addEventListener('click', () => {
        state.settings.customSources.splice(idx, 1);
        saveState();
        renderCustomSources();
        showToast('Đã xóa nguồn web');
      });

      card.appendChild(main);
      card.appendChild(del);
      el.sourcesList.appendChild(card);
    });
  }

  // ==================== DRAWER NAVIGATION ====================
  function switchTab(tabName) {
    state.activeTab = tabName;
    el.tabBtns.forEach(btn => {
      const active = btn.dataset.tab === tabName;
      btn.classList.toggle('active', active);
      btn.setAttribute('aria-selected', String(active));
    });
    Object.entries(el.tabPanels).forEach(([name, panel]) => {
      panel.hidden = name !== tabName;
      panel.classList.toggle('active', name === tabName);
    });
    if (tabName === 'chats') renderChatTab();
    if (tabName === 'memory') renderMemoryList();
    if (tabName === 'web') renderCustomSources();
  }

  function openDrawer(tab = null) {
    el.drawerBackdrop.hidden = false;
    el.settingsDrawer.hidden = false;
    updateStatusUI();
    switchTab(tab || state.activeTab);
  }

  function closeDrawer() {
    el.drawerBackdrop.hidden = true;
    el.settingsDrawer.hidden = true;
  }

  // ==================== PWA INSTALL & EXPORT ====================
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    state.deferredPrompt = e;
    el.installPwaBtn.textContent = '📲 Cài Jarvis Mini ra màn hình chính';
  });

  window.addEventListener('appinstalled', () => {
    state.deferredPrompt = null;
    showToast('Đã cài đặt Jarvis Mini ra màn hình chính!');
  });

  async function triggerInstallPWA() {
    if (state.deferredPrompt) {
      state.deferredPrompt.prompt();
      const choice = await state.deferredPrompt.userChoice;
      if (choice.outcome === 'accepted') showToast('Đang thêm Jarvis Mini ra màn hình...');
      state.deferredPrompt = null;
      return;
    }
    showToast('Mở menu trình duyệt (⋮ hoặc Chia sẻ) → “Thêm vào màn hình chính”', 4200);
  }

  async function exportStandaloneHTML() {
    try {
      // If running inside bundled standalone file, serialize current document directly
      let htmlOutput = '';
      if (document.querySelector('style[data-inline-bundle]')) {
        htmlOutput = '<!DOCTYPE html>\n' + document.documentElement.outerHTML;
      } else {
        const [cssRes, jsRes] = await Promise.all([
          fetch('./styles.css').then(r => r.text()),
          fetch('./app.js').then(r => r.text())
        ]);
        const docClone = document.documentElement.cloneNode(true);
        const link = docClone.querySelector('link[href="./styles.css"]');
        if (link) {
          const st = document.createElement('style');
          st.setAttribute('data-inline-bundle', 'true');
          st.textContent = cssRes;
          link.replaceWith(st);
        }
        const sc = docClone.querySelector('script[src="./app.js"]');
        if (sc) {
          const inlineSc = document.createElement('script');
          inlineSc.textContent = jsRes;
          sc.replaceWith(inlineSc);
        }
        htmlOutput = '<!DOCTYPE html>\n' + docClone.outerHTML;
      }
      const blob = new Blob([htmlOutput], { type: 'text/html;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'jarvis-mini.html';
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      showToast('Đã tải file jarvis-mini.html!');
    } catch (_) {
      showToast('Không xuất được file tự động trên đường dẫn này.');
    }
  }

  async function exportBackupJSON() {
    const payload = {
      app: 'Jarvis Mini',
      version: 1,
      exportedAt: new Date().toISOString(),
      settings: { ...state.settings, aiKey: '' },
      topics: state.topics,
      memoryItems: state.memoryItems
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `jarvis-mini-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    showToast('Đã xuất bản sao lưu JSON (không gồm API key)');
  }

  async function importBackupJSON(file) {
    if (!file) return;
    try {
      const data = JSON.parse(await file.text());
      if (Array.isArray(data.topics) && data.topics.length) {
        state.topics = data.topics;
        state.activeTopicId = data.topics[0].id;
      }
      if (data.settings) {
        const keepKey = state.settings.aiKey;
        state.settings = { ...state.settings, ...data.settings, aiKey: data.settings.aiKey || keepKey };
      }
      if (Array.isArray(data.memoryItems)) {
        for (const item of data.memoryItems) {
          if (item && item.id) await dbPut(STORE_FILES, item);
        }
        await loadMemoryItems();
      }
      saveState();
      updateStatusUI();
      renderChatTab();
      renderCustomSources();
      showToast('Đã nhập bản sao lưu thành công!');
    } catch (_) {
      showToast('Tệp sao lưu JSON không hợp lệ.');
    }
  }

  // ==================== EVENT LISTENERS ====================
  el.settingsBtn.addEventListener('click', () => openDrawer());
  el.statusPill.addEventListener('click', () => openDrawer('web'));
  el.captionBar.addEventListener('click', (e) => {
    e.stopPropagation();
    state.chatView = 'detail';
    openDrawer('chats');
  });
  el.closeDrawerBtn.addEventListener('click', closeDrawer);
  el.drawerBackdrop.addEventListener('click', closeDrawer);

  // Tap eyes -> playful blink + toggle mic
  el.eyeStage.addEventListener('click', () => {
    el.body.classList.add('is-blinking');
    setTimeout(() => el.body.classList.remove('is-blinking'), 110);
    toggleMic();
  });

  el.tabBtns.forEach(btn => {
    btn.addEventListener('click', () => switchTab(btn.dataset.tab));
  });

  // Controls Tab
  el.toggleMicBtn.addEventListener('click', toggleMic);
  el.chatMicBtn.addEventListener('click', toggleMic);
  el.toggleCameraBtn.addEventListener('click', toggleCamera);
  el.closeCameraBtn.addEventListener('click', stopCamera);
  el.flipCameraBtn.addEventListener('click', flipCamera);
  el.snapCameraBtn.addEventListener('click', captureAndAnalyzeFrame);
  el.retryCameraBtn.addEventListener('click', startCamera);
  el.demoCameraBtn.addEventListener('click', startDemoCamera);

  el.toggleSpeakerBtn.addEventListener('click', () => {
    state.settings.speakerOn = !state.settings.speakerOn;
    if (!state.settings.speakerOn) stopSpeaking();
    else if (state.settings.volume === 0) state.settings.volume = 65;
    saveState(); updateStatusUI();
    showToast(state.settings.speakerOn ? 'Đã bật loa đọc' : 'Đã tắt loa đọc');
  });

  const toggleInternet = () => {
    state.settings.internetOn = !state.settings.internetOn;
    saveState(); updateStatusUI();
    showToast(state.settings.internetOn ? 'Đã bật kết nối Internet' : 'Đã tắt Internet (Offline)');
  };
  el.toggleInternetBtn.addEventListener('click', toggleInternet);
  el.internetSwitch.addEventListener('change', () => {
    state.settings.internetOn = el.internetSwitch.checked;
    saveState(); updateStatusUI();
    showToast(state.settings.internetOn ? 'Đã bật kết nối Internet' : 'Đã tắt Internet (Offline)');
  });

  el.volDownBtn.addEventListener('click', () => adjustVolume(-10));
  el.volUpBtn.addEventListener('click', () => adjustVolume(10));
  el.volumeSlider.addEventListener('input', () => {
    state.settings.volume = Number(el.volumeSlider.value);
    if (state.settings.volume > 0) state.settings.speakerOn = true;
    saveState(); updateStatusUI();
  });
  el.rateSlider.addEventListener('input', () => {
    state.settings.rate = Number(el.rateSlider.value);
    saveState(); updateStatusUI();
  });
  el.voiceSelect.addEventListener('change', () => {
    state.settings.voiceURI = el.voiceSelect.value;
    saveState();
  });
  el.testVoiceBtn.addEventListener('click', () => {
    unlockTTS();
    state.settings.speakerOn = true;
    if (state.settings.volume === 0) state.settings.volume = 70;
    updateStatusUI();
    speakText('Xin chào! Tôi là Jarvis Mini, loa đang hoạt động rất tốt.', 'happy');
  });

  el.quickAskForm.addEventListener('submit', (e) => {
    e.preventDefault();
    unlockTTS();
    const val = el.quickAskInput.value.trim();
    if (!val) return;
    el.quickAskInput.value = '';
    handleUserMessage(val, 'text');
  });
  el.openChatsShortcut.addEventListener('click', () => {
    state.chatView = 'detail';
    switchTab('chats');
  });

  el.emotionGrid.querySelectorAll('.emo-chip').forEach(btn => {
    btn.addEventListener('click', () => {
      state.manualEmotion = true;
      setEmotion(btn.dataset.emo);
      showToast(`Biểu cảm: ${EMOTION_LABELS[btn.dataset.emo]}`);
    });
  });
  el.autoEmotionBtn.addEventListener('click', () => {
    state.manualEmotion = false;
    setEmotion('neutral');
    showToast('Đã bật biểu cảm tự động theo hội thoại');
  });

  // Chats Tab
  el.newTopicBtn.addEventListener('click', () => createNewTopic(true));
  el.clearTopicsBtn.addEventListener('click', () => {
    confirmInline(el.clearTopicsBtn, 'clear_topics', 'Chắc chắn?', () => {
      const fresh = createWelcomeTopic();
      state.topics = [fresh];
      state.activeTopicId = fresh.id;
      state.chatView = 'list';
      saveState();
      renderChatTab();
      showToast('Đã xóa toàn bộ các mục trò chuyện');
    });
  });
  el.backToTopicsBtn.addEventListener('click', () => {
    state.chatView = 'list';
    renderChatTab();
  });
  el.activeTopicTitle.addEventListener('change', () => {
    const t = getActiveTopic();
    const next = el.activeTopicTitle.value.trim();
    if (next) {
      t.title = next;
      t.updatedAt = Date.now();
      saveState();
      renderTopicsList();
    }
  });
  el.deleteActiveTopicBtn.addEventListener('click', () => {
    deleteTopic(state.activeTopicId);
  });
  el.chatSendForm.addEventListener('submit', (e) => {
    e.preventDefault();
    unlockTTS();
    const val = el.chatInput.value.trim();
    if (!val) return;
    el.chatInput.value = '';
    handleUserMessage(val, 'text');
  });

  // Memory Tab
  el.addFilesBtn.addEventListener('click', () => el.filePicker.click());
  el.addFolderBtn.addEventListener('click', pickFolderWithSync);
  el.syncFolderBtn.addEventListener('click', syncSavedFolders);
  el.filePicker.addEventListener('change', (e) => {
    ingestFileList(e.target.files, 'Tệp điện thoại');
    e.target.value = '';
  });
  el.folderPicker.addEventListener('change', (e) => {
    ingestFileList(e.target.files, 'Thư mục điện thoại');
    e.target.value = '';
  });

  el.addNoteToggleBtn.addEventListener('click', () => {
    el.noteForm.hidden = !el.noteForm.hidden;
    if (!el.noteForm.hidden) el.noteTitleInput.focus();
  });
  el.cancelNoteBtn.addEventListener('click', () => { el.noteForm.hidden = true; });
  el.noteForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const folder = el.noteFolderInput.value.trim() || 'Ghi chú cá nhân';
    const title = el.noteTitleInput.value.trim();
    const content = el.noteContentInput.value.trim();
    if (!title || !content) return;
    await dbPut(STORE_FILES, {
      id: 'note_' + Date.now(),
      name: title,
      folder,
      kind: 'note',
      mime: 'text/plain',
      size: content.length,
      content,
      enabled: true,
      updatedAt: Date.now()
    });
    el.noteTitleInput.value = '';
    el.noteContentInput.value = '';
    el.noteForm.hidden = true;
    await loadMemoryItems();
    setEmotion('happy', true, 1600);
    showToast('Đã lưu ghi chú vào bộ nhớ bot!');
  });

  el.memorySearchInput.addEventListener('input', renderMemoryList);
  el.clearMemoryBtn.addEventListener('click', () => {
    confirmInline(el.clearMemoryBtn, 'clear_memory', 'Chắc chắn?', async () => {
      await dbClear(STORE_FILES);
      await dbClear(STORE_HANDLES);
      el.memoryPreview.hidden = true;
      await loadMemoryItems();
      showToast('Đã xóa toàn bộ bộ nhớ điện thoại đã lưu');
    });
  });
  el.closePreviewBtn.addEventListener('click', () => { el.memoryPreview.hidden = true; });

  // Web & Export Tab
  el.wikiSwitch.addEventListener('change', () => {
    state.settings.wikiOn = el.wikiSwitch.checked;
    saveState();
  });
  el.weatherSwitch.addEventListener('change', () => {
    state.settings.weatherOn = el.weatherSwitch.checked;
    saveState();
  });
  el.citySelect.addEventListener('change', () => {
    state.settings.city = el.citySelect.value;
    saveState();
  });

  el.sourceForm.addEventListener('submit', (e) => {
    e.preventDefault();
    const url = el.sourceInput.value.trim();
    if (!url) return;
    state.settings.customSources = state.settings.customSources || [];
    state.settings.customSources.push(url);
    el.sourceInput.value = '';
    saveState();
    renderCustomSources();
    showToast('Đã thêm nguồn thông tin web');
  });

  el.aiProviderSelect.addEventListener('change', () => {
    state.settings.aiProvider = el.aiProviderSelect.value;
    el.aiConfigFields.hidden = state.settings.aiProvider === 'local';
    saveState();
  });
  el.saveAiBtn.addEventListener('click', () => {
    state.settings.aiEndpoint = el.aiEndpointInput.value.trim();
    state.settings.aiModel = el.aiModelInput.value.trim();
    state.settings.aiKey = el.aiKeyInput.value.trim();
    saveState();
    showToast('Đã lưu cấu hình AI trên máy này');
  });
  el.clearAiBtn.addEventListener('click', () => {
    state.settings.aiKey = '';
    el.aiKeyInput.value = '';
    saveState();
    showToast('Đã xóa API Key');
  });

  el.installPwaBtn.addEventListener('click', triggerInstallPWA);
  el.exportHtmlBtn.addEventListener('click', exportStandaloneHTML);
  el.exportBackupBtn.addEventListener('click', exportBackupJSON);
  el.importBackupBtn.addEventListener('click', () => el.importBackupInput.click());
  el.importBackupInput.addEventListener('change', (e) => {
    importBackupJSON(e.target.files[0]);
    e.target.value = '';
  });

  // Keyboard Escape closes drawer
  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !el.settingsDrawer.hidden) closeDrawer();
  });

  // ==================== INIT & SERVICE WORKER ====================
  updateStatusUI();
  loadMemoryItems();
  renderChatTab();
  renderCustomSources();

  if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1')) {
    navigator.serviceWorker.register('./sw.js').catch(() => {});
  }
})();
