/**
 * 번역 엔진 모듈
 * 외국책 번역 플랫폼 - 핵심 번역 처리 엔진
 */

class TranslationEngine {
  constructor() {
    this.glossary = {};
    this.progress = 0;
    this.isPaused = false;
    this.isCancelled = false;
    this.totalSections = 0;
    this.completedSections = 0;
    this.progressCallbacks = [];
    this.chapterCompleteCallbacks = [];
    this.currentBookId = null;

    this.translationStyles = {
      literal: {
        name: '직역',
        promptTemplate: `다음 텍스트를 한국어로 직역하세요.
원문의 문장 구조와 표현을 최대한 유지하여 번역하세요.
의역하지 말고, 원문에 충실하게 번역하세요.`
      },
      natural: {
        name: '자연스러운 번역',
        promptTemplate: `다음 텍스트를 한국어로 자연스럽게 번역하세요.
한국어 독자가 읽기 편하도록 유창하게 번역하되, 원문의 의미를 정확히 전달하세요.
불필요한 외래어는 한국어로 바꾸고, 한국어 표현에 맞게 문장을 다듬으세요.`
      },
      educational: {
        name: '학습용 번역',
        promptTemplate: `다음 텍스트를 학습자를 위한 한국어로 번역하세요.
전문 용어는 한국어 번역 후 원어를 괄호에 병기하세요. 예: 인공지능(Artificial Intelligence)
복잡한 개념은 이해하기 쉽게 설명을 추가하고, 학습에 도움이 되는 방식으로 번역하세요.
필요 시 역주를 [역주: ...] 형식으로 추가할 수 있습니다.`
      }
    };

    // 한문/고전 중국어 전용 프롬프트 (원본 언어가 chinese일 때 자동 적용)
    this.classicalChineseStyles = {
      literal: {
        name: '직역 (한문)',
        promptTemplate: `다음은 한문(漢文, classical Chinese) 텍스트입니다. 현대 한국어로 번역하세요.

중요 규칙:
- 한자를 한국어 발음(음독)으로 읽지 마세요. 반드시 뜻을 풀어서 번역하세요.
- 예: "春坊要訣" → "춘방요결" (X 잘못됨) → "왕세자 교육의 핵심 비결" (O 올바름)
- 예: "水浸二日" → "수침이일" (X) → "물에 이틀간 담가" (O)
- 한문 문법 구조를 이해하여 현대 한국어 문장으로 완전히 풀어쓰세요.
- 한약재, 인명, 지명 등 고유명사는 한국어 발음으로 표기하되 괄호 안에 원문 한자를 병기하세요.
- 원문에 충실하되 한국어 독자가 이해할 수 있도록 번역하세요.`
      },
      natural: {
        name: '자연스러운 번역 (한문)',
        promptTemplate: `다음은 한문(漢文, classical Chinese) 텍스트입니다. 현대 한국어로 자연스럽게 번역하세요.

중요 규칙:
- 절대로 한자를 한국어 발음(음독)으로만 읽지 마세요. 뜻을 완전히 풀어서 번역하세요.
- 예: "七孔鱔魚 慶州產尢好" → "칠공선어 경주산우호" (X 잘못됨) → "일곱 구멍이 있는 뱀장어는 경주에서 나는 것이 가장 좋다" (O 올바름)
- 한문 문법을 현대 한국어 어순과 문법으로 완전히 재구성하세요.
- 한약재명은 한국어 이름으로 번역하고 괄호 안에 한자를 병기하세요. 예: 당귀(當歸)
- 도량형, 단위는 현대식으로 설명을 추가하세요.
- 한국어 독자가 쉽게 이해할 수 있는 자연스러운 문장으로 작성하세요.`
      },
      educational: {
        name: '학습용 번역 (한문)',
        promptTemplate: `다음은 한문(漢文, classical Chinese) 텍스트입니다. 학습자를 위해 현대 한국어로 번역하세요.

중요 규칙:
- 절대로 한자를 한국어 발음(음독)으로만 읽지 마세요. 의미를 완전히 풀어서 번역하세요.
- 한문 원문의 각 구절이 무엇을 뜻하는지 명확하게 해석하세요.
- 한약재, 의학 용어는 현대 한국어 이름 + 한자 병기 + 간단한 설명을 추가하세요.
  예: 선모(仙茅) - 열대 지방의 약초로, 양기를 보하는 약재
- 조리법, 제조법은 현대적 표현으로 단계별로 풀어쓰세요.
- 역사적 맥락이 필요하면 [역주: ...] 형식으로 설명을 추가하세요.
- 학습자가 한문 원전의 의미를 정확히 이해할 수 있도록 번역하세요.`
      }
    };
  }

