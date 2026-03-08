import OpenAI from 'openai';
import { Slide } from './types';

function getOpenAI() {
  return new OpenAI({ apiKey: process.env.OPENAI_API_KEY });
}

export async function generateScriptForSlide(
  slide: Slide,
  presentationContext: string = '',
  totalSlides: number = 0,
  slidePosition: 'first' | 'middle' | 'last' = 'middle',
  previousScript?: string,
  nextScript?: string
): Promise<string> {
  try {
    let positionInstructions = '';

    if (slidePosition === 'first') {
      positionInstructions = `
이것은 프레젠테이션의 첫 번째 슬라이드입니다.
- 청중을 환영하고 주제를 소개하세요
- "안녕하세요" 같은 인사말로 시작하세요
- 전체 ${totalSlides}개 슬라이드 중 첫 번째임을 알려주세요`;
    } else if (slidePosition === 'middle') {
      positionInstructions = `
이것은 프레젠테이션의 ${slide.slideNumber}번째 슬라이드입니다 (전체 ${totalSlides}개 중).
- 이전 내용과 자연스럽게 연결하세요
- "다음으로", "이어서", "그럼 이제" 같은 전환 표현을 사용하세요
- 인사말이나 소개는 하지 마세요`;
    } else if (slidePosition === 'last') {
      positionInstructions = `
이것은 프레젠테이션의 마지막 슬라이드입니다 (전체 ${totalSlides}개 중 ${slide.slideNumber}번째).
- 내용을 요약하거나 결론을 제시하세요
- "마지막으로", "정리하자면" 같은 마무리 표현을 사용하세요
- 감사 인사로 마무리하세요`;
    }

    const prompt = `
You are a professional online course instructor. Generate a natural, engaging script for the following presentation slide.
The script should be suitable for text-to-speech conversion and online lecture video.

Presentation Context: ${presentationContext}
${positionInstructions}

${previousScript ? `Previous slide ended with: "${previousScript.slice(-200)}"` : ''}

Current Slide ${slide.slideNumber}:
Title: ${slide.title}
Content: ${slide.content}
${slide.notes ? `Speaker Notes: ${slide.notes}` : ''}

Please generate a script that:
1. Fits naturally in the flow of the presentation
2. Does NOT repeat greetings if not the first slide
3. Uses natural, conversational Korean language suitable for TTS
4. Is approximately 30-60 seconds when spoken
5. Maintains continuity with previous content

Generate the script in Korean. Remember: ${slidePosition === 'first' ? 'Include greeting' : 'NO greeting or introduction'}
`;

    const response = await getOpenAI().chat.completions.create({
      model: 'gpt-4',
      messages: [
        {
          role: 'system',
          content: 'You are an expert online course instructor who creates engaging lecture scripts.',
        },
        {
          role: 'user',
          content: prompt,
        },
      ],
      temperature: 0.7,
      max_tokens: 500,
    });

    return response.choices[0]?.message?.content || '';
  } catch (error) {
    console.error('Error generating script:', error);
    return `슬라이드 ${slide.slideNumber}번입니다. ${slide.title}. ${slide.content}`;
  }
}

export async function generateScriptsForPresentation(
  slides: Slide[],
  presentationName: string = ''
): Promise<Slide[]> {
  const slidesWithScripts = await Promise.all(
    slides.map(async (slide) => {
      const script = await generateScriptForSlide(slide, presentationName);
      return {
        ...slide,
        script,
      };
    })
  );

  return slidesWithScripts;
}