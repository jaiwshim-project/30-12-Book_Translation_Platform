/**
 * 앱 초기화 및 공통 유틸 모듈
 * 외국책 번역 플랫폼 - 공통 기반 시스템
 */

class App {
  constructor() {
    this.modalStack = [];
    this.toastQueue = [];
    this._init();
  }

  /**
   * 앱 초기화
   * @private
   */
  _init() {
    this.initSidebar();
    this.initDarkMode();
    this._injectBaseStyles();
    this._initModalContainer();
    this._initToastContainer();
    this.checkApiKey();
    this.cleanupCache();
  }

  // ──────────────────────────────────────────────
  // 사이드바
  // ──────────────────────────────────────────────

  /**
   * 사이드바 토글 초기화 (모바일)
   */
  initSidebar() {
    const sidebar = document.getElementById('sidebar') ||
                    document.querySelector('.sidebar') ||
                    document.querySelector('[data-sidebar]');

    const toggleBtn = document.getElementById('sidebar-toggle') ||
                      document.querySelector('.sidebar-toggle') ||
                      document.querySelector('[data-sidebar-toggle]');

    if (!sidebar) return;

    // 모바일에서 오버레이 클릭 시 닫기
    const overlay = document.createElement('div');
    overlay.id = 'sidebar-overlay';
    overlay.style.cssText = `
      display: none; position: fixed; top: 0; left: 0;
      width: 100%; height: 100%; background: rgba(0,0,0,0.5);
      z-index: 999; transition: opacity 0.3s;
    `;
    document.body.appendChild(overlay);

    overlay.addEventListener('click', () => this.closeSidebar());

    if (toggleBtn) {
      toggleBtn.addEventListener('click', () => this.toggleSidebar());
    }

    // 현재 페이지 메뉴 활성화
    this._highlightCurrentPage();
  }

  toggleSidebar() {
    const sidebar = document.getElementById('sidebar') || document.querySelector('.sidebar');
    const overlay = document.getElementById('sidebar-overlay');
    if (!sidebar) return;

    const isOpen = sidebar.classList.toggle('open');
    if (overlay) overlay.style.display = isOpen ? 'block' : 'none';
  }

  closeSidebar() {
    const sidebar = document.getElementById('sidebar') || document.querySelector('.sidebar');
    const overlay = document.getElementById('sidebar-overlay');
    if (sidebar) sidebar.classList.remove('open');
    if (overlay) overlay.style.display = 'none';
  }

  _highlightCurrentPage() {
    const currentPath = window.location.pathname.split('/').pop() || 'index.html';
    document.querySelectorAll('.sidebar-item[href], .sidebar a[href]').forEach(link => {
      const linkPath = link.getAttribute('href').split('/').pop();
      if (linkPath === currentPath) {
        link.classList.add('active');
      }
    });
  }

  // ──────────────────────────────────────────────
  // 다크모드
  // ──────────────────────────────────────────────

  /**
   * 다크모드 토글 초기화
   */
  initDarkMode() {
    const saved = this.storage.get('darkMode');
    if (saved === 'true') {
      document.documentElement.classList.add('dark-mode');
    }

    const darkModeBtn = document.getElementById('dark-mode-toggle') ||
                        document.querySelector('[data-dark-mode-toggle]');

    if (darkModeBtn) {
      darkModeBtn.addEventListener('click', () => this.toggleDarkMode());
      this._updateDarkModeButton(darkModeBtn);
    }
  }

  toggleDarkMode() {
    const isDark = document.documentElement.classList.toggle('dark-mode');
    this.storage.set('darkMode', isDark.toString());

    const btn = document.getElementById('dark-mode-toggle') ||
                document.querySelector('[data-dark-mode-toggle]');
    if (btn) this._updateDarkModeButton(btn);

    this.showToast(isDark ? '🌙 다크 모드 활성화' : '☀️ 라이트 모드 활성화', 'info', 2000);
  }

  _updateDarkModeButton(btn) {
    const isDark = document.documentElement.classList.contains('dark-mode');
    btn.textContent = isDark ? '☀️' : '🌙';
    btn.title = isDark ? '라이트 모드로 전환' : '다크 모드로 전환';
  }

  // ──────────────────────────────────────────────
  // 토스트 알림
  // ──────────────────────────────────────────────