  /**
   * 용어 사전 설정
   * @param {object} terms - {"원어 용어": "한국어 번역어"} 형태
   */
  setGlossary(terms) {
    this.glossary = { ...terms };
  }

  /**
   * 진행률 반환 (0~100)
   */
  getProgress() {
    if (this.totalSections === 0) return 0;
    return Math.round((this.completedSections / this.totalSections) * 100);
  }

  /**
   * 번역 일시정지
   */
  pause() {
    this.isPaused = true;
    console.log('번역이 일시정지되었습니다.');
  }

  /**
   * 번역 재개
   */
  resume() {
    this.isPaused = false;
    console.log('번역이 재개되었습니다.');
  }

  /**
   * 취소
   */
  cancel() {
    this.isCancelled = true;
    this.isPaused = false;
  }

  /**
   * 진행률 콜백 등록
   * @param {Function} callback - (progress: number, info: object) => void
   */
  onProgress(callback) {
    if (typeof callback === 'function') {
      this.progressCallbacks.push(callback);
    }
  }

  /**
   * 챕터 완료 콜백 등록
   * @param {Function} callback - (chapterIndex: number, chapter: object) => void
   */
  onChapterComplete(callback) {
    if (typeof callback === 'function') {
      this.chapterCompleteCallbacks.push(callback);
    }
  }

  /**
   * 전체 책 번역
   * @param {object} bookStructure - PDF 파서에서 반환된 책 구조
   * @param {object} options - { style, glossary, fromLang, toLang }
   */
  async translateBook(bookStructure, options = {}) {
    const {
      style = 'natural',
      glossary = {},
      fromLang = bookStructure.language || 'english',
      toLang = 'korean'
    } = options;

    if (Object.keys(glossary).length > 0) {
      this.setGlossary(glossary);
    }

    this.isCancelled = false;
    this.isPaused = false;
    this.completedSections = 0;
    this.currentFromLang = fromLang; // 원본 언어 저장 (한문 감지용)

    // 전체 섹션 수 계산
    this.totalSections = bookStructure.chapters.reduce((total, chapter) => {
      return total + (chapter.sections ? chapter.sections.length : 1);
    }, 0);

    const translatedBook = {
      ...bookStructure,
      translatedAt: new Date().toISOString(),
      translationStyle: style,
      fromLanguage: fromLang,
      toLanguage: toLang,
      chapters: []
    };

    this.currentBookId = `book_${Date.now()}`;

    for (let i = 0; i < bookStructure.chapters.length; i++) {
      if (this.isCancelled) {
        console.log('번역이 취소되었습니다.');
        break;
      }

      // 일시정지 대기
      while (this.isPaused && !this.isCancelled) {
        await this._sleep(500);
      }

      const chapter = bookStructure.chapters[i];
      console.log(`챕터 번역 중: ${chapter.title} (${i + 1}/${bookStructure.chapters.length})`);

      const translatedChapter = await this.translateChapter(chapter, style, this.glossary);
      translatedBook.chapters.push(translatedChapter);

      // 챕터 완료 콜백 실행
      this.chapterCompleteCallbacks.forEach(cb => cb(i, translatedChapter));

      // 진행 상태 저장
      this.saveProgress();

      // 중간 결과 즉시 저장 (실시간 모니터링용)
      this._saveIntermediateResult(translatedBook);
    }

    return translatedBook;
  }

