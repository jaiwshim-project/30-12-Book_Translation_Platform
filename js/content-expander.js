/**
 * 콘텐츠 확장 엔진
 * 외국책 번역 플랫폼 - AI 기반 지식 콘텐츠 생성
 */

class ContentExpander {
  constructor() {
    this.cache = {};
    this.cachePrefix = 'content_expander_cache_';
    this._loadCacheFromStorage();
  }

  /**
   * localStorage에서 캐시 로드
   * @private
   */
  _loadCacheFromStorage() {
    const keys = Object.keys(localStorage).filter(k => k.startsWith(this.cachePrefix));
    keys.forEach(key => {
      try {
        const data = JSON.parse(localStorage.getItem(key));
        const chapterId = key.replace(this.cachePrefix, '');
        this.cache[chapterId] = data;
      } catch (e) {
        // 손상된 캐시 무시
      }
    });
  }

  /**
   * 캐시된 결과 반환
   * @param {string} chapterId - 챕터 ID
   */
  getCachedResult(chapterId) {
    return this.cache[chapterId] || null;
  }

  /**
   * 캐시 초기화
   */
  clearCache() {
    this.cache = {};
    const keys = Object.keys(localStorage).filter(k => k.startsWith(this.cachePrefix));
    keys.forEach(key => localStorage.removeItem(key));
  }

  /**
   * 캐시 저장
   * @private
   */
  _saveToCache(chapterId, data) {
    this.cache[chapterId] = data;
    localStorage.setItem(this.cachePrefix + chapterId, JSON.stringify(data));
  }

  /**
   * Gemini 클라이언트 가져오기
   * @private
   */
  _getClient() {
    const client = window.geminiClient;
    if (!client) throw new Error('GeminiClient가 초기화되지 않았습니다.');
    return client;
  }

  /**
   * 챕터 전체 확장 (모든 기능 실행)
   * @param {object} chapter - 번역된 챕터 객체
   * @returns {object} 확장된 챕터 콘텐츠
   */
  async expandChapter(chapter) {
    const chapterId = `ch_${chapter.title}_${Date.now()}`;
    const cached = this.getCachedResult(chapterId);
    if (cached) return cached;

    const text = chapter.translatedContent ||
                 (chapter.sections || []).map(s => s.translatedContent || s.content || '').join('\n\n');

    if (!text || text.trim().length < 100) {
      return { error: '번역 내용이 너무 짧습니다.' };
    }

    console.log(`챕터 확장 중: ${chapter.title}`);

    // 병렬 처리 가능한 작업들은 동시에 실행
    const [summary, keyConcepts, examples, quizQuestions, relatedTopics, imageDescriptions] = await Promise.allSettled([
      this.generateSummary(text),
      this.extractKeyConcepts(text),
      this.generateExamples(text),
      this.generateQuizQuestions(text),
      this.suggestRelatedTopics(text),
      this.generateImageDescription(text)
    ]);

    const result = {
      chapterId,
      chapterTitle: chapter.title,
      expandedAt: new Date().toISOString(),
      summary: summary.status === 'fulfilled' ? summary.value : '요약 생성 실패',
      keyConcepts: keyConcepts.status === 'fulfilled' ? keyConcepts.value : [],
      examples: examples.status === 'fulfilled' ? examples.value : '',
      quizQuestions: quizQuestions.status === 'fulfilled' ? quizQuestions.value : [],
      relatedTopics: relatedTopics.status === 'fulfilled' ? relatedTopics.value : [],
      imageDescriptions: imageDescriptions.status === 'fulfilled' ? imageDescriptions.value : {}
    };

    this._saveToCache(chapterId, result);
    return result;
  }

  /**
   * 챕터 요약 생성 (3-5문장)
   * @param {string} text - 번역된 텍스트
   */
  async generateSummary(text) {
    const client = this._getClient();
    const prompt = `다음 텍스트를 3-5문장으로 핵심만 요약하세요.
독자가 이 챕터에서 얻을 수 있는 주요 인사이트를 포함하세요.

텍스트:
${this._truncate(text, 3000)}

요약문만 출력하세요.`;

    return client.callAPI(prompt, { temperature: 0.4, maxTokens: 512 });
  }

  /**
   * 핵심 개념 추출
   * @param {string} text - 번역된 텍스트
   * @returns {Array} [{concept, explanation, example}]
   */
  async extractKeyConcepts(text) {
    const client = this._getClient();
    const prompt = `다음 텍스트에서 핵심 개념 5-8개를 추출하고 각각 설명과 예시를 제공하세요.

텍스트:
${this._truncate(text, 3000)}

다음 JSON 형식으로만 반환하세요:
[
  {
    "concept": "개념명",
    "explanation": "100자 이내의 설명",
    "example": "실제 예시 또는 적용 사례"
  }
]`;

    const result = await client.callAPI(prompt, { temperature: 0.3, maxTokens: 2048 });
    return this._parseJSON(result, []);
  }

