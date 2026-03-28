/**
 * AI 챗봇 위젯
 * 외국책 번역 플랫폼 - 플로팅 AI 어시스턴트
 */

(function () {
  'use strict';

  // 기본 응답 (API 키 없을 때)
  const defaultResponses = {
    '사용법': `📖 **플랫폼 사용법**

1. **파일 업로드**: PDF, EPUB, DOCX 파일을 업로드하세요
2. **언어 감지**: 시스템이 자동으로 원본 언어를 감지합니다
3. **번역 시작**: 번역 스타일을 선택하고 번역을 시작하세요
4. **콘텐츠 확장**: AI가 요약, 개념 정리, 퀴즈를 자동 생성합니다
5. **출판**: 번역된 결과물을 PDF 또는 EPUB으로 내보내세요`,

    '번역 품질': `✨ **번역 품질 개선 팁**

• **용어 사전 활용**: 전문 용어를 미리 등록하면 일관성이 높아집니다
• **학습용 번역 모드**: 독자 수준에 맞는 번역 스타일을 선택하세요
• **챕터별 검토**: 번역 후 챕터별로 검토하고 수정하세요
• **맥락 유지**: 연속된 챕터 번역 시 이전 맥락이 자동 반영됩니다`,

    '지원 언어': `🌍 **지원 언어 목록**

**→ 한국어 번역 지원:**
- 🇺🇸 영어 (English)
- 🇯🇵 일본어 (日本語)
- 🇨🇳 중국어 (中文)
- 🇩🇪 독일어 (Deutsch)
- 🇫🇷 프랑스어 (Français)
- 🇪🇸 스페인어 (Español)
- 🇵🇹 포르투갈어 (Português)
- 🇷🇺 러시아어 (Русский)
- 🇸🇦 아랍어 (العربية)`
  };

  const chatbotHTML = `
<div id="chatbot-widget" style="
  position: fixed;
  bottom: 24px;
  right: 24px;
  z-index: 10000;
  font-family: 'Noto Sans KR', -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif;
">
  <!-- 플로팅 버튼 -->
  <button id="chatbot-toggle" aria-label="AI 어시스턴트 열기" style="
    width: 60px;
    height: 60px;
    border-radius: 50%;
    background: linear-gradient(135deg, #e8b931, #f5d05a);
    border: none;
    cursor: pointer;
    font-size: 26px;
    display: flex;
    align-items: center;
    justify-content: center;
    box-shadow: 0 4px 20px rgba(232, 185, 49, 0.5);
    transition: transform 0.2s ease, box-shadow 0.2s ease;
    outline: none;
    position: relative;
  ">💬
    <span id="chatbot-badge" style="
      position: absolute;
      top: -4px;
      right: -4px;
      background: #e74c3c;
      color: white;
      border-radius: 50%;
      width: 18px;
      height: 18px;
      font-size: 10px;
      display: none;
      align-items: center;
      justify-content: center;
      font-weight: bold;
    ">!</span>
  </button>

  <!-- 챗봇 패널 -->
  <div id="chatbot-panel" style="
    position: absolute;
    bottom: 75px;
    right: 0;
    width: 360px;
    height: 520px;
    background: #ffffff;
    border-radius: 16px;
    box-shadow: 0 8px 40px rgba(0,0,0,0.25);
    display: flex;
    flex-direction: column;
    overflow: hidden;
    transform: scale(0.8) translateY(20px);
    transform-origin: bottom right;
    opacity: 0;
    pointer-events: none;
    transition: transform 0.3s cubic-bezier(0.34, 1.56, 0.64, 1), opacity 0.3s ease;
  ">
    <!-- 헤더 -->
    <div style="
      background: linear-gradient(135deg, #1a1a2e, #16213e);
      padding: 16px 18px;
      display: flex;
      align-items: center;
      justify-content: space-between;
      flex-shrink: 0;
    ">
      <div style="display: flex; align-items: center; gap: 10px;">
        <div style="
          width: 36px;
          height: 36px;
          border-radius: 50%;
          background: linear-gradient(135deg, #e8b931, #f5d05a);
          display: flex;
          align-items: center;
          justify-content: center;
          font-size: 18px;
        ">🤖</div>
        <div>
          <div style="color: #ffffff; font-weight: 700; font-size: 14px;">AI 번역 어시스턴트</div>
          <div style="color: #e8b931; font-size: 11px; display: flex; align-items: center; gap: 4px;">
            <span style="
              width: 7px; height: 7px; border-radius: 50%;
              background: #2ecc71; display: inline-block;
            "></span>온라인
          </div>
        </div>
      </div>
      <button id="chatbot-close" style="
        background: none;
        border: none;
        color: #aaa;
        font-size: 20px;
        cursor: pointer;
        padding: 4px 8px;
        border-radius: 6px;
        transition: color 0.2s, background 0.2s;
        line-height: 1;
      ">✕</button>
    </div>

    <!-- 메시지 영역 -->
    <div id="chatbot-messages" style="
      flex: 1;
      overflow-y: auto;
      padding: 16px;
      display: flex;
      flex-direction: column;
      gap: 12px;
      background: #f8f9fa;
      scroll-behavior: smooth;
    "></div>

    <!-- 빠른 질문 버튼 영역 -->
    <div id="chatbot-quick-buttons" style="
      padding: 10px 14px;
      display: flex;
      gap: 6px;
      flex-wrap: wrap;
      background: #f0f0f5;
      border-top: 1px solid #e0e0e8;
      flex-shrink: 0;
    ">
      <button class="quick-btn" data-key="사용법" style="
        background: #1a1a2e;
        color: #e8b931;
        border: 1px solid #e8b931;
        border-radius: 20px;
        padding: 5px 12px;
        font-size: 11px;
        cursor: pointer;
        transition: all 0.2s;
        white-space: nowrap;
      ">📖 사용법 안내</button>
      <button class="quick-btn" data-key="번역 품질" style="
        background: #1a1a2e;
        color: #e8b931;
        border: 1px solid #e8b931;
        border-radius: 20px;
        padding: 5px 12px;
        font-size: 11px;
        cursor: pointer;
        transition: all 0.2s;
        white-space: nowrap;
      ">✨ 번역 품질 개선 팁</button>
      <button class="quick-btn" data-key="지원 언어" style="
        background: #1a1a2e;
        color: #e8b931;
        border: 1px solid #e8b931;
        border-radius: 20px;
        padding: 5px 12px;
        font-size: 11px;
        cursor: pointer;
        transition: all 0.2s;
        white-space: nowrap;
      ">🌍 지원 언어 목록</button>
    </div>

    <!-- 입력 영역 -->
    <div style="
      padding: 12px 14px;
      background: #ffffff;
      border-top: 1px solid #e8e8e8;
      display: flex;
      gap: 8px;
      align-items: flex-end;
      flex-shrink: 0;
    ">
      <textarea id="chatbot-input" placeholder="메시지를 입력하세요... (Enter 전송)" style="
        flex: 1;
        border: 1.5px solid #e0e0e8;
        border-radius: 12px;
        padding: 10px 14px;
        font-size: 13px;
        font-family: inherit;
        resize: none;
        outline: none;
        max-height: 100px;
        min-height: 40px;
        line-height: 1.5;
        color: #333;
        transition: border-color 0.2s;
        overflow-y: auto;
      " rows="1"></textarea>
      <button id="chatbot-send" style="
        width: 40px;
        height: 40px;
        border-radius: 50%;
        background: linear-gradient(135deg, #e8b931, #f5d05a);
        border: none;
        cursor: pointer;
        font-size: 18px;
        display: flex;
        align-items: center;
        justify-content: center;
        transition: transform 0.2s, box-shadow 0.2s;
        flex-shrink: 0;
        box-shadow: 0 2px 8px rgba(232, 185, 49, 0.4);
      ">➤</button>
    </div>
  </div>
</div>`;

  // 모바일 반응형 스타일
  const mobileStyle = `
<style>
  #chatbot-toggle:hover {
    transform: scale(1.1);
    box-shadow: 0 6px 25px rgba(232, 185, 49, 0.65) !important;
  }
  #chatbot-close:hover {
    color: #fff !important;
    background: rgba(255,255,255,0.15) !important;
  }
  #chatbot-send:hover {
    transform: scale(1.08);
    box-shadow: 0 4px 14px rgba(232, 185, 49, 0.6) !important;
  }
  #chatbot-input:focus {
    border-color: #e8b931 !important;
    box-shadow: 0 0 0 3px rgba(232, 185, 49, 0.15);
  }
  .quick-btn:hover {
    background: #e8b931 !important;
    color: #1a1a2e !important;
  }
  .chatbot-message {
    max-width: 85%;
    word-break: break-word;
  }
  .chatbot-message.user {
    align-self: flex-end;
  }
  .chatbot-message.ai {
    align-self: flex-start;
  }
  .chatbot-bubble {
    padding: 10px 14px;
    border-radius: 14px;
    font-size: 13px;
    line-height: 1.6;
    white-space: pre-wrap;
  }
  .chatbot-bubble.user {
    background: linear-gradient(135deg, #e8b931, #f5d05a);
    color: #1a1a2e;
    border-bottom-right-radius: 4px;
    font-weight: 500;
  }
  .chatbot-bubble.ai {
    background: #ffffff;
    color: #333;
    border: 1px solid #e8e8ee;
    border-bottom-left-radius: 4px;
    box-shadow: 0 1px 4px rgba(0,0,0,0.07);
  }
  .chatbot-time {
    font-size: 10px;
    color: #aaa;
    margin-top: 3px;
    text-align: right;
  }
  .typing-indicator {
    display: flex;
    gap: 5px;
    padding: 12px 16px;
    background: #ffffff;
    border-radius: 14px;
    border: 1px solid #e8e8ee;
    width: fit-content;
    box-shadow: 0 1px 4px rgba(0,0,0,0.07);
  }
  .typing-dot {
    width: 8px;
    height: 8px;
    border-radius: 50%;
    background: #e8b931;
    animation: typingBounce 1.2s ease-in-out infinite;
  }
  .typing-dot:nth-child(2) { animation-delay: 0.2s; }
  .typing-dot:nth-child(3) { animation-delay: 0.4s; }
  @keyframes typingBounce {
    0%, 60%, 100% { transform: translateY(0); opacity: 0.5; }
    30% { transform: translateY(-6px); opacity: 1; }
  }
  @media (max-width: 480px) {
    #chatbot-panel {
      width: calc(100vw - 24px) !important;
      height: calc(100vh - 120px) !important;
      right: -12px !important;
      bottom: 70px !important;
    }
  }
</style>`;

  class ChatbotWidget {
    constructor() {
      this.isOpen = false;
      this.conversationHistory = [];
      this.unreadCount = 0;
      this.isTyping = false;
    }

    init() {
      // 스타일 주입
      document.head.insertAdjacentHTML('beforeend', mobileStyle);
      // HTML 주입
      document.body.insertAdjacentHTML('beforeend', chatbotHTML);

      this.panel = document.getElementById('chatbot-panel');
      this.toggle = document.getElementById('chatbot-toggle');
      this.closeBtn = document.getElementById('chatbot-close');
      this.input = document.getElementById('chatbot-input');
      this.sendBtn = document.getElementById('chatbot-send');
      this.messagesArea = document.getElementById('chatbot-messages');
      this.badge = document.getElementById('chatbot-badge');

      this._bindEvents();
      this._addWelcomeMessage();
    }

    _bindEvents() {
      this.toggle.addEventListener('click', () => this.togglePanel());
      this.closeBtn.addEventListener('click', () => this.closePanel());

      this.sendBtn.addEventListener('click', () => this._handleSend());

      this.input.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' && !e.shiftKey) {
          e.preventDefault();
          this._handleSend();
        }
      });

      // 자동 높이 조절
      this.input.addEventListener('input', () => {
        this.input.style.height = 'auto';
        this.input.style.height = Math.min(this.input.scrollHeight, 100) + 'px';
      });

      // 빠른 질문 버튼
      document.querySelectorAll('.quick-btn').forEach(btn => {
        btn.addEventListener('click', () => {
          const key = btn.dataset.key;
          this._handleQuickButton(key);
        });
      });
    }

    togglePanel() {
      if (this.isOpen) {
        this.closePanel();
      } else {
        this.openPanel();
      }
    }

    openPanel() {
      this.isOpen = true;
      this.panel.style.transform = 'scale(1) translateY(0)';
      this.panel.style.opacity = '1';
      this.panel.style.pointerEvents = 'auto';
      this.toggle.style.transform = 'scale(0.9)';
      this.unreadCount = 0;
      this.badge.style.display = 'none';
      setTimeout(() => this.input.focus(), 300);
      this._scrollToBottom();
    }

    closePanel() {
      this.isOpen = false;
      this.panel.style.transform = 'scale(0.8) translateY(20px)';
      this.panel.style.opacity = '0';
      this.panel.style.pointerEvents = 'none';
      this.toggle.style.transform = 'scale(1)';
    }

    _addWelcomeMessage() {
      this._addMessage(
        'ai',
        '안녕하세요! AI 번역 플랫폼 도우미입니다. 무엇을 도와드릴까요?\n\n아래 빠른 버튼을 눌러 자주 묻는 질문을 확인하거나, 직접 질문을 입력하세요.'
      );
    }

    _addMessage(role, text, animate = true) {
      const messageEl = document.createElement('div');
      messageEl.className = `chatbot-message ${role}`;

      const now = new Date();
      const timeStr = now.getHours().toString().padStart(2, '0') + ':' + now.getMinutes().toString().padStart(2, '0');

      messageEl.innerHTML = `
        <div class="chatbot-bubble ${role}">${this._escapeHtml(text).replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>').replace(/\n/g, '<br>')}</div>
        <div class="chatbot-time">${timeStr}</div>
      `;

      if (animate) {
        messageEl.style.opacity = '0';
        messageEl.style.transform = role === 'user' ? 'translateX(10px)' : 'translateX(-10px)';
        messageEl.style.transition = 'opacity 0.3s ease, transform 0.3s ease';
      }

      this.messagesArea.appendChild(messageEl);

      if (animate) {
        requestAnimationFrame(() => {
          messageEl.style.opacity = '1';
          messageEl.style.transform = 'translateX(0)';
        });
      }

      this._scrollToBottom();

      if (!this.isOpen && role === 'ai') {
        this.unreadCount++;
        this.badge.textContent = this.unreadCount;
        this.badge.style.display = 'flex';
      }
    }

    _showTyping() {
      this.isTyping = true;
      const typingEl = document.createElement('div');
      typingEl.className = 'chatbot-message ai';
      typingEl.id = 'typing-indicator';
      typingEl.innerHTML = `
        <div class="typing-indicator">
          <div class="typing-dot"></div>
          <div class="typing-dot"></div>
          <div class="typing-dot"></div>
        </div>
      `;
      this.messagesArea.appendChild(typingEl);
      this._scrollToBottom();
    }

    _hideTyping() {
      this.isTyping = false;
      const typingEl = document.getElementById('typing-indicator');
      if (typingEl) typingEl.remove();
    }

    async _handleSend() {
      const message = this.input.value.trim();
      if (!message || this.isTyping) return;

      this.input.value = '';
      this.input.style.height = 'auto';
      this._addMessage('user', message);

      this.conversationHistory.push({ role: 'user', content: message });

      this._showTyping();
      this.sendBtn.disabled = true;

      try {
        let response;
        const client = window.geminiClient;

        if (client && client.getApiKey()) {
          response = await client.chatWithAI(message, this.conversationHistory.slice(-6));
        } else {
          // API 키 없을 때 기본 응답
          response = this._getDefaultResponse(message);
          await this._sleep(800);
        }

        this._hideTyping();
        this._addMessage('ai', response);
        this.conversationHistory.push({ role: 'assistant', content: response });
      } catch (error) {
        this._hideTyping();
        this._addMessage('ai', `죄송합니다, 오류가 발생했습니다: ${error.message}\n\nGemini API 키를 설정했는지 확인해주세요.`);
      } finally {
        this.sendBtn.disabled = false;
        this.input.focus();
      }
    }

    _handleQuickButton(key) {
      if (!this.isOpen) this.openPanel();

      // 빠른 버튼 영역 숨기기
      document.getElementById('chatbot-quick-buttons').style.display = 'none';

      this._addMessage('user', `${key}에 대해 알려주세요`);

      setTimeout(() => {
        const response = defaultResponses[key] || '죄송합니다, 해당 정보를 찾을 수 없습니다.';
        this._addMessage('ai', response);
      }, 600);
    }

    _getDefaultResponse(message) {
      const lowerMsg = message.toLowerCase();

      if (lowerMsg.includes('사용법') || lowerMsg.includes('어떻게') || lowerMsg.includes('방법')) {
        return defaultResponses['사용법'];
      }
      if (lowerMsg.includes('번역') && (lowerMsg.includes('품질') || lowerMsg.includes('팁') || lowerMsg.includes('개선'))) {
        return defaultResponses['번역 품질'];
      }
      if (lowerMsg.includes('언어') || lowerMsg.includes('지원')) {
        return defaultResponses['지원 언어'];
      }

      return `안녕하세요! 질문해 주셨군요 😊\n\nAI 번역 어시스턴트가 더 정확한 답변을 드리려면 **Gemini API 키**를 설정해주세요.\n\n설정 페이지 → API 설정에서 키를 입력하시면 모든 질문에 답변드릴 수 있습니다!`;
    }

    _escapeHtml(text) {
      const div = document.createElement('div');
      div.appendChild(document.createTextNode(text));
      return div.innerHTML;
    }

    _scrollToBottom() {
      requestAnimationFrame(() => {
        this.messagesArea.scrollTop = this.messagesArea.scrollHeight;
      });
    }

    _sleep(ms) {
      return new Promise(resolve => setTimeout(resolve, ms));
    }
  }

  // DOMContentLoaded 시 자동 초기화
  function initChatbot() {
    if (document.getElementById('chatbot-widget')) return;
    const widget = new ChatbotWidget();
    widget.init();
    window.chatbotWidget = widget;
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initChatbot);
  } else {
    initChatbot();
  }
})();
