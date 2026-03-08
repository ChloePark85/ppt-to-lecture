export interface Slide {
  id: string;
  slideNumber: number;
  title: string;
  content: string;
  notes?: string;
  imageUrl?: string;
  script: string;
}

export interface Presentation {
  id: string;
  name: string;
  slides: Slide[];
  createdAt: Date;
  updatedAt: Date;
}

export interface TTSVoice {
  id: string;
  name: string;
  language: string;
  gender: 'male' | 'female' | 'neutral';
}

export interface GeneratedAudio {
  slideId: string;
  audioUrl: string;
  duration: number;
}