  /**
   * 실제 적용 예시 생성
   * @param {string} text - 번역된 텍스트
   */
  async generateExamples(text) {
    const client = this._getClient();
    const prompt = `다음 텍스트의 핵심 아이디어를 실생활이나 비즈니스에 적용하는 구체적인 예시 3가지를 한국어로 작성하세요.

텍스트:
${this._truncate(text, 2000)}

각 예시는 "상황 → 적용 방법 → 기대 효과" 형태로 작성하세요.`;

    return client.callAPI(prompt, { temperature: 0.7, maxTokens: 1024 });
  }

  /**
   * 학습 질문 생성
   * @param {string} text - 번역된 텍스트
   * @returns {Array} [{question, options, answer, explanation}]
   */
  async generateQuizQuestions(text) {
    const client = this._getClient();
    const prompt = `다음 텍스트를 바탕으로 이해도 확인용 객관식 문제 4개를 만드세요.

텍스트:
${this._truncate(text, 2500)}

다음 JSON 형식으로만 반환하세요:
[
  {
    "question": "질문 내용",
    "options": ["선택지1", "선택지2", "선택지3", "선택지4"],
    "answer": 0,
    "explanation": "정답 해설"
  }
]
(answer는 0부터 시작하는 정답 인덱스)`;

    const result = await client.callAPI(prompt, { temperature: 0.5, maxTokens: 2048 });
    return this._parseJSON(result, []);
  }

  /**
   * 관련 주제 추천
   * @param {string} text - 번역된 텍스트
   * @returns {Array} 관련 주제 목록
   */
  async suggestRelatedTopics(text) {
    const client = this._getClient();
    const prompt = `다음 텍스트와 관련하여 더 깊이 공부하면 좋은 주제 5개를 추천해주세요.

텍스트:
${this._truncate(text, 2000)}

다음 JSON 형식으로만 반환하세요:
[
  {
    "topic": "주제명",
    "reason": "이 주제를 공부해야 하는 이유",
    "keywords": ["키워드1", "키워드2"]
  }
]`;

    const result = await client.callAPI(prompt, { temperature: 0.6, maxTokens: 1024 });
    return this._parseJSON(result, []);
  }

  /**
   * 이미지 설명 프롬프트 생성 (5가지 유형)
   * @param {string} text - 번역된 텍스트
   * @returns {object} 5가지 이미지 설명
   */
  async generateImageDescription(text) {
    const client = this._getClient();
    const prompt = `다음 텍스트의 내용을 시각화하기 위한 이미지 설명을 5가지 유형으로 작성해주세요.

텍스트:
${this._truncate(text, 2000)}

다음 JSON 형식으로만 반환하세요:
{
  "concept": "핵심 개념을 상징하는 이미지 설명 (영어)",
  "diagram": "구조나 관계를 보여주는 다이어그램 설명 (영어)",
  "scene": "내용을 이야기처럼 표현하는 장면 설명 (영어)",
  "infographic": "통계나 정보를 인포그래픽으로 표현하는 설명 (영어)",
  "comparison": "비교나 대조를 보여주는 이미지 설명 (영어)"
}`;

    const result = await client.callAPI(prompt, { temperature: 0.7, maxTokens: 1024 });
    return this._parseJSON(result, {
      concept: '',
      diagram: '',
      scene: '',
      infographic: '',
      comparison: ''
    });
  }

  /**
   * 텍스트 자르기 유틸
   * @private
   */
  _truncate(text, maxLength) {
    if (!text) return '';
    if (text.length <= maxLength) return text;
    return text.substring(0, maxLength) + '...';
  }

  /**
   * JSON 파싱 (실패 시 기본값 반환)
   * @private
   */
  _parseJSON(text, defaultValue) {
    try {
      // JSON 블록 추출 시도
      const arrayMatch = text.match(/\[[\s\S]*\]/);
      const objectMatch = text.match(/\{[\s\S]*\}/);

      if (arrayMatch && Array.isArray(defaultValue)) {
        return JSON.parse(arrayMatch[0]);
      }
      if (objectMatch && !Array.isArray(defaultValue)) {
        return JSON.parse(objectMatch[0]);
      }
      return JSON.parse(text);
    } catch (e) {
      console.error('JSON 파싱 오류:', e);
      return defaultValue;
    }
  }
}

// 싱글톤 인스턴스 생성
const contentExpander = new ContentExpander();

// 전역 접근 가능하도록 설정
window.contentExpander = contentExpander;

// window.contentExpander로 접근 가능
