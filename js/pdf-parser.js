/**
 * PDF 파싱 모듈
 * 외국책 번역 플랫폼 - 문서 구조 분석 엔진
 */

class PDFParser {
  constructor() {
    this.pdfjs = null;
    this.workerSrc = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';
    this.cdnUrl = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js';
    this.isLibraryLoaded = false;
  }

  /**
   * pdf.js 라이브러리 동적 로드
   */
  async loadLibrary() {
    if (this.isLibraryLoaded && window.pdfjsLib) {
      this.pdfjs = window.pdfjsLib;
      return;
    }

    return new Promise((resolve, reject) => {
      if (window.pdfjsLib) {
        this.pdfjs = window.pdfjsLib;
        this.pdfjs.GlobalWorkerOptions.workerSrc = this.workerSrc;
        this.isLibraryLoaded = true;
        resolve();
        return;
      }

      const script = document.createElement('script');
      script.src = this.cdnUrl;
      script.onload = () => {
        this.pdfjs = window.pdfjsLib;
        this.pdfjs.GlobalWorkerOptions.workerSrc = this.workerSrc;
        this.isLibraryLoaded = true;
        resolve();
      };
      script.onerror = () => reject(new Error('pdf.js 라이브러리 로드 실패'));
      document.head.appendChild(script);
    });
  }

  /**
   * File 객체에서 PDF 파싱
   * @param {File} file - PDF 파일 객체
   * @returns {object} 파싱된 책 구조
   */
  async parseFile(file, onProgress) {
    await this.loadLibrary();

    if (!file || file.type !== 'application/pdf') {
      throw new Error('유효한 PDF 파일이 아닙니다.');
    }

    const arrayBuffer = await file.arrayBuffer();
    const pdfDoc = await this.pdfjs.getDocument({ data: arrayBuffer }).promise;

    // 1차: 텍스트 레이어 추출 시도
    const pages = await this.extractPages(pdfDoc);
    const totalText = pages.map(p => p.text).join(' ').trim();

    // 텍스트가 거의 없으면 → 스캔 이미지 PDF → Gemini에 PDF 직접 전송
    if (totalText.length < 50) {
      console.log('스캔 이미지 PDF 감지 — Gemini PDF OCR 모드 전환');
      if (onProgress) onProgress('ocr_start', '📸 스캔 이미지 PDF 감지 — AI OCR 시작');

      const ocrPages = await this.extractPagesWithPDFDirect(file, pdfDoc.numPages, onProgress);
      const language = this.detectLanguage(ocrPages.map(p => p.text).join(' '));
      const chapters = this.detectChapters(ocrPages);
      const bookStructure = this.structureBook(ocrPages, chapters);

      bookStructure.title = file.name.replace(/\.pdf$/i, '');
      bookStructure.language = language;
      bookStructure.totalPages = pdfDoc.numPages;
      bookStructure.fileName = file.name;
      bookStructure.fileSize = file.size;
      bookStructure.ocrUsed = true;

      return bookStructure;
    }

    // 일반 텍스트 PDF
    const language = this.detectLanguage(totalText);
    const chapters = this.detectChapters(pages);
    const bookStructure = this.structureBook(pages, chapters);

    bookStructure.title = file.name.replace(/\.pdf$/i, '');
    bookStructure.language = language;
    bookStructure.totalPages = pdfDoc.numPages;
    bookStructure.fileName = file.name;
    bookStructure.fileSize = file.size;
    bookStructure.ocrUsed = false;

    return bookStructure;
  }

  /**
   * 스캔 이미지 PDF → Gemini에 PDF 직접 전송하여 텍스트 추출
   * 10페이지씩 분할 전송
   * @param {File} file - 원본 PDF 파일
   * @param {number} numPages - 총 페이지 수
   * @param {Function} onProgress - 진행 콜백
   */
  async extractPagesWithPDFDirect(file, numPages, onProgress) {
    const gemini = window.geminiClient;
    if (!gemini || !gemini.getApiKey()) {
      throw new Error('스캔 이미지 PDF입니다. OCR을 위해 Gemini API 키가 필요합니다.\n설정 페이지에서 API 키를 먼저 입력해주세요.');
    }

    // PDF → base64
    const arrayBuffer = await file.arrayBuffer();
    const pdfBase64 = btoa(
      new Uint8Array(arrayBuffer).reduce((data, byte) => data + String.fromCharCode(byte), '')
    );

    const pages = [];
    const PAGES_PER_REQUEST = 10;
    const apiKey = gemini.getApiKey();

    for (let startPage = 1; startPage <= numPages; startPage += PAGES_PER_REQUEST) {
      const endPage = Math.min(startPage + PAGES_PER_REQUEST - 1, numPages);

      if (onProgress) {
        onProgress('ocr_progress', `📸 AI OCR 진행 중... ${endPage}/${numPages} 페이지`, Math.round(endPage / numPages * 100));
      }

      try {
        const response = await fetch(
          `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${apiKey}`,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              contents: [{
                parts: [
                  { text: `OCR TASK: Extract ALL text from pages ${startPage} to ${endPage} of this PDF.\n\nCRITICAL RULES:\n1. Output characters EXACTLY as they appear\n2. Chinese characters (漢字) must stay as 漢字 — do NOT convert to Korean (한글)\n3. DO NOT translate or interpret\n4. Separate each page with the marker: ---PAGE ${startPage}--- , ---PAGE ${startPage+1}--- etc.\n5. Output ONLY the raw text\n\nExtract now:` },
                  { inlineData: { mimeType: 'application/pdf', data: pdfBase64 } }
                ]
              }],
              generationConfig: { temperature: 0.1, maxOutputTokens: 8192 }
            })
          }
        );

