export interface TTSOptions {
  text: string;
  voice?: string;
  rate?: number;
  pitch?: number;
  volume?: number;
}

export class BrowserTTSService {
  private synth: SpeechSynthesis;
  private voices: SpeechSynthesisVoice[] = [];

  constructor() {
    if (typeof window !== 'undefined') {
      this.synth = window.speechSynthesis;
      this.loadVoices();
    } else {
      throw new Error('Browser TTS is not available');
    }
  }

  private loadVoices() {
    this.voices = this.synth.getVoices();

    if (this.voices.length === 0) {
      // Voices might not be loaded yet
      this.synth.addEventListener('voiceschanged', () => {
        this.voices = this.synth.getVoices();
      });
    }
  }

  public getVoices(): SpeechSynthesisVoice[] {
    return this.voices;
  }

  public getKoreanVoices(): SpeechSynthesisVoice[] {
    return this.voices.filter(voice =>
      voice.lang.startsWith('ko') || voice.lang === 'ko-KR'
    );
  }

  public speak(options: TTSOptions): Promise<void> {
    return new Promise((resolve, reject) => {
      const utterance = new SpeechSynthesisUtterance(options.text);

      // Set Korean voice by default
      const koreanVoices = this.getKoreanVoices();
      if (koreanVoices.length > 0) {
        utterance.voice = koreanVoices[0];
      }

      utterance.rate = options.rate || 1.0;
      utterance.pitch = options.pitch || 1.0;
      utterance.volume = options.volume || 1.0;

      utterance.onend = () => resolve();
      utterance.onerror = (error) => reject(error);

      this.synth.speak(utterance);
    });
  }

  public pause() {
    this.synth.pause();
  }

  public resume() {
    this.synth.resume();
  }

  public cancel() {
    this.synth.cancel();
  }

  public async generateAudioBlob(text: string): Promise<Blob> {
    // For browser TTS, we can't directly get an audio file
    // This would require using a server-side TTS service
    // For now, we'll return a placeholder
    const audioContext = new AudioContext();
    const buffer = audioContext.createBuffer(1, 44100 * 2, 44100);

    return new Promise((resolve) => {
      // Create a simple audio blob placeholder
      const arrayBuffer = new ArrayBuffer(44100 * 2 * 2);
      const blob = new Blob([arrayBuffer], { type: 'audio/wav' });
      resolve(blob);
    });
  }
}