  /**
   * 알림 토스트 표시
   * @param {string} message - 메시지
   * @param {string} type - 'info' | 'success' | 'warning' | 'error'
   * @param {number} duration - 표시 시간 (ms)
   */
  showToast(message, type = 'info', duration = 3000) {
    const container = document.getElementById('toast-container');
    if (!container) return;

    const icons = { info: 'ℹ️', success: '✅', warning: '⚠️', error: '❌' };
    const colors = {
      info: '#3498db',
      success: '#2ecc71',
      warning: '#f39c12',
      error: '#e74c3c'
    };

    const toast = document.createElement('div');
    toast.style.cssText = `
      display: flex; align-items: center; gap: 10px;
      background: #1a1a2e; color: #fff;
      padding: 12px 18px; border-radius: 10px;
      box-shadow: 0 4px 20px rgba(0,0,0,0.3);
      border-left: 4px solid ${colors[type]};
      font-size: 13px; font-family: inherit;
      min-width: 240px; max-width: 380px;
      transform: translateX(100%); opacity: 0;
      transition: transform 0.35s cubic-bezier(0.34, 1.56, 0.64, 1), opacity 0.3s ease;
      cursor: pointer; user-select: none;
    `;
    toast.innerHTML = `<span style="font-size:16px">${icons[type]}</span><span style="flex:1">${this._escapeHtml(message)}</span>`;

    container.appendChild(toast);

    requestAnimationFrame(() => {
      toast.style.transform = 'translateX(0)';
      toast.style.opacity = '1';
    });

    const remove = () => {
      toast.style.transform = 'translateX(110%)';
      toast.style.opacity = '0';
      setTimeout(() => toast.remove(), 350);
    };

    toast.addEventListener('click', remove);
    setTimeout(remove, duration);
  }

  // ──────────────────────────────────────────────
  // 모달
  // ──────────────────────────────────────────────

  /**
   * 모달 표시
   * @param {string} title - 모달 제목
   * @param {string|HTMLElement} content - 모달 내용
   * @param {Array} actions - [{ label, type, onClick }]
   */
  showModal(title, content, actions = []) {
    const overlay = document.createElement('div');
    overlay.style.cssText = `
      position: fixed; top: 0; left: 0; width: 100%; height: 100%;
      background: rgba(0,0,0,0.6); z-index: 9000;
      display: flex; align-items: center; justify-content: center;
      padding: 20px; box-sizing: border-box;
      opacity: 0; transition: opacity 0.25s ease;
    `;

    const modal = document.createElement('div');
    modal.style.cssText = `
      background: #fff; border-radius: 16px;
      width: 100%; max-width: 500px;
      box-shadow: 0 10px 40px rgba(0,0,0,0.3);
      transform: scale(0.9) translateY(-10px);
      transition: transform 0.3s cubic-bezier(0.34, 1.56, 0.64, 1);
      overflow: hidden;
    `;

    const actionButtons = actions.map(action => {
      const btnStyle = action.type === 'primary'
        ? 'background: linear-gradient(135deg, #e8b931, #f5d05a); color: #1a1a2e; font-weight: 700;'
        : 'background: #f0f0f5; color: #555;';
      return `<button data-action="${action.label}" style="
        padding: 10px 20px; border: none; border-radius: 8px;
        cursor: pointer; font-size: 14px; font-family: inherit;
        ${btnStyle} transition: opacity 0.2s;
      ">${action.label}</button>`;
    }).join('');

    const contentHtml = typeof content === 'string'
      ? `<p style="color:#555; line-height:1.6; font-size:14px; margin:0">${content}</p>`
      : '';

    modal.innerHTML = `
      <div style="padding: 24px 24px 0; display: flex; justify-content: space-between; align-items: center;">
        <h3 style="margin: 0; font-size: 18px; color: #1a1a2e; font-weight: 700;">${this._escapeHtml(title)}</h3>
        <button id="modal-close-${Date.now()}" style="
          background: none; border: none; font-size: 20px; cursor: pointer;
          color: #999; padding: 4px 8px; border-radius: 6px;
          transition: color 0.2s;
        ">✕</button>
      </div>
      <div id="modal-content-area" style="padding: 16px 24px;">${contentHtml}</div>
      ${actions.length > 0 ? `
        <div style="padding: 0 24px 20px; display: flex; gap: 8px; justify-content: flex-end;">
          ${actionButtons}
        </div>
      ` : '<div style="height:24px"></div>'}
    `;

    // 내용이 HTMLElement인 경우
    if (typeof content !== 'string') {
      modal.querySelector('#modal-content-area').appendChild(content);
    }

    overlay.appendChild(modal);
    document.body.appendChild(overlay);

    // 닫기 버튼 이벤트
    modal.querySelector('[id^="modal-close-"]').addEventListener('click', () => {
      this._removeModal(overlay);
    });

    // 액션 버튼 이벤트
    actions.forEach(action => {
      const btn = modal.querySelector(`[data-action="${action.label}"]`);
      if (btn && action.onClick) {
        btn.addEventListener('click', () => {
          action.onClick();
          this._removeModal(overlay);
        });
      }
    });

    // 오버레이 클릭 시 닫기
    overlay.addEventListener('click', (e) => {
      if (e.target === overlay) this._removeModal(overlay);
    });

    this.modalStack.push(overlay);

    requestAnimationFrame(() => {
      overlay.style.opacity = '1';
      modal.style.transform = 'scale(1) translateY(0)';
    });

    return overlay;
  }