        if (!response.ok) {
          const errData = await response.json().catch(() => ({}));
          console.warn(`OCR API 오류 (${startPage}-${endPage}):`, errData?.error?.message);
          // 실패한 페이지들은 빈 텍스트로 채움
          for (let p = startPage; p <= endPage; p++) {
            pages.push({ pageNumber: p, text: '', items: [] });
          }
          continue;
        }

        const data = await response.json();
        const fullText = data.candidates?.[0]?.content?.parts?.[0]?.text || '';

        // ---PAGE N--- 구분자로 페이지별 분리
        const pageTexts = this._splitByPageMarkers(fullText, startPage, endPage);
        pageTexts.forEach((text, idx) => {
          pages.push({
            pageNumber: startPage + idx,
            text: text,
            items: []
          });
        });

        console.log(`OCR 완료: ${startPage}-${endPage}페이지 (${fullText.length}자 추출)`);

        // API 속도 제한 방지
        if (endPage < numPages) {
          await this._sleep(1000);
        }

      } catch (e) {
        console.warn(`OCR 실패 (${startPage}-${endPage}):`, e);
        for (let p = startPage; p <= endPage; p++) {
          pages.push({ pageNumber: p, text: '', items: [] });
        }
      }
    }

    return pages;
  }

  /**
   * ---PAGE N--- 마커로 텍스트를 페이지별 분리
   * @private
   */
  _splitByPageMarkers(text, startPage, endPage) {
    const result = [];
    const totalPages = endPage - startPage + 1;

    // 마커로 분리 시도
    for (let p = startPage; p <= endPage; p++) {
      const marker = `---PAGE ${p}---`;
      const nextMarker = `---PAGE ${p + 1}---`;
      const startIdx = text.indexOf(marker);

      if (startIdx !== -1) {
        const contentStart = startIdx + marker.length;
        const endIdx = text.indexOf(nextMarker, contentStart);
        const pageText = endIdx !== -1
          ? text.substring(contentStart, endIdx).trim()
          : text.substring(contentStart).trim();
        result.push(pageText);
      }
    }

    // 마커를 못 찾으면 전체 텍스트를 균등 분할
    if (result.length === 0 && text.trim().length > 0) {
      const cleanText = text.replace(/---PAGE \d+---/g, '').trim();
      const chunkSize = Math.ceil(cleanText.length / totalPages);
      for (let i = 0; i < totalPages; i++) {
        result.push(cleanText.substring(i * chunkSize, (i + 1) * chunkSize).trim());
      }
    }

    // 부족한 페이지 빈 텍스트로 채움
    while (result.length < totalPages) {
      result.push('');
    }

    return result;
  }

  _sleep(ms) {
    return new Promise(resolve => setTimeout(resolve, ms));
  }

  /**
   * 페이지별 텍스트 추출
   * @param {PDFDocumentProxy} pdfDoc - pdf.js 문서 객체
   */
  async extractPages(pdfDoc) {
    const pages = [];
    const numPages = pdfDoc.numPages;

    for (let pageNum = 1; pageNum <= numPages; pageNum++) {
      const page = await pdfDoc.getPage(pageNum);
      const textContent = await page.getTextContent();

      // 텍스트 아이템 정렬 (y좌표 기준 → x좌표 기준)
      const items = textContent.items.sort((a, b) => {
        const yDiff = Math.abs(b.transform[5] - a.transform[5]);
        if (yDiff > 5) return b.transform[5] - a.transform[5];
        return a.transform[4] - b.transform[4];
      });

      // 텍스트 아이템에서 폰트 정보 추출
      const textItems = items.map(item => ({
        text: item.str,
        x: item.transform[4],
        y: item.transform[5],
        fontSize: Math.sqrt(item.transform[0] ** 2 + item.transform[1] ** 2),
        fontName: item.fontName || ''
      }));

      const pageText = textItems.map(item => item.text).join(' ').trim();

      pages.push({
        pageNumber: pageNum,
        text: pageText,
        items: textItems
      });
    }

    return pages;
  }

  /**
   * 목차/챕터 자동 감지
   * @param {Array} pages - 페이지 배열
   */
  detectChapters(pages) {
    const chapters = [];
    const chapterPatterns = [
      /^(chapter|chap\.?|ch\.?)\s+(\d+|[ivxlcdm]+)[\.\:\s]/i,
      /^(part|section)\s+(\d+|[ivxlcdm]+)[\.\:\s]/i,
      /^(\d+)\.\s+[A-Z\u3040-\u9FFF\u4E00-\u9FFF]/,
      /^[IVXLCDM]+\.\s+[A-Z]/,
      /^제\s*(\d+)\s*(장|부|절|편)/,
      /^(\d+)\s+(장|부|절|편)/
    ];

    pages.forEach(page => {
      const lines = page.text.split(/[\n\r]+/);
      lines.forEach(line => {
        const trimmedLine = line.trim();
        if (!trimmedLine || trimmedLine.length > 100) return;

        // 챕터 패턴 매칭
        const isChapter = chapterPatterns.some(pattern => pattern.test(trimmedLine));

        // 짧고 대문자인 라인 (제목일 가능성)
        const isShortUppercase = trimmedLine.length < 60 &&
          trimmedLine === trimmedLine.toUpperCase() &&
          trimmedLine.length > 3 &&
          /[A-Z]/.test(trimmedLine);

        // 폰트 크기가 큰 아이템 감지
        const largeFontItems = page.items.filter(item =>
          item.text.trim() === trimmedLine.trim() && item.fontSize > 14
        );

        if (isChapter || isShortUppercase || largeFontItems.length > 0) {
          chapters.push({
            title: trimmedLine,
            pageNumber: page.pageNumber,
            type: isChapter ? 'chapter' : 'heading'
          });
        }
      });
    });

    // 중복 제거 및 정렬
    const uniqueChapters = chapters.filter((chapter, index, self) =>
      index === self.findIndex(c => c.title === chapter.title)
    );

    return uniqueChapters;
  }

  /**
   * 언어 자동 감지 (문자셋 기반)
   * @param {string} text - 샘플 텍스트
   */
  detectLanguage(text) {
    if (!text || text.trim().length < 3) return 'unknown';

    const sample = text.substring(0, 5000);

    // 문자 빈도 분석 (CJK 확장 한자 범위 포함)
    const charCounts = {
      hiragana_katakana: (sample.match(/[\u3040-\u309F\u30A0-\u30FF]/g) || []).length,
      cjk: (sample.match(/[\u2E80-\u2FDF\u3400-\u4DBF\u4E00-\u9FFF\uF900-\uFAFF]/g) || []).length,
      korean: (sample.match(/[\uAC00-\uD7AF\u1100-\u11FF\u3130-\u318F]/g) || []).length,
      arabic: (sample.match(/[\u0600-\u06FF\u0750-\u077F]/g) || []).length,
      cyrillic: (sample.match(/[\u0400-\u04FF]/g) || []).length,
      thai: (sample.match(/[\u0E00-\u0E7F]/g) || []).length,
      devanagari: (sample.match(/[\u0900-\u097F]/g) || []).length,
      latin: (sample.match(/[a-zA-ZÀ-ÿ]/g) || []).length
    };

    const total = Object.values(charCounts).reduce((a, b) => a + b, 0);
    if (total === 0) return 'unknown';

    // CJK 한자 판별 (한문/중국어/일본어 한자 구분)
    const hasCJK = charCounts.cjk > 0;
    const hasHiraganaKatakana = charCounts.hiragana_katakana > 0;
    const hasKorean = charCounts.korean > 0;

    // 1) 일본어: 히라가나/가타카나가 있으면 일본어 (한자 혼용과 무관)
    if (hasHiraganaKatakana && charCounts.hiragana_katakana > 5) return 'japanese';

    // 2) CJK 한자 존재 시 → 한문/중국어로 분류 (번역 대상)
    //    한글이 섞여 있어도 한자가 의미 있는 양이면 chinese
    //    한자 없이 순수 한글만 있을 때만 korean
    if (hasCJK && charCounts.cjk >= 3) {
      // 한글이 한자의 5배 이상이고, 한자가 10개 미만이면 → 한국어 (한자 몇 개 섞인 한국어 문서)
      if (hasKorean && charCounts.korean > charCounts.cjk * 5 && charCounts.cjk < 10) return 'korean';
      return 'chinese';
    }

    // 3) 한글만 있으면 (한자 없음) 한국어
    if (hasKorean && charCounts.korean >= 3) return 'korean';

    // 4) 아랍 문자
    if (charCounts.arabic > 5) return 'arabic';

    // 5) 키릴 문자
    if (charCounts.cyrillic > 5) return 'russian';

    // 6) 태국어
    if (charCounts.thai > 5) return 'thai';

    // 7) 데바나가리 (힌디어)
    if (charCounts.devanagari > 5) return 'hindi';

    // 8) 라틴 문자 기반 언어 구분
    if (charCounts.latin > 5) {
      const germanChars = (sample.match(/[äöüÄÖÜß]/g) || []).length;
      const frenchChars = (sample.match(/[éèêëàâùûçîï]/g) || []).length;
      const spanishChars = (sample.match(/[ñáéíóúü¿¡]/g) || []).length;
      const portugueseChars = (sample.match(/[ãõâêôáéíóúç]/g) || []).length;
      const italianChars = (sample.match(/[àèéìòù]/g) || []).length;
      const turkishChars = (sample.match(/[çğıöşüÇĞİÖŞÜ]/g) || []).length;
      const vietnameseChars = (sample.match(/[ăâđêôơưạảãầẩ]/g) || []).length;
      const latinChars = (sample.match(/[āēīōūăĕ]/g) || []).length;

      if (vietnameseChars > 3) return 'vietnamese';
      if (turkishChars > 3) return 'turkish';
      if (germanChars > frenchChars && germanChars > spanishChars && germanChars > 3) return 'german';
      if (frenchChars > germanChars && frenchChars > spanishChars && frenchChars > 3) return 'french';
      if (spanishChars > germanChars && spanishChars > frenchChars && spanishChars > 3) return 'spanish';
      if (portugueseChars > 3) return 'portuguese';
      if (italianChars > 3) return 'italian';
      if (latinChars > 2) return 'latin';
      return 'english';
    }

    return 'unknown';
  }

  /**
   * 책 구조를 JSON으로 반환
   * @param {Array} pages - 페이지 배열
   * @param {Array} chapters - 챕터 배열
   */
  structureBook(pages, chapters) {
    const bookStructure = {
      title: '',
      language: 'unknown',
      totalPages: pages.length,
      chapters: []
    };

    if (chapters.length === 0) {
      // 챕터가 없으면 전체를 하나의 챕터로
      bookStructure.chapters = [{
        title: '본문',
        pageStart: 1,
        pageEnd: pages.length,
        sections: [{
          title: '전체 내용',
          content: pages.map(p => p.text).join('\n\n')
        }]
      }];
      return bookStructure;
    }

    // 챕터별로 페이지 분류
    for (let i = 0; i < chapters.length; i++) {
      const chapter = chapters[i];
      const nextChapter = chapters[i + 1];

      const chapterPages = pages.filter(page => {
        if (nextChapter) {
          return page.pageNumber >= chapter.pageNumber &&
                 page.pageNumber < nextChapter.pageNumber;
        }
        return page.pageNumber >= chapter.pageNumber;
      });

      const chapterText = chapterPages.map(p => p.text).join('\n\n');

      // 섹션 분리 (간단한 단락 기반)
      const paragraphs = chapterText.split(/\n{2,}/).filter(p => p.trim().length > 50);
      const sections = this._groupParagraphsToSections(paragraphs);

      bookStructure.chapters.push({
        title: chapter.title,
        pageStart: chapter.pageNumber,
        pageEnd: nextChapter ? nextChapter.pageNumber - 1 : pages.length,
        sections
      });
    }

    return bookStructure;
  }

  /**
   * 단락들을 섹션으로 그룹핑
   * @private
   */
  _groupParagraphsToSections(paragraphs) {
    if (paragraphs.length === 0) return [];
    if (paragraphs.length <= 3) {
      return [{ title: '', content: paragraphs.join('\n\n') }];
    }

    // 약 500단어씩 섹션 분리
    const sections = [];
    let currentSection = { title: '', content: '' };
    let wordCount = 0;

    paragraphs.forEach(para => {
      const words = para.split(/\s+/).length;
      currentSection.content += (currentSection.content ? '\n\n' : '') + para;
      wordCount += words;

      if (wordCount >= 500) {
        sections.push({ ...currentSection });
        currentSection = { title: '', content: '' };
        wordCount = 0;
      }
    });

    if (currentSection.content) {
      sections.push(currentSection);
    }

    return sections;
  }
}

// 싱글톤 인스턴스 생성
const pdfParser = new PDFParser();

// 전역 접근 가능하도록 설정
window.pdfParser = pdfParser;

// window.pdfParser로 접근 가능
