'use client';

import React, { useState, useEffect } from 'react';
import { Presentation, Slide } from '@/lib/types';
import { SlideEditor } from './SlideEditor';
import { ChevronLeft, ChevronRight, Download, Play, Loader2, X, Settings } from 'lucide-react';

interface TTSConfig {
  provider: 'openai' | 'elevenlabs';
  openaiVoice: string;
  elevenlabsApiKey: string;
  elevenlabsVoiceId: string;
}

const DEFAULT_TTS_CONFIG: TTSConfig = {
  provider: 'openai',
  openaiVoice: 'nova',
  elevenlabsApiKey: '',
  elevenlabsVoiceId: '',
};

interface PresentationEditorProps {
  presentation: Presentation;
  onPresentationUpdate: (presentation: Presentation) => void;
}

export function PresentationEditor({
  presentation,
  onPresentationUpdate,
}: PresentationEditorProps) {
  const [currentSlideIndex, setCurrentSlideIndex] = useState(0);
  const [isGeneratingScripts, setIsGeneratingScripts] = useState(false);
  const [scriptGenerationProgress, setScriptGenerationProgress] = useState({ current: 0, total: 0 });
  const [shouldCancelGeneration, setShouldCancelGeneration] = useState(false);
  const [isPlayingTTS, setIsPlayingTTS] = useState(false);
  const [currentAudio, setCurrentAudio] = useState<HTMLAudioElement | null>(null);

  // Video generation
  const [isGeneratingVideo, setIsGeneratingVideo] = useState(false);
  const [videoProgress, setVideoProgress] = useState({ step: '', current: 0, total: 0 });
  const [videoUrl, setVideoUrl] = useState<string | null>(null);

  // TTS settings
  const [showSettings, setShowSettings] = useState(false);
  const [ttsConfig, setTtsConfig] = useState<TTSConfig>(DEFAULT_TTS_CONFIG);
  const [elVoices, setElVoices] = useState<{ id: string; name: string }[]>([]);

  // Load TTS config from localStorage
  useEffect(() => {
    const saved = localStorage.getItem('ttsConfig');
    if (saved) {
      try {
        setTtsConfig({ ...DEFAULT_TTS_CONFIG, ...JSON.parse(saved) });
      } catch { /* ignore */ }
    }
  }, []);

  const saveTtsConfig = (config: TTSConfig) => {
    setTtsConfig(config);
    localStorage.setItem('ttsConfig', JSON.stringify(config));
  };

  // Load ElevenLabs voices when API key changes
  const loadElVoices = async (apiKey: string) => {
    if (!apiKey) { setElVoices([]); return; }
    try {
      const res = await fetch(`/api/tts?elevenlabsApiKey=${encodeURIComponent(apiKey)}`);
      const data = await res.json();
      setElVoices(
        data.voices
          .filter((v: any) => v.provider === 'elevenlabs')
          .map((v: any) => ({ id: v.id, name: v.name.replace('ElevenLabs - ', '') }))
      );
    } catch { setElVoices([]); }
  };

  const currentSlide = presentation.slides[currentSlideIndex];

  // Build TTS request body based on config
  const buildTTSBody = (text: string) => {
    if (ttsConfig.provider === 'elevenlabs' && ttsConfig.elevenlabsApiKey) {
      return {
        text,
        elevenlabsApiKey: ttsConfig.elevenlabsApiKey,
        elevenlabsVoiceId: ttsConfig.elevenlabsVoiceId || undefined,
      };
    }
    return { text, voice: ttsConfig.openaiVoice };
  };

  const handleScriptUpdate = (slideId: string, script: string) => {
    const updatedSlides = presentation.slides.map((slide) =>
      slide.id === slideId ? { ...slide, script } : slide
    );
    onPresentationUpdate({
      ...presentation,
      slides: updatedSlides,
      updatedAt: new Date(),
    });
  };

  const handleGenerateScript = async (slide: Slide, previousScript?: string, nextScript?: string): Promise<string> => {
    try {
      const slidePosition = slide.slideNumber === 1 ? 'first' :
                           slide.slideNumber === presentation.slides.length ? 'last' : 'middle';

      const response = await fetch('/api/generate-script', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          slide,
          context: presentation.name,
          totalSlides: presentation.slides.length,
          slidePosition,
          previousScript,
          nextScript,
        }),
      });

      if (!response.ok) throw new Error('Failed to generate script');
      const data = await response.json();
      return data.script;
    } catch (error) {
      console.error('Error generating script:', error);
      return '';
    }
  };

  const handlePlayTTS = async (text: string) => {
    if (!text) return;

    if (currentAudio) {
      currentAudio.pause();
      currentAudio.remove();
      setCurrentAudio(null);
      setIsPlayingTTS(false);
      return;
    }

    setIsPlayingTTS(true);
    try {
      const response = await fetch('/api/tts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(buildTTSBody(text)),
      });

      if (!response.ok) throw new Error('TTS generation failed');

      const audioBlob = await response.blob();
      const audioUrl = URL.createObjectURL(audioBlob);
      const audio = new Audio(audioUrl);

      audio.onended = () => {
        URL.revokeObjectURL(audioUrl);
        setCurrentAudio(null);
        setIsPlayingTTS(false);
      };

      setCurrentAudio(audio);
      await audio.play();
    } catch (error) {
      console.error('TTS error:', error);
      alert('음성 생성에 실패했습니다.');
      setIsPlayingTTS(false);
    }
  };

  const handleGenerateAllScripts = async () => {
    setIsGeneratingScripts(true);
    setShouldCancelGeneration(false);
    const updatedSlides = [...presentation.slides];
    let scriptsGenerated = 0;
    const slidesToGenerate = updatedSlides.filter(s => !s.script || s.script.trim() === '');

    setScriptGenerationProgress({ current: 0, total: slidesToGenerate.length });

    for (let i = 0; i < updatedSlides.length; i++) {
      if (shouldCancelGeneration) break;

      const slide = updatedSlides[i];
      if (!slide.script || slide.script.trim() === '') {
        try {
          setScriptGenerationProgress({ current: scriptsGenerated + 1, total: slidesToGenerate.length });

          const previousScript = i > 0 ? updatedSlides[i - 1].script : undefined;
          const nextScript = i < updatedSlides.length - 1 ? updatedSlides[i + 1].script : undefined;

          const script = await handleGenerateScript(slide, previousScript, nextScript);
          updatedSlides[i] = { ...slide, script };
          scriptsGenerated++;

          onPresentationUpdate({
            ...presentation,
            slides: updatedSlides,
            updatedAt: new Date(),
          });

          if (i < updatedSlides.length - 1) {
            await new Promise(resolve => setTimeout(resolve, 1000));
          }
        } catch (error) {
          console.error(`Failed to generate script for slide ${slide.slideNumber}:`, error);
        }
      }
    }

    setIsGeneratingScripts(false);
    setShouldCancelGeneration(false);
    setScriptGenerationProgress({ current: 0, total: 0 });

    if (shouldCancelGeneration) {
      alert(`스크립트 생성이 취소되었습니다. ${scriptsGenerated}개 완료.`);
    } else if (scriptsGenerated > 0) {
      alert(`${scriptsGenerated}개 슬라이드의 스크립트가 생성되었습니다.`);
    } else {
      alert('모든 슬라이드에 이미 스크립트가 있습니다.');
    }
  };

  const handleGenerateVideo = async () => {
    const slidesWithoutScripts = presentation.slides.filter(
      slide => !slide.script || slide.script.trim() === ''
    );

    if (slidesWithoutScripts.length > 0) {
      alert(`스크립트가 없는 슬라이드: ${slidesWithoutScripts.map(s => s.slideNumber).join(', ')}`);
      return;
    }

    setIsGeneratingVideo(true);
    setVideoUrl(null);

    try {
      const total = presentation.slides.length;
      const audioBlobs: Blob[] = [];

      // Step 1: Generate TTS for each slide (with progress)
      for (let i = 0; i < total; i++) {
        setVideoProgress({ step: '음성 생성', current: i + 1, total });

        const response = await fetch('/api/tts', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(buildTTSBody(presentation.slides[i].script)),
        });

        if (!response.ok) {
          const err = await response.json().catch(() => ({ error: 'Unknown error' }));
          throw new Error(`슬라이드 ${i + 1} 음성 생성 실패: ${err.error}`);
        }

        audioBlobs.push(await response.blob());
      }

      // Step 2: Send images + audio to merge endpoint
      setVideoProgress({ step: '영상 합성', current: 0, total: 0 });

      const formData = new FormData();
      formData.append('slideCount', total.toString());

      for (let i = 0; i < total; i++) {
        const slide = presentation.slides[i];

        // Convert image data URL to blob
        if (slide.imageUrl) {
          const imgRes = await fetch(slide.imageUrl);
          const imgBlob = await imgRes.blob();
          formData.append(`image_${i}`, imgBlob, `slide_${i}.png`);
        } else {
          // Create a blank white image as fallback
          const canvas = document.createElement('canvas');
          canvas.width = 1920;
          canvas.height = 1080;
          const ctx = canvas.getContext('2d')!;
          ctx.fillStyle = 'white';
          ctx.fillRect(0, 0, 1920, 1080);
          const blob = await new Promise<Blob>((resolve) =>
            canvas.toBlob((b) => resolve(b!), 'image/png')
          );
          formData.append(`image_${i}`, blob, `slide_${i}.png`);
        }

        formData.append(`audio_${i}`, audioBlobs[i], `slide_${i}.mp3`);
      }

      const mergeRes = await fetch('/api/merge-video', {
        method: 'POST',
        body: formData,
      });

      const data = await mergeRes.json();

      if (!mergeRes.ok) {
        throw new Error(data.error || 'Video merge failed');
      }

      setVideoUrl(data.videoUrl);
      setVideoProgress({ step: '', current: 0, total: 0 });
      alert(
        `영상 생성 완료!\n길이: ${Math.round(data.duration)}초\n크기: ${(data.fileSize / 1024 / 1024).toFixed(1)}MB`
      );

    } catch (error) {
      console.error('Error generating video:', error);
      alert(`영상 생성 실패: ${error instanceof Error ? error.message : '알 수 없는 오류'}`);
    } finally {
      setIsGeneratingVideo(false);
      setVideoProgress({ step: '', current: 0, total: 0 });
    }
  };

  return (
    <div className="min-h-screen bg-gray-50">
      <div className="max-w-6xl mx-auto p-6">
        <div className="mb-6 flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-bold text-gray-900">{presentation.name}</h1>
            <p className="text-sm text-gray-600 mt-1">
              총 {presentation.slides.length}개 슬라이드
              {ttsConfig.provider === 'elevenlabs' && ttsConfig.elevenlabsApiKey
                ? ' · ElevenLabs 음성'
                : ' · OpenAI 음성'}
            </p>
          </div>
          <button
            onClick={() => setShowSettings(!showSettings)}
            className="inline-flex items-center px-3 py-2 text-sm text-gray-600 hover:text-gray-900 border border-gray-300 rounded-md hover:bg-gray-50"
          >
            <Settings className="w-4 h-4 mr-1" />
            음성 설정
          </button>
        </div>

        {/* Settings Panel */}
        {showSettings && (
          <div className="mb-6 bg-white rounded-lg shadow-sm border border-gray-200 p-6">
            <h3 className="font-semibold text-gray-900 mb-4">TTS 음성 설정</h3>

            <div className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">음성 엔진</label>
                <select
                  value={ttsConfig.provider}
                  onChange={(e) => saveTtsConfig({ ...ttsConfig, provider: e.target.value as 'openai' | 'elevenlabs' })}
                  className="w-full px-3 py-2 border border-gray-300 rounded-md text-sm"
                >
                  <option value="openai">OpenAI TTS (기본)</option>
                  <option value="elevenlabs">ElevenLabs (커스텀 음성)</option>
                </select>
              </div>

              {ttsConfig.provider === 'openai' && (
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">OpenAI 음성</label>
                  <select
                    value={ttsConfig.openaiVoice}
                    onChange={(e) => saveTtsConfig({ ...ttsConfig, openaiVoice: e.target.value })}
                    className="w-full px-3 py-2 border border-gray-300 rounded-md text-sm"
                  >
                    {['alloy', 'ash', 'ballad', 'coral', 'echo', 'fable', 'nova', 'onyx', 'sage', 'shimmer'].map(v => (
                      <option key={v} value={v}>{v}</option>
                    ))}
                  </select>
                </div>
              )}

              {ttsConfig.provider === 'elevenlabs' && (
                <>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">ElevenLabs API Key</label>
                    <div className="flex gap-2">
                      <input
                        type="password"
                        value={ttsConfig.elevenlabsApiKey}
                        onChange={(e) => saveTtsConfig({ ...ttsConfig, elevenlabsApiKey: e.target.value })}
                        placeholder="sk_..."
                        className="flex-1 px-3 py-2 border border-gray-300 rounded-md text-sm"
                      />
                      <button
                        onClick={() => loadElVoices(ttsConfig.elevenlabsApiKey)}
                        className="px-3 py-2 bg-blue-600 text-white text-sm rounded-md hover:bg-blue-700"
                      >
                        음성 불러오기
                      </button>
                    </div>
                    <p className="text-xs text-gray-500 mt-1">API Key는 브라우저에만 저장됩니다 (서버 미저장)</p>
                  </div>

                  {elVoices.length > 0 && (
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1">ElevenLabs 음성</label>
                      <select
                        value={ttsConfig.elevenlabsVoiceId}
                        onChange={(e) => saveTtsConfig({ ...ttsConfig, elevenlabsVoiceId: e.target.value })}
                        className="w-full px-3 py-2 border border-gray-300 rounded-md text-sm"
                      >
                        <option value="">기본 음성</option>
                        {elVoices.map(v => (
                          <option key={v.id} value={v.id}>{v.name}</option>
                        ))}
                      </select>
                    </div>
                  )}
                </>
              )}
            </div>

            <button
              onClick={() => setShowSettings(false)}
              className="mt-4 px-4 py-2 text-sm text-gray-600 border border-gray-300 rounded-md hover:bg-gray-50"
            >
              닫기
            </button>
          </div>
        )}

        <div className="mb-6 flex flex-wrap gap-4 items-center">
          {!isGeneratingScripts ? (
            <button
              onClick={handleGenerateAllScripts}
              className="inline-flex items-center px-4 py-2 bg-blue-600 text-white rounded-md hover:bg-blue-700"
            >
              <Play className="w-4 h-4 mr-2" />
              모든 스크립트 생성
            </button>
          ) : (
            <>
              <button disabled className="inline-flex items-center px-4 py-2 bg-gray-400 text-white rounded-md cursor-not-allowed">
                <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                생성 중... ({scriptGenerationProgress.current}/{scriptGenerationProgress.total})
              </button>
              <button
                onClick={() => setShouldCancelGeneration(true)}
                className="inline-flex items-center px-4 py-2 bg-red-600 text-white rounded-md hover:bg-red-700"
              >
                <X className="w-4 h-4 mr-2" />
                취소
              </button>
            </>
          )}

          <button
            onClick={handleGenerateVideo}
            disabled={isGeneratingVideo}
            className={`inline-flex items-center px-4 py-2 text-white rounded-md ${
              isGeneratingVideo ? 'bg-gray-400 cursor-not-allowed' : 'bg-green-600 hover:bg-green-700'
            }`}
          >
            {isGeneratingVideo ? (
              <>
                <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                {videoProgress.step === '음성 생성'
                  ? `음성 생성 ${videoProgress.current}/${videoProgress.total}`
                  : '영상 합성중...'}
              </>
            ) : (
              <>
                <Download className="w-4 h-4 mr-2" />
                강의 영상 생성
              </>
            )}
          </button>

          {videoUrl && (
            <a
              href={videoUrl}
              download
              className="inline-flex items-center px-4 py-2 bg-purple-600 text-white rounded-md hover:bg-purple-700"
            >
              <Download className="w-4 h-4 mr-2" />
              영상 다운로드
            </a>
          )}
        </div>

        <div className="grid grid-cols-12 gap-6">
          <div className="col-span-3">
            <div className="bg-white rounded-lg shadow-sm border border-gray-200">
              <div className="p-4 border-b border-gray-200">
                <h3 className="font-medium text-gray-900">슬라이드 목록</h3>
              </div>
              <div className="max-h-96 overflow-y-auto">
                {presentation.slides.map((slide, index) => (
                  <button
                    key={slide.id}
                    onClick={() => setCurrentSlideIndex(index)}
                    className={`
                      w-full text-left px-4 py-3 border-b border-gray-100
                      hover:bg-gray-50 transition-colors
                      ${index === currentSlideIndex ? 'bg-blue-50 border-l-4 border-l-blue-500' : ''}
                    `}
                  >
                    <div className="text-sm font-medium text-gray-900">
                      {slide.slideNumber}. {slide.title}
                    </div>
                    {slide.script && (
                      <div className="text-xs text-green-600 mt-1">✓ 스크립트 있음</div>
                    )}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="col-span-9">
            {currentSlide && (
              <>
                <SlideEditor
                  slide={currentSlide}
                  onScriptUpdate={handleScriptUpdate}
                  onGenerateScript={handleGenerateScript}
                  onPlayTTS={handlePlayTTS}
                  isPlayingTTS={isPlayingTTS}
                />

                <div className="flex justify-between mt-6">
                  <button
                    onClick={() => setCurrentSlideIndex(Math.max(0, currentSlideIndex - 1))}
                    disabled={currentSlideIndex === 0}
                    className={`inline-flex items-center px-4 py-2 rounded-md ${
                      currentSlideIndex === 0
                        ? 'bg-gray-100 text-gray-400 cursor-not-allowed'
                        : 'bg-white text-gray-700 border border-gray-300 hover:bg-gray-50'
                    }`}
                  >
                    <ChevronLeft className="w-4 h-4 mr-1" />
                    이전 슬라이드
                  </button>

                  <div className="text-sm text-gray-600">
                    {currentSlideIndex + 1} / {presentation.slides.length}
                  </div>

                  <button
                    onClick={() => setCurrentSlideIndex(Math.min(presentation.slides.length - 1, currentSlideIndex + 1))}
                    disabled={currentSlideIndex === presentation.slides.length - 1}
                    className={`inline-flex items-center px-4 py-2 rounded-md ${
                      currentSlideIndex === presentation.slides.length - 1
                        ? 'bg-gray-100 text-gray-400 cursor-not-allowed'
                        : 'bg-white text-gray-700 border border-gray-300 hover:bg-gray-50'
                    }`}
                  >
                    다음 슬라이드
                    <ChevronRight className="w-4 h-4 ml-1" />
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