  closeModal() {
    if (this.modalStack.length > 0) {
      const top = this.modalStack.pop();
      this._removeModal(top);
    }
  }

  _removeModal(overlay) {
    overlay.style.opacity = '0';
    const modal = overlay.firstChild;
    if (modal) modal.style.transform = 'scale(0.9) translateY(10px)';
    setTimeout(() => overlay.remove(), 300);
    const idx = this.modalStack.indexOf(overlay);
    if (idx !== -1) this.modalStack.splice(idx, 1);
  }

  // ──────────────────────────────────────────────
  // 유틸리티
  // ──────────────────────────────────────────────

  /**
   * 날짜 포맷
   * @param {Date|string} date
   * @param {string} format - 'YYYY-MM-DD' | 'YYYY-MM-DD HH:mm' | 'MM/DD'
   */
  formatDate(date, format = 'YYYY-MM-DD') {
    const d = date instanceof Date ? date : new Date(date);
    if (isNaN(d.getTime())) return '';

    const pad = n => String(n).padStart(2, '0');
    const replacements = {
      'YYYY': d.getFullYear(),
      'MM': pad(d.getMonth() + 1),
      'DD': pad(d.getDate()),
      'HH': pad(d.getHours()),
      'mm': pad(d.getMinutes()),
      'ss': pad(d.getSeconds())
    };

    return format.replace(/YYYY|MM|DD|HH|mm|ss/g, match => replacements[match]);
  }

