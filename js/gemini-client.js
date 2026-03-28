/**
 * Gemini API 클라이언트 모듈
 * 외국책 번역 플랫폼 - AI 엔진
 */

class GeminiClient {
  constructor() {
    this.apiEndpoint = 'https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent';
    this.apiKey = this.getApiKey();
    this.maxRetries = 3;
    this.retryDelay = 1000;
  }

  /**
   * API 키 설정 및 localStorage 저장
   */
  setApiKey(key) {
    this.apiKey = key;
    if (key) {
      localStorage.setItem('gemini_api_key', key);
    } else {
      localStorage.removeItem('gemini_api_key');
    }
  }

  /**
   * API 키 반환
   */
  getApiKey() {
    return localStorage.getItem('gemini_api_key') || '';
  }

  /**
   * 기본 API 호출
   * @param {string} prompt - 프롬프트 텍스트
   * @param {object} options - { temperature, maxTokens, systemInstruction }
   */
  async callAPI(prompt, options = {}) {
    const {
      temperature = 0.7,
      maxTokens = 8192,
      systemInstruction = null,
      retryCount = 0
    } = options;

    const apiKey = this.getApiKey();
    if (!apiKey) {
      throw new Error('API 키가 설정되지 않았습니다. 설정 페이지에서 Gemini API 키를 입력해주세요.');
    }

    const requestBody = {
      contents: [
        {
          parts: [{ text: prompt }]
        }
      ],
      generationConfig: {
        temperature,
        maxOutputTokens: maxTokens,
        topP: 0.95,
        topK: 40
      }
    };

    if (systemInstruction) {
      requestBody.systemInstruction = {
        parts: [{ text: systemInstruction }]
      };
    }

    try {
      const response = await fetch(`${this.apiEndpoint}?key=${apiKey}`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify(requestBody)
      });

      if (!response.ok) {
        const errorData = await response.json().catch(() => ({}));
        const errorMsg = errorData?.error?.message || `HTTP ${response.status}: ${response.statusText}`;

        // 재시도 가능한 오류 (429: 속도 제한, 503: 서비스 불가)
        if ((response.status === 429 || response.status === 503) && retryCount < this.maxRetries) {
          const delay = this.retryDelay * Math.pow(2, retryCount);
          console.warn(`API 호출 재시도 (${retryCount + 1}/${this.maxRetries}), ${delay}ms 대기...`);
          await this._sleep(delay);
          return this.callAPI(prompt, { ...options, retryCount: retryCount + 1 });
        }

        throw new Error('API 호출 실패: ' + errorMsg + '\n\nAPI 키를 확인하거나 잠시 후 다시 시도해주세요.');
      }

      const data = await response.json();

      if (!data.candidates || data.candidates.length === 0) {
        throw new Error('API 응답에 결과가 없습니다.');
      }

      const candidate = data.candidates[0];
      if (candidate.finishReason === 'SAFETY') {
        throw new Error('안전 필터로 인해 응답이 차단되었습니다.');
      }

      return candidate.content?.parts?.[0]?.text || '';
    } catch (error) {
      if (error.name === 'TypeError' && error.message.includes('fetch')) {
        throw new Error('네트워크 연결을 확인해주세요.');
      }
      throw error;
    }
  }

  /**
   * 텍스트 번역
   * @param {string} text - 원본 텍스트
   * @param {string} fromLang - 원본 언어
   * @param {string} toLang - 대상 언어
   * @param {string} style - 번역 스타일 ('natural', 'literal', 'educational')
   */
  async translateText(text, fromLang, toLang, style = 'natural') {
    const styleGuide = {
      natural: '자연스럽고 유창한 문체로, 원문의 의미를 살리되 한국어 독자에게 자연스럽게 읽히도록',
      literal: '원문의 구조와 표현을 최대한 유지하여 직역체로',
      educational: '학습자를 위해 명확하고 교육적인 문체로, 필요 시 부가 설명을 괄호 안에 포함하여'
    };

    const prompt = `다음 ${fromLang} 텍스트를 ${toLang}로 번역해주세요.
번역 스타일: ${styleGuide[style] || styleGuide.natural}

원본 텍스트:
${text}

번역 결과만 출력하고, 설명이나 주석은 포함하지 마세요.`;

    return this.callAPI(prompt, { temperature: 0.3, maxTokens: 8192 });
  }

  /**
   * 텍스트 요약 생성
   * @param {string} text - 원본 텍스트
   * @param {number} maxSentences - 최대 문장 수
   */
  async generateSummary(text, maxSentences = 5) {
    const prompt = `다음 텍스트를 한국어로 ${maxSentences}문장 이내로 핵심만 요약해주세요.

텍스트:
${text}

요약문만 출력하세요.`;

    return this.callAPI(prompt, { temperature: 0.5, maxTokens: 1024 });
  }

  /**
   * 핵심 개념 추출 (JSON 배열 반환)
   * @param {string} text - 원본 텍스트
   */
  async extractConcepts(text) {
    const prompt = `다음 텍스트에서 핵심 개념들을 추출하여 JSON 배열로 반환해주세요.

텍스트:
${text}

다음 형식으로 반환하세요 (JSON만, 설명 없음):
[
  {
    "concept": "개념명",
    "explanation": "간단한 설명",
    "importance": "high|medium|low"
  }
]`;

    const result = await this.callAPI(prompt, { temperature: 0.3, maxTokens: 2048 });
    try {
      const jsonMatch = result.match(/\[[\s\S]*\]/);
      if (jsonMatch) {
        return JSON.parse(jsonMatch[0]);
      }
      return JSON.parse(result);
    } catch (e) {
      console.error('개념 추출 JSON 파싱 오류:', e);
      return [];
    }
  }

  /**
   * 학습 질문 생성
   * @param {string} text - 원본 텍스트
   * @param {number} count - 질문 수
   */
  async generateQuestions(text, count = 3) {
    const prompt = `다음 텍스트의 내용을 이해했는지 확인할 수 있는 학습 질문 ${count}개를 한국어로 생성해주세요.

텍스트:
${text}

다음 형식으로 반환하세요 (JSON만):
[
  {
    "question": "질문 내용",
    "type": "comprehension|application|analysis",
    "hint": "힌트 또는 답변 방향"
  }
]`;

    const result = await this.callAPI(prompt, { temperature: 0.7, maxTokens: 2048 });
    try {
      const jsonMatch = result.match(/\[[\s\S]*\]/);
      if (jsonMatch) {
        return JSON.parse(jsonMatch[0]);
      }
      return JSON.parse(result);
    } catch (e) {
      console.error('질문 생성 JSON 파싱 오류:', e);
      return [];
    }
  }

  /**
   * 이미지 생성용 프롬프트 작성
   * @param {string} text - 원본 텍스트
   */
  async generateImagePrompt(text) {
    const prompt = `다음 텍스트의 내용을 시각적으로 표현하기 위한 이미지 생성 프롬프트를 영어로 작성해주세요.

텍스트:
${text}

다음 형식으로 반환하세요 (JSON만):
{
  "main_prompt": "주요 이미지 프롬프트 (영어)",
  "style": "권장 이미지 스타일",
  "elements": ["포함할 요소1", "포함할 요소2"],
  "mood": "이미지 분위기"
}`;

    const result = await this.callAPI(prompt, { temperature: 0.8, maxTokens: 1024 });
    try {
      const jsonMatch = result.match(/\{[\s\S]*\}/);
      if (jsonMatch) {
        return JSON.parse(jsonMatch[0]);
      }
      return JSON.parse(result);
    } catch (e) {
      console.error('이미지 프롬프트 JSON 파싱 오류:', e);
      return { main_prompt: result, style: 'illustration', elements: [], mood: 'neutral' };
    }
  }

  /**
   * 챗봇 대화
   * @param {string} message - 사용자 메시지
   * @param {Array} context - 이전 대화 기록 [{ role: 'user'|'assistant', content: string }]
   */
  async chatWithAI(message, context = []) {
    const systemContext = `당신은 외국어 책 번역 플랫폼의 AI 어시스턴트입니다.
사용자가 책 번역, 콘텐츠 생성, 플랫폼 사용법에 대해 질문할 때 도움을 드립니다.
한국어로 친절하고 전문적으로 답변하세요.`;

    // 대화 기록을 포함한 프롬프트 구성
    let fullPrompt = `시스템: ${systemContext}\n\n`;
    context.forEach(msg => {
      fullPrompt += `${msg.role === 'user' ? '사용자' : 'AI'}: ${msg.content}\n`;
    });
    fullPrompt += `사용자: ${message}\nAI:`;

    return this.callAPI(fullPrompt, { temperature: 0.7, maxTokens: 2048 });
  }

  /**
   * 지연 유틸리티
   */
  _sleep(ms) {
    return new Promise(resolve => setTimeout(resolve, ms));
  }
}

// 싱글톤 인스턴스 생성
const geminiClient = new GeminiClient();

// 전역 접근 가능하도록 설정
window.geminiClient = geminiClient;
