import { Slide } from './types';

export async function parsePPTX(file: File): Promise<Slide[]> {
  const formData = new FormData();
  formData.append('file', file);

  const response = await fetch('/api/parse-ppt', {
    method: 'POST',
    body: formData,
  });

  if (!response.ok) {
    throw new Error('Failed to parse PPT file');
  }

  const data = await response.json();

  // Store images if any (for future use)
  if (data.images) {
    // Could store in state or context for image display
    console.log('Slide images:', data.images);
  }

  return data.slides;
}

export function extractTextFromSlide(slideData: any): string {
  let text = '';

  if (slideData.title) {
    text += slideData.title + '\n';
  }

  if (slideData.content && Array.isArray(slideData.content)) {
    slideData.content.forEach((item: any) => {
      if (typeof item === 'string') {
        text += item + '\n';
      } else if (item.text) {
        text += item.text + '\n';
      }
    });
  }

  return text.trim();
}