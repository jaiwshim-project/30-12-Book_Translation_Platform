/**
 * 요약 스튜디오 모듈
 * 번역 결과 → MD 다운로드, 챕터별 요약, SVG 이미지 생성
 */

class SummaryGenerator {
  constructor() {
    this.cacheKey = 'summary_studio_cache';
    this.summaries = {}; // { chapterIndex: { summary, svgCode, generatedAt } }
    this._loadCache();
  }

  // ===== Markdown 다운로드 =====

  /**
   * 프로젝트 데이터에서 Markdown 문자열 생성
   * @param {object} projectData - localStorage의 current_project
   * @returns {string} 전체 MD 텍스트
   *
   * MD 구조:
   * # 책제목
   * > 원본 언어: 중국어 → 한국어 | 번역일: 2026-03-28 | 번역 스타일: 자연스러운 번역
   *
   * ---
   *
   * ## 1장: 챕터제목
   *
   * (번역된 본문 텍스트)
   *
   * ---
   *
   * ## 2장: ...
   */
  generateMarkdown(projectData) {
    const book = projectData.translatedBook;
    if (!book || !book.chapters) return '';

    const langNames = { english:'영어', japanese:'일본어', chinese:'중국어(한문)', korean:'한국어', german:'독일어', french:'프랑스어', spanish:'스페인어' };
    const stylNames = { literal:'직역', natural:'자연스러운 번역', educational:'학습용 번역' };

    const title = book.title || projectData.fileName || '번역된 책';
    const fromLang = langNames[book.fromLanguage] || book.fromLanguage || '원문';
    const style = stylNames[book.translationStyle] || book.translationStyle || '';
    const date = book.translatedAt ? new Date(book.translatedAt).toLocaleDateString('ko-KR') : new Date().toLocaleDateString('ko-KR');

    let md = `# ${title}\n\n`;
    md += `> 원본 언어: ${fromLang} → 한국어 | 번역일: ${date}${style ? ' | 번역 스타일: ' + style : ''}\n\n`;
    md += `---\n\n`;

    book.chapters.forEach((ch, i) => {
      md += `## ${i + 1}장: ${ch.title || '챕터 ' + (i + 1)}\n\n`;

      if (ch.originalTitle && ch.originalTitle !== ch.title) {
        md += `*원제: ${ch.originalTitle}*\n\n`;
      }

      // 섹션별 번역 텍스트
      const sections = ch.sections || [];
      if (sections.length > 0) {
        sections.forEach(s => {
          if (s.title) md += `### ${s.title}\n\n`;
          md += `${(s.translatedContent || s.content || '').trim()}\n\n`;
        });
      } else if (ch.translatedContent) {
        md += `${ch.translatedContent.trim()}\n\n`;
      }

      md += `---\n\n`;
    });

    return md;
  }

