'use client';

import React, { useState, useEffect } from 'react';
import { Slide } from '@/lib/types';
import { Save, RefreshCw, Volume2, Loader2 } from 'lucide-react';
import { SlideRenderer } from './SlideRenderer';

interface SlideEditorProps {
  slide: Slide;
  onScriptUpdate: (slideId: string, script: string) => void;
  onGenerateScript: (slide: Slide, previousScript?: string, nextScript?: string) => Promise<string>;
  onPlayTTS: (text: string) => void;
  isPlayingTTS?: boolean;
}

export function SlideEditor({
  slide,
  onScriptUpdate,
  onGenerateScript,
  onPlayTTS,
  isPlayingTTS = false,
}: SlideEditorProps) {
  const [script, setScript] = useState(slide.script);
  const [isGenerating, setIsGenerating] = useState(false);
  const [isSaved, setIsSaved] = useState(true);

  useEffect(() => {
    setScript(slide.script);
    setIsSaved(true);
  }, [slide]);

  const handleScriptChange = (value: string) => {
    setScript(value);
    setIsSaved(false);
  };

  const handleSave = () => {
    onScriptUpdate(slide.id, script);
    setIsSaved(true);
  };

  const handleGenerateScript = async () => {
    setIsGenerating(true);
    try {
      const generatedScript = await onGenerateScript(slide, undefined, undefined);
      setScript(generatedScript);
      setIsSaved(false);
    } catch (error) {
      console.error('Failed to generate script:', error);
    } finally {
      setIsGenerating(false);
    }
  };

  const handlePlayTTS = () => {
    onPlayTTS(script);
  };

  return (
    <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6">
      <div className="mb-4">
        <div className="flex items-center justify-between mb-2">
          <h3 className="text-lg font-semibold text-gray-900">
            슬라이드 {slide.slideNumber}: {slide.title}
          </h3>
          <div className="flex items-center gap-2">
            {!isSaved && (
              <span className="text-xs text-yellow-600 font-medium">수정됨</span>
            )}
          </div>
        </div>

        {/* Slide Preview/Image Section */}
        <div className="mb-4">
          <div className="bg-gray-100 rounded-lg p-2 shadow-inner">
            <SlideRenderer slide={slide} />
          </div>
        </div>
      </div>

      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <label className="text-sm font-medium text-gray-700">스크립트</label>
          <div className="flex gap-2">
            <button
              onClick={handleGenerateScript}
              disabled={isGenerating}
              className="inline-flex items-center px-3 py-1 text-sm font-medium text-blue-600 hover:text-blue-700 disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {isGenerating ? (
                <>
                  <Loader2 className="w-4 h-4 mr-1 animate-spin" />
                  생성중...
                </>
              ) : (
                <>
                  <RefreshCw className="w-4 h-4 mr-1" />
                  스크립트 생성
                </>
              )}
            </button>
            <button
              onClick={handlePlayTTS}
              disabled={!script || script.trim() === ''}
              className={`inline-flex items-center px-3 py-1 text-sm font-medium ${
                isPlayingTTS ? 'text-red-600 hover:text-red-700' : 'text-green-600 hover:text-green-700'
              } disabled:opacity-50 disabled:cursor-not-allowed`}
            >
              {isPlayingTTS ? (
                <>
                  <Loader2 className="w-4 h-4 mr-1 animate-spin" />
                  재생중...
                </>
              ) : (
                <>
                  <Volume2 className="w-4 h-4 mr-1" />
                  미리듣기
                </>
              )}
            </button>
          </div>
        </div>

        <textarea
          value={script}
          onChange={(e) => handleScriptChange(e.target.value)}
          className="w-full h-32 px-3 py-2 text-sm border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500 resize-none"
          placeholder="슬라이드에 대한 설명 스크립트를 입력하세요..."
        />

        <div className="flex justify-end">
          <button
            onClick={handleSave}
            disabled={isSaved}
            className={`
              inline-flex items-center px-4 py-2 text-sm font-medium rounded-md
              ${
                isSaved
                  ? 'bg-gray-100 text-gray-400 cursor-not-allowed'
                  : 'bg-blue-600 text-white hover:bg-blue-700'
              }
            `}
          >
            <Save className="w-4 h-4 mr-1" />
            저장
          </button>
        </div>
      </div>
    </div>
  );
}