  /**
   * 챕터 번역
   * @param {object} chapter - 챕터 객체
   * @param {string} style - 번역 스타일
   * @param {object} glossary - 용어 사전
   */
  async translateChapter(chapter, style, glossary) {
    const translatedChapter = {
      ...chapter,
      originalTitle: chapter.title,
      sections: []
    };

    // 챕터 제목 번역
    if (chapter.title && chapter.title.trim()) {
      translatedChapter.title = await this._translateWithGlossary(
        chapter.title, style, glossary, '제목'
      );
    }

    // 섹션별 번역 (병렬 처리, 동시 3개)
    const sections = chapter.sections || [{ title: '', content: chapter.content || '' }];
    const CONCURRENCY = 3;
    const results = new Array(sections.length);

    for (let batchStart = 0; batchStart < sections.length; batchStart += CONCURRENCY) {
      if (this.isCancelled) break;

      while (this.isPaused && !this.isCancelled) {
        await this._sleep(500);
      }

      const batchEnd = Math.min(batchStart + CONCURRENCY, sections.length);
      const batch = [];

      for (let j = batchStart; j < batchEnd; j++) {
        const section = sections[j];
        // 병렬 호출이므로 context는 이전 배치의 마지막 결과 사용
        const prevContext = batchStart > 0 && results[batchStart - 1]
          ? (results[batchStart - 1].translatedContent || '').substring(0, 500)
          : '';

        batch.push(
          this.translateSection(section, style, glossary, prevContext)
            .then(result => {
              results[j] = result;
              this.completedSections++;
              const progress = this.getProgress();
              this.progressCallbacks.forEach(cb => cb(progress, {
                chapterTitle: chapter.title,
                sectionIndex: j,
                totalSections: this.totalSections,
                completed: this.completedSections
              }));
            })
        );
      }

      await Promise.all(batch);
    }

    translatedChapter.sections = results.filter(Boolean);
    return translatedChapter;
  }

  /**
   * 섹션 번역
   * @param {object} section - 섹션 객체
   * @param {string} style - 번역 스타일
   * @param {object} glossary - 용어 사전
   * @param {string} context - 이전 번역 맥락
   */
  async translateSection(section, style, glossary, context = '') {
    const translatedSection = {
      ...section,
      originalContent: section.content,
      translatedContent: ''
    };

    if (!section.content || !section.content.trim()) {
      return translatedSection;
    }

    // 섹션 제목 번역
    if (section.title && section.title.trim()) {
      translatedSection.title = await this._translateWithGlossary(
        section.title, style, glossary, '제목'
      );
    }

    // 긴 텍스트는 청크로 분할
    const chunks = this._splitTextIntoChunks(section.content, 4000);
    const translatedChunks = [];

    for (const chunk of chunks) {
      if (this.isCancelled) break;

      const translatedChunk = await this._translateWithGlossary(
        chunk, style, glossary, '본문', context
      );
      translatedChunks.push(translatedChunk);
    }

    translatedSection.translatedContent = translatedChunks.join('\n\n');
    return translatedSection;
  }