  /**
   * 파일 크기 포맷
   * @param {number} bytes
   */
  formatFileSize(bytes) {
    if (bytes === 0) return '0 B';
    const k = 1024;
    const sizes = ['B', 'KB', 'MB', 'GB', 'TB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
  }

  /**
   * localStorage 래퍼
   */
  storage = {
    get(key, defaultValue = null) {
      try {
        const item = localStorage.getItem(key);
        if (item === null) return defaultValue;
        return JSON.parse(item);
      } catch (e) {
        return localStorage.getItem(key) || defaultValue;
      }
    },
    set(key, value) {
      try {
        localStorage.setItem(key, typeof value === 'string' ? value : JSON.stringify(value));
      } catch (e) {
        console.error('localStorage 저장 실패:', e);
      }
    },
    remove(key) {
      localStorage.removeItem(key);
    },
    clear() {
      localStorage.clear();
    }
  };

  /**
   * API 키 확인 - 없으면 안내 모달 표시
   */
  checkApiKey() {
    const apiKey = localStorage.getItem('gemini_api_key');
    if (!apiKey) {
      // 메인 기능 페이지에서만 안내 (1회)
      const hasShownApiModal = sessionStorage.getItem('api_modal_shown');
      const isMainPage = window.location.pathname.match(/(translate|upload|dashboard)/i);

      if (!hasShownApiModal && isMainPage) {
        sessionStorage.setItem('api_modal_shown', 'true');
        setTimeout(() => {
          this.showModal(
            '🔑 Gemini API 키 설정',
            'AI 번역 기능을 사용하려면 Gemini API 키가 필요합니다.\n설정 페이지에서 API 키를 입력해주세요.',
            [
              {
                label: '설정으로 이동',
                type: 'primary',
                onClick: () => window.location.href = '../pages/settings.html'
              },
              { label: '나중에', type: 'secondary', onClick: () => {} }
            ]
          );
        }, 2000);
      }
    }
  }

  /**
   * 랜덤 ID 생성
   */
  generateId(prefix = '') {
    const rand = Math.random().toString(36).substr(2, 9);
    const time = Date.now().toString(36);
    return `${prefix}${time}${rand}`;
  }

  /**
   * 디바운스 유틸
   * @param {Function} fn
   * @param {number} delay
   */
  debounce(fn, delay) {
    let timer;
    return function (...args) {
      clearTimeout(timer);
      timer = setTimeout(() => fn.apply(this, args), delay);
    };
  }

  /**
   * 쓰로틀 유틸
   * @param {Function} fn
   * @param {number} limit
   */
  throttle(fn, limit) {
    let lastRun = 0;
    return function (...args) {
      const now = Date.now();
      if (now - lastRun >= limit) {
        lastRun = now;
        return fn.apply(this, args);
      }
    };
  }

  // ──────────────────────────────────────────────
  // 내부 초기화 메서드
  // ──────────────────────────────────────────────

  _injectBaseStyles() {
    if (document.getElementById('app-base-styles')) return;

    const style = document.createElement('style');
    style.id = 'app-base-styles';
    style.textContent = `
      :root {
        --color-primary: #1a1a2e;
        --color-secondary: #16213e;
        --color-accent: #e8b931;
        --color-accent-light: #f5d05a;
        --color-text: #333;
        --color-text-light: #666;
        --color-bg: #f8f9fa;
        --color-card: #ffffff;
        --color-border: #e0e0e8;
        --radius-sm: 6px;
        --radius-md: 10px;
        --radius-lg: 16px;
        --shadow-sm: 0 2px 8px rgba(0,0,0,0.08);
        --shadow-md: 0 4px 20px rgba(0,0,0,0.12);
        --shadow-lg: 0 8px 40px rgba(0,0,0,0.18);
        --transition: 0.2s ease;
      }
      .dark-mode {
        --color-text: #e8e8e8;
        --color-text-light: #aaa;
        --color-bg: #0f0f1a;
        --color-card: #1a1a2e;
        --color-border: #2a2a3e;
      }
      * { box-sizing: border-box; }
      body { margin: 0; }
      .dark-mode body { background: var(--color-bg); color: var(--color-text); }

      /* 사이드바 반응형 */
      @media (max-width: 768px) {
        .sidebar, #sidebar {
          position: fixed !important;
          left: -280px !important;
          top: 0 !important;
          height: 100vh !important;
          z-index: 1000 !important;
          transition: left 0.3s ease !important;
        }
        .sidebar.open, #sidebar.open {
          left: 0 !important;
        }
      }

      /* 공통 버튼 스타일 */
      .btn-primary {
        background: linear-gradient(135deg, var(--color-accent), var(--color-accent-light));
        color: var(--color-primary);
        border: none;
        border-radius: var(--radius-md);
        padding: 10px 20px;
        font-weight: 700;
        cursor: pointer;
        font-family: inherit;
        transition: transform var(--transition), box-shadow var(--transition);
      }
      .btn-primary:hover {
        transform: translateY(-1px);
        box-shadow: 0 4px 15px rgba(232, 185, 49, 0.4);
      }
      .btn-secondary {
        background: transparent;
        color: var(--color-text-light);
        border: 1.5px solid var(--color-border);
        border-radius: var(--radius-md);
        padding: 10px 20px;
        cursor: pointer;
        font-family: inherit;
        transition: all var(--transition);
      }
      .btn-secondary:hover {
        border-color: var(--color-accent);
        color: var(--color-accent);
      }

      /* 로딩 스피너 */
      .spinner {
        width: 32px; height: 32px;
        border: 3px solid rgba(232, 185, 49, 0.2);
        border-top-color: #e8b931;
        border-radius: 50%;
        animation: spin 0.8s linear infinite;
      }
      @keyframes spin { to { transform: rotate(360deg); } }

      /* 스크롤바 */
      ::-webkit-scrollbar { width: 6px; height: 6px; }
      ::-webkit-scrollbar-track { background: transparent; }
      ::-webkit-scrollbar-thumb { background: rgba(232,185,49,0.3); border-radius: 3px; }
      ::-webkit-scrollbar-thumb:hover { background: rgba(232,185,49,0.6); }
    `;
    document.head.appendChild(style);
  }

  _initModalContainer() {
    if (!document.getElementById('modal-container')) {
      const container = document.createElement('div');
      container.id = 'modal-container';
      document.body.appendChild(container);
    }
  }

  _initToastContainer() {
    if (!document.getElementById('toast-container')) {
      const container = document.createElement('div');
      container.id = 'toast-container';
      container.style.cssText = `
        position: fixed; top: 20px; right: 20px;
        z-index: 9500; display: flex; flex-direction: column; gap: 8px;
        pointer-events: none;
      `;
      // 자식 요소들은 포인터 이벤트 받도록
      container.addEventListener('mouseenter', () => {
        container.style.pointerEvents = 'auto';
      });
      document.body.appendChild(container);
    }
  }

  /**
   * localStorage 용량 관리 - 오래된 캐시 자동 정리
   */
  cleanupCache() {
    try {
      const keys = Object.keys(localStorage);
      const cacheKeys = keys.filter(k =>
        k.startsWith('content_expander_cache_') ||
        k.startsWith('summary_studio_cache')
      );
      if (cacheKeys.length > 50) {
        cacheKeys.slice(0, cacheKeys.length - 20).forEach(k => localStorage.removeItem(k));
        console.log(`캐시 정리: ${cacheKeys.length - 20}개 항목 삭제`);
      }
    } catch(e) { /* ignore */ }
  }

  _escapeHtml(text) {
    const div = document.createElement('div');
    div.appendChild(document.createTextNode(text));
    return div.innerHTML;
  }
}

// DOMContentLoaded 시 자동 초기화
let appInstance = null;

function initApp() {
  appInstance = new App();
  window.app = appInstance;
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', initApp);
} else {
  initApp();
}

// window.app으로 접근 가능