  /**
   * MD 파일 다운로드 트리거
   */
  downloadMarkdown(projectData) {
    const md = this.generateMarkdown(projectData);
    if (!md) { alert('번역 데이터가 없습니다.'); return; }

    const title = (projectData.translatedBook?.title || projectData.fileName || '번역')
      .replace(/[\\/:*?"<>|]/g, '_'); // 파일명 안전 처리
    const filename = `${title}.md`;

    const blob = new Blob([md], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }

  // ===== 챕터별 요약 생성 =====

  /**
   * 전체 챕터 요약 생성 (2개씩 병렬)
   * @param {Array} chapters - translatedBook.chapters
   * @param {Function} onProgress - (completedCount, totalCount, chapterTitle) => void
   * @returns {Array} [{chapterIndex, summary}]
   */
  async generateAllSummaries(chapters, onProgress) {
    const CONCURRENCY = 2;
    const results = [];

    for (let i = 0; i < chapters.length; i += CONCURRENCY) {
      const batch = [];
      const batchEnd = Math.min(i + CONCURRENCY, chapters.length);

      for (let j = i; j < batchEnd; j++) {
        const ch = chapters[j];
        // 캐시 확인
        if (this.summaries[j] && this.summaries[j].summary) {
          results.push({ chapterIndex: j, summary: this.summaries[j].summary });
          if (onProgress) onProgress(results.length, chapters.length, ch.title);
          continue;
        }

        const text = ch.sections
          ? ch.sections.map(s => s.translatedContent || '').join('\n\n')
          : (ch.translatedContent || '');

        if (text.trim().length < 50) {
          results.push({ chapterIndex: j, summary: '(텍스트가 너무 짧아 요약할 수 없습니다)' });
          if (onProgress) onProgress(results.length, chapters.length, ch.title);
          continue;
        }

        batch.push(
          this._generateSingleSummary(j, text, ch.title).then(result => {
            results.push(result);
            if (onProgress) onProgress(results.length, chapters.length, ch.title);
          })
        );
      }

      if (batch.length > 0) {
        await Promise.all(batch);
        // API rate limit 방지
        if (i + CONCURRENCY < chapters.length) {
          await this._sleep(1000);
        }
      }
    }

    this._saveCache();
    return results.sort((a, b) => a.chapterIndex - b.chapterIndex);
  }

  async _generateSingleSummary(index, text, title) {
    try {
      const client = window.geminiClient;
      if (!client || !client.getApiKey()) throw new Error('API 키 미설정');

      const truncated = text.length > 4000 ? text.substring(0, 4000) + '...' : text;
      const prompt = `다음은 번역된 책의 한 챕터입니다. 핵심 내용을 3-5문장으로 요약하세요.
독자가 이 챕터에서 얻을 수 있는 주요 인사이트를 포함하세요.
한국어로 명확하고 간결하게 작성하세요.

챕터 제목: ${title || ''}

본문:
${truncated}

요약:`;

      const summary = await client.callAPI(prompt, { temperature: 0.4, maxTokens: 512 });

      this.summaries[index] = {
        ...(this.summaries[index] || {}),
        summary: summary.trim(),
        generatedAt: new Date().toISOString()
      };

      return { chapterIndex: index, summary: summary.trim() };
    } catch (e) {
      console.error(`요약 생성 실패 (${index}장):`, e);
      return { chapterIndex: index, summary: '(요약 생성 실패: ' + e.message + ')' };
    }
  }

  // ===== SVG 이미지 생성 =====

  /**
   * 챕터 요약 기반 SVG 인포그래픽 생성
   * @param {string} summary - 챕터 요약 텍스트
   * @param {string} chapterTitle - 챕터 제목
   * @param {number} chapterNum - 챕터 번호
   * @returns {string} SVG 코드
   */
  async generateChapterSVG(summary, chapterTitle, chapterNum) {
    try {
      const client = window.geminiClient;
      if (!client || !client.getApiKey()) throw new Error('API 키 미설정');

      const prompt = `다음 챕터 요약을 시각적으로 표현하는 SVG 인포그래픽을 생성하세요.

챕터: ${chapterNum}장 - ${chapterTitle}
요약: ${summary}

SVG 요구사항:
- 크기: width="600" height="400" viewBox="0 0 600 400"
- 배경: #1a1a2e (딥네이비)
- 강조색: #e8b931 (골드)
- 텍스트 색: #ffffff
- 스타일: 모던 인포그래픽
- 구성요소:
  1. 상단에 챕터 번호와 제목
  2. 중앙에 핵심 개념 3개를 아이콘 + 텍스트로 배치 (원형 또는 카드형)
  3. 하단에 한 줄 핵심 메시지
  4. 시각적 연결선이나 화살표로 흐름 표시
- 한국어 텍스트 사용
- font-family="sans-serif" 사용

<svg> 태그만 반환하세요. 다른 텍스트나 설명은 포함하지 마세요.`;

      const svgCode = await client.callAPI(prompt, { temperature: 0.8, maxTokens: 4096 });

      // SVG 추출
      const svgMatch = svgCode.match(/<svg[\s\S]*<\/svg>/i);
      if (!svgMatch) {
        console.warn('유효한 SVG를 받지 못했습니다. Fallback 사용.');
        return this._fallbackSVG(chapterTitle, chapterNum, summary);
      }

      const sanitized = this.sanitizeSVG(svgMatch[0]);

      // 캐시 저장
      this.summaries[chapterNum - 1] = {
        ...(this.summaries[chapterNum - 1] || {}),
        svgCode: sanitized,
        svgGeneratedAt: new Date().toISOString()
      };
      this._saveCache();

      return sanitized;
    } catch (e) {
      console.error('SVG 생성 실패:', e);
      return this._fallbackSVG(chapterTitle, chapterNum, summary);
    }
  }

  /**
   * SVG XSS 방지 (script, on* 이벤트 제거)
   */
  sanitizeSVG(svgString) {
    // script 태그 제거
    let clean = svgString.replace(/<script[\s\S]*?<\/script>/gi, '');
    // on* 이벤트 핸들러 제거
    clean = clean.replace(/\son\w+\s*=\s*["'][^"']*["']/gi, '');
    // javascript: URL 제거
    clean = clean.replace(/href\s*=\s*["']javascript:[^"']*["']/gi, '');
    return clean;
  }

  /**
   * Fallback SVG (Gemini 실패 시)
   */
  _fallbackSVG(title, num, summary) {
    // 요약에서 핵심 키워드 3개 추출 (간단히 문장 분리)
    const sentences = summary.split(/[.。!?]\s*/).filter(s => s.trim().length > 5).slice(0, 3);
    const keywords = sentences.map(s => s.trim().substring(0, 30));

    return `<svg xmlns="http://www.w3.org/2000/svg" width="600" height="400" viewBox="0 0 600 400">
  <defs>
    <linearGradient id="bg${num}" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" style="stop-color:#1a1a2e"/>
      <stop offset="100%" style="stop-color:#16213e"/>
    </linearGradient>
  </defs>
  <rect width="600" height="400" rx="16" fill="url(#bg${num})"/>
  <text x="300" y="45" text-anchor="middle" fill="#e8b931" font-size="14" font-family="sans-serif" font-weight="700" letter-spacing="2">CHAPTER ${num}</text>
  <text x="300" y="75" text-anchor="middle" fill="#ffffff" font-size="18" font-family="sans-serif" font-weight="700">${(title || '').substring(0, 30)}</text>
  <line x1="200" y1="95" x2="400" y2="95" stroke="#e8b931" stroke-width="2" opacity="0.5"/>
  ${keywords.map((kw, i) => `
  <rect x="50" y="${130 + i * 75}" width="500" height="55" rx="10" fill="rgba(232,185,49,0.1)" stroke="#e8b931" stroke-width="1" opacity="0.6"/>
  <circle cx="85" cy="${157 + i * 75}" r="16" fill="#e8b931" opacity="0.8"/>
  <text x="85" y="${162 + i * 75}" text-anchor="middle" fill="#1a1a2e" font-size="14" font-family="sans-serif" font-weight="700">${i + 1}</text>
  <text x="115" y="${162 + i * 75}" fill="#ffffff" font-size="13" font-family="sans-serif">${kw}</text>
  `).join('')}
  <text x="300" y="380" text-anchor="middle" fill="rgba(255,255,255,0.3)" font-size="11" font-family="sans-serif">AI Book Studio · 요약 인포그래픽</text>
</svg>`;
  }

  /**
   * SVG → PNG 다운로드
   * @param {string} svgCode - SVG 코드 문자열
   * @param {string} filename - 다운로드 파일명
   * @param {number} width - 출력 너비
   * @param {number} height - 출력 높이
   */
  downloadSVGasPNG(svgCode, filename, width = 600, height = 400) {
    const canvas = document.createElement('canvas');
    canvas.width = width * 2; // 고해상도
    canvas.height = height * 2;
    const ctx = canvas.getContext('2d');
    ctx.scale(2, 2);

    const img = new Image();
    const svgBlob = new Blob([svgCode], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(svgBlob);

    img.onload = () => {
      ctx.drawImage(img, 0, 0, width, height);
      URL.revokeObjectURL(url);

      canvas.toBlob(blob => {
        const a = document.createElement('a');
        a.href = URL.createObjectURL(blob);
        a.download = filename.replace(/\.\w+$/, '') + '.png';
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        URL.revokeObjectURL(a.href);
      }, 'image/png');
    };

    img.onerror = () => {
      URL.revokeObjectURL(url);
      // PNG 실패 시 SVG 직접 다운로드
      const a = document.createElement('a');
      a.href = URL.createObjectURL(svgBlob);
      a.download = filename.replace(/\.\w+$/, '') + '.svg';
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
    };

    img.src = url;
  }

  // ===== 캐시 관리 =====
  _loadCache() {
    try {
      const raw = sessionStorage.getItem(this.cacheKey);
      if (raw) this.summaries = JSON.parse(raw);
    } catch (e) { this.summaries = {}; }
  }

  _saveCache() {
    try {
      sessionStorage.setItem(this.cacheKey, JSON.stringify(this.summaries));
    } catch (e) { console.warn('캐시 저장 실패:', e); }
  }

  clearCache() {
    this.summaries = {};
    sessionStorage.removeItem(this.cacheKey);
  }

  _sleep(ms) {
    return new Promise(resolve => setTimeout(resolve, ms));
  }
}

// 싱글톤
const summaryGenerator = new SummaryGenerator();
window.summaryGenerator = summaryGenerator;
