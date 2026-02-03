/**
 * 翻译核心类 - 统一处理语言检测和翻译功能
 * 适配不同版本的 Chrome AI API
 */
class TranslationCore {
  constructor() {
    this.translator = null;
    this.detector = null;
  }

  /**
   * 智能翻译 - 自动检测语言并翻译
   */
  async smartTranslate(text, sourceLanguage, targetLanguage) {
    if (!text || !text.trim()) {
      throw new Error('翻译文本不能为空');
    }

    let actualSourceLanguage = sourceLanguage;

    // 如果源语言是 auto 或未提供，先检测语言
    if (!sourceLanguage || sourceLanguage === 'auto' || sourceLanguage === 'detect') {
      actualSourceLanguage = await this.detectLanguage(text);
    }

    // 归一化语言
    actualSourceLanguage = this.normalizeLanguage(actualSourceLanguage);
    targetLanguage = this.normalizeLanguage(targetLanguage);

    // 检查源语言与目标语言是否相同
    if (actualSourceLanguage === targetLanguage) {
      return {
        result: text,
        sourceLanguage: actualSourceLanguage,
        targetLanguage: targetLanguage
      };
    }

    // 对于长文本进行拆分处理 (CHUNK_SIZE 建议设为 2000 以保证稳定性)
    const CHUNK_SIZE = 2000;
    if (text.length > CHUNK_SIZE) {
      const segments = this.smartSplit(text, CHUNK_SIZE);
      let results = "";
      
      for (const segment of segments) {
        const translated = await this.translate(segment.text, actualSourceLanguage, targetLanguage);
        results += translated + segment.tail;
      }
      
      return {
        result: results,
        sourceLanguage: actualSourceLanguage,
        targetLanguage: targetLanguage
      };
    }

    // 执行翻译
    const translatedText = await this.translate(text, actualSourceLanguage, targetLanguage);

    return {
      result: translatedText,
      sourceLanguage: actualSourceLanguage,
      targetLanguage: targetLanguage
    };
  }

  /**
   * 智能化文本拆分
   */
  smartSplit(text, maxSize) {
    const results = [];
    const paraParts = text.split(/(\n+)/);
    
    let currentChunk = "";
    let currentTail = "";

    for (const part of paraParts) {
      if (!part) continue;

      if (part.startsWith('\n')) {
        if (currentChunk) {
          currentTail += part;
        } else if (results.length > 0) {
          results[results.length - 1].tail += part;
        }
        continue;
      }

      if ((currentChunk.length + currentTail.length + part.length) <= maxSize) {
        currentChunk += currentTail + part;
        currentTail = "";
      } else {
        if (currentChunk) {
          results.push({ text: currentChunk, tail: currentTail });
          currentChunk = "";
          currentTail = "";
        }

        if (part.length > maxSize) {
          const sentParts = part.split(/([。！？\.!\?]+\s*)/);
          for (const sPart of sentParts) {
            if (!sPart) continue;
            if ((currentChunk.length + currentTail.length + sPart.length) <= maxSize) {
              currentChunk += currentTail + sPart;
              currentTail = "";
            } else {
              if (currentChunk) {
                results.push({ text: currentChunk, tail: currentTail });
                currentChunk = "";
                currentTail = "";
              }
              if (sPart.length > maxSize) {
                let temp = sPart;
                while (temp.length > maxSize) {
                  results.push({ text: temp.substring(0, maxSize), tail: "" });
                  temp = temp.substring(maxSize);
                }
                currentChunk = temp;
              } else {
                currentChunk = sPart;
              }
            }
          }
        } else {
          currentChunk = part;
        }
      }
    }

    if (currentChunk) {
      results.push({ text: currentChunk, tail: currentTail });
    }
    return results;
  }

  /**
   * 检测文本语言
   */
  async detectLanguage(text) {
    try {
      let detector = null;
      
      // 适配不同 API 入口
      if ('ai' in self && 'languageDetector' in self.ai) {
        detector = await self.ai.languageDetector.create();
      } else if ('translation' in self && 'createDetector' in self.translation) {
        detector = await self.translation.createDetector();
      } else if ('LanguageDetector' in self) {
        const capabilities = await self.LanguageDetector.availability();
        if (capabilities !== 'no') {
          detector = await self.LanguageDetector.create();
        }
      }

      if (detector) {
        const results = await detector.detect(text);
        if (results && results.length > 0) {
          return results[0].detectedLanguage || 'en';
        }
      }

      return 'en';
    } catch (error) {
      console.warn('语言检测失败:', error.message);
      return 'en';
    }
  }

  /**
   * 翻译文本
   */
  async translate(text, sourceLanguage, targetLanguage) {
    try {
      let translator = null;
      const options = {
        sourceLanguage: sourceLanguage,
        targetLanguage: targetLanguage
      };

      // 适配不同 API 入口
      if ('ai' in self && 'translator' in self.ai) {
        const capabilities = await self.ai.translator.capabilities();
        const status = capabilities.languagePairAvailable(sourceLanguage, targetLanguage);
        if (status === 'no') {
          throw new Error(`不支持的语言对: ${sourceLanguage} -> ${targetLanguage}`);
        }
        translator = await self.ai.translator.create(options);
      } else if ('Translator' in self && 'create' in self.Translator) {
        translator = await self.Translator.create(options);
      } else if ('translation' in self && 'createTranslator' in self.translation) {
        translator = await self.translation.createTranslator(options);
      }

      if (!translator) {
        throw new Error('Chrome Translation API 不可用');
      }

      return await translator.translate(text);
    } catch (error) {
      console.error('翻译内核报错:', error);
      throw error;
    }
  }

  /**
   * 归一化语言代码
   */
  normalizeLanguage(language) {
    if (!language) return '';
    return language.toLowerCase().replace('_', '-').split('-')[0];
  }

  /**
   * 检查 API 是否可用
   */
  isTranslatorAvailable() {
    return ('ai' in self && 'translator' in self.ai) || 
           ('Translator' in self) || 
           ('translation' in self && 'createTranslator' in self.translation);
  }
}

export const translationCore = new TranslationCore();
