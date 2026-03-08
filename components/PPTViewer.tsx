'use client';

import React, { useState } from 'react';
import { Slide } from '@/lib/types';
import { ExternalLink, Upload, Eye } from 'lucide-react';

interface PPTViewerProps {
  slide: Slide;
  originalFile?: File;
}

export function PPTViewer({ slide, originalFile }: PPTViewerProps) {
  const [viewOption, setViewOption] = useState<'canvas' | 'google' | 'office'>('canvas');
  const [googleDriveUrl, setGoogleDriveUrl] = useState('');

  const renderInstructions = () => {
    switch (viewOption) {
      case 'google':
        return (
          <div className="p-4 bg-blue-50 rounded-lg">
            <h4 className="font-semibold text-blue-900 mb-2">Google Slides로 보기</h4>
            <ol className="text-sm text-blue-800 space-y-2">
              <li>1. PPT 파일을 Google Drive에 업로드하세요</li>
              <li>2. Google Slides로 열기</li>
              <li>3. 파일 → 웹에 게시 → 임베드 탭 선택</li>
              <li>4. 아래에 공유 URL을 붙여넣으세요:</li>
            </ol>
            <input
              type="text"
              value={googleDriveUrl}
              onChange={(e) => setGoogleDriveUrl(e.target.value)}
              placeholder="https://docs.google.com/presentation/d/..."
              className="w-full mt-2 p-2 border rounded"
            />
            {googleDriveUrl && (
              <iframe
                src={`${googleDriveUrl}/embed?start=false&loop=false&delayms=3000&slide=id.p${slide.slideNumber}`}
                width="100%"
                height="400"
                className="mt-4 rounded border"
              />
            )}
          </div>
        );

      case 'office':
        return (
          <div className="p-4 bg-green-50 rounded-lg">
            <h4 className="font-semibold text-green-900 mb-2">Office Online으로 보기</h4>
            <ol className="text-sm text-green-800 space-y-2">
              <li>1. PPT 파일을 OneDrive에 업로드하세요</li>
              <li>2. Office Online으로 열기</li>
              <li>3. 공유 → 임베드 선택</li>
              <li>4. 생성된 임베드 코드를 사용하세요</li>
            </ol>
            <a
              href="https://www.office.com/"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center mt-3 px-4 py-2 bg-green-600 text-white rounded hover:bg-green-700"
            >
              <ExternalLink className="w-4 h-4 mr-2" />
              Office Online 열기
            </a>
          </div>
        );

      default:
        return null;
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex gap-2">
        <button
          onClick={() => setViewOption('canvas')}
          className={`px-3 py-1 rounded ${
            viewOption === 'canvas'
              ? 'bg-blue-600 text-white'
              : 'bg-gray-200 text-gray-700 hover:bg-gray-300'
          }`}
        >
          <Eye className="w-4 h-4 inline mr-1" />
          미리보기
        </button>
        <button
          onClick={() => setViewOption('google')}
          className={`px-3 py-1 rounded ${
            viewOption === 'google'
              ? 'bg-blue-600 text-white'
              : 'bg-gray-200 text-gray-700 hover:bg-gray-300'
          }`}
        >
          Google Slides
        </button>
        <button
          onClick={() => setViewOption('office')}
          className={`px-3 py-1 rounded ${
            viewOption === 'office'
              ? 'bg-blue-600 text-white'
              : 'bg-gray-200 text-gray-700 hover:bg-gray-300'
          }`}
        >
          Office Online
        </button>
      </div>

      {renderInstructions()}
    </div>
  );
}