  /**
   * 용어 사전을 적용한 번역
   * @private
   */
  async _translateWithGlossary(text, style, glossary, type, context = '') {
    const geminiClient = window.geminiClient;
    if (!geminiClient) {
      throw new Error('GeminiClient가 초기화되지 않았습니다.');
    }

    // 원본 언어가 중국어/한문이면 한문 전용 프롬프트 사용
    const isClassicalChinese = this.currentFromLang === 'chinese' || this.currentFromLang === 'zh' || this.currentFromLang === 'zh-tw';
    const styleSource = isClassicalChinese ? this.classicalChineseStyles : this.translationStyles;
    const styleConfig = styleSource[style] || styleSource.natural;

    let glossarySection = '';
    if (Object.keys(glossary).length > 0) {
      const glossaryList = Object.entries(glossary)
        .map(([from, to]) => `  - ${from} → ${to}`)
        .join('\n');
      glossarySection = `\n\n용어 사전 (반드시 아래 번역어를 사용하세요):\n${glossaryList}`;
    }

    let contextSection = '';
    if (context && type === '본문') {
      contextSection = `\n\n이전 번역 맥락 (일관성 유지를 위해 참고):\n${context.substring(0, 500)}`;
    }

    const prompt = `${styleConfig.promptTemplate}
${glossarySection}
${contextSection}

번역할 ${type}:
${text}

번역 결과만 출력하세요. 설명이나 주석은 포함하지 마세요.`;

    return geminiClient.callAPI(prompt, {
      temperature: style === 'literal' ? 0.2 : 0.5,
      maxTokens: Math.min(text.length * 3, 8192)
    });
  }

  /**
   * 텍스트를 청크로 분할
   * @private
   */
  _splitTextIntoChunks(text, maxChunkSize) {
    if (text.length <= maxChunkSize) return [text];

    const chunks = [];
    const sentences = text.split(/(?<=[.!?。！？])\s+/);
    let currentChunk = '';

    for (const sentence of sentences) {
      if ((currentChunk + sentence).length > maxChunkSize && currentChunk) {
        chunks.push(currentChunk.trim());
        currentChunk = sentence;
      } else {
        currentChunk += (currentChunk ? ' ' : '') + sentence;
      }
    }

    if (currentChunk.trim()) {
      chunks.push(currentChunk.trim());
    }

    return chunks.length > 0 ? chunks : [text];
  }

  /**
   * 진행 상태 localStorage에 저장
   */
  saveProgress() {
    if (!this.currentBookId) return;

    const progressData = {
      bookId: this.currentBookId,
      progress: this.getProgress(),
      completedSections: this.completedSections,
      totalSections: this.totalSections,
      savedAt: new Date().toISOString()
    };

    localStorage.setItem(
      `translation_progress_${this.currentBookId}`,
      JSON.stringify(progressData)
    );
  }

  /**
   * 저장된 진행 상태 불러오기
   * @param {string} bookId - 책 ID
   */
  loadProgress(bookId) {
    const saved = localStorage.getItem(`translation_progress_${bookId}`);
    if (!saved) return null;

    try {
      return JSON.parse(saved);
    } catch (e) {
      console.error('진행 상태 불러오기 실패:', e);
      return null;
    }
  }

  /**
   * 중간 번역 결과 localStorage에 즉시 저장
   * @private
   */
  _saveIntermediateResult(translatedBook) {
    try {
      const projectRaw = localStorage.getItem('current_project');
      if (!projectRaw) return;
      const project = JSON.parse(projectRaw);
      project.translatedBook = translatedBook;
      project.status = 'translating';
      project.lastUpdated = new Date().toISOString();
      localStorage.setItem('current_project', JSON.stringify(project));
    } catch (e) {
      if (e.name === 'QuotaExceededError' || e.code === 22) {
        console.warn('localStorage 용량 초과 — 이전 캐시 정리 중');
        // content_expander_cache 삭제
        Object.keys(localStorage).filter(k => k.startsWith('content_expander_cache_')).forEach(k => localStorage.removeItem(k));
        // 재시도
        try { localStorage.setItem('current_project', JSON.stringify(project)); } catch(e2) { console.error('저장 불가:', e2); }
      } else {
        console.warn('중간 결과 저장 실패:', e.message);
      }
    }
  }

  /**
   * 지연 유틸리티
   * @private
   */
  _sleep(ms) {
    return new Promise(resolve => setTimeout(resolve, ms));
  }
}

// 싱글톤 인스턴스 생성
const translationEngine = new TranslationEngine();

// 전역 접근 가능하도록 설정
window.translationEngine = translationEngine;

// window.translationEngine으로 접근 가능
