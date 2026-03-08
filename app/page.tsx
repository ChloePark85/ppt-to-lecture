'use client';

import React, { useState, useEffect } from 'react';
import { FileUploader } from '@/components/FileUploader';
import { PresentationEditor } from '@/components/PresentationEditor';
import { Presentation, Slide } from '@/lib/types';
import { parsePPTX } from '@/lib/ppt-parser';
import { Toaster, toast } from 'sonner';

export default function Home() {
  const [presentation, setPresentation] = useState<Presentation | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [visitors, setVisitors] = useState({ today: 0, total: 0 });

  useEffect(() => {
    fetch('/api/visitors', { method: 'POST' })
      .then(res => res.json())
      .then(data => setVisitors({ today: data.today, total: data.total }))
      .catch(() => {});
  }, []);

  const handleFileUpload = async (file: File) => {
    setIsLoading(true);
    try {
      toast.info('PPT 파일을 처리중입니다...');

      // Parse PPT file
      const slides = await parsePPTX(file);

      // Try to convert PPT to images
      toast.info('슬라이드 이미지를 생성중입니다...');
      try {
        const formData = new FormData();
        formData.append('file', file);

        const imageResponse = await fetch('/api/convert-ppt-to-images', {
          method: 'POST',
          body: formData,
        });

        if (imageResponse.ok) {
          const { images } = await imageResponse.json();

          // Update slides with images
          if (images && Object.keys(images).length > 0) {
            slides.forEach((slide, index) => {
              const slideId = `slide-${index + 1}`;
              if (images[slideId]) {
                slide.imageUrl = images[slideId];
              }
            });
          }
        }
      } catch (imageError) {
        console.log('Could not generate slide images:', imageError);
        // Continue without images
      }

      // Create presentation object
      const newPresentation: Presentation = {
        id: Date.now().toString(),
        name: file.name.replace(/\.(ppt|pptx)$/i, ''),
        slides: slides,
        createdAt: new Date(),
        updatedAt: new Date(),
      };

      setPresentation(newPresentation);
      toast.success('PPT 파일이 성공적으로 업로드되었습니다!');
    } catch (error) {
      console.error('Error processing PPT:', error);
      toast.error('PPT 파일 처리 중 오류가 발생했습니다.');
    } finally {
      setIsLoading(false);
    }
  };

  const handlePresentationUpdate = (updatedPresentation: Presentation) => {
    setPresentation(updatedPresentation);
  };

  return (
    <main className="min-h-screen bg-gradient-to-br from-blue-50 to-indigo-100">
      <Toaster position="top-center" richColors />

      {!presentation ? (
        <div className="container mx-auto px-4 py-16">
          <div className="max-w-2xl mx-auto">
            <div className="text-center mb-12">
              <h1 className="text-4xl font-bold text-gray-900 mb-4">
                PPT to 온라인 강의 변환기
              </h1>
              <p className="text-lg text-gray-600">
                PPT 파일을 업로드하면 자동으로 스크립트를 생성하고 음성으로 변환합니다
              </p>
              <div className="mt-3 inline-flex items-center gap-3 px-4 py-1.5 bg-white/70 rounded-full text-sm text-gray-500">
                <span>오늘 <span className="font-semibold text-blue-600">{visitors.today}</span>명</span>
                <span className="text-gray-300">|</span>
                <span>전체 <span className="font-semibold text-blue-600">{visitors.total}</span>명</span>
              </div>
            </div>

            <div className="bg-white rounded-2xl shadow-xl p-8">
              <FileUploader onFileUpload={handleFileUpload} isLoading={isLoading} />

              <div className="mt-8 grid grid-cols-1 md:grid-cols-3 gap-4">
                <div className="text-center">
                  <div className="w-12 h-12 bg-blue-100 text-blue-600 rounded-full flex items-center justify-center mx-auto mb-2">
                    1
                  </div>
                  <h3 className="font-medium text-gray-900">PPT 업로드</h3>
                  <p className="text-sm text-gray-600 mt-1">
                    .ppt, .pptx 파일 지원
                  </p>
                </div>

                <div className="text-center">
                  <div className="w-12 h-12 bg-blue-100 text-blue-600 rounded-full flex items-center justify-center mx-auto mb-2">
                    2
                  </div>
                  <h3 className="font-medium text-gray-900">스크립트 편집</h3>
                  <p className="text-sm text-gray-600 mt-1">
                    AI 생성 스크립트 수정 가능
                  </p>
                </div>

                <div className="text-center">
                  <div className="w-12 h-12 bg-blue-100 text-blue-600 rounded-full flex items-center justify-center mx-auto mb-2">
                    3
                  </div>
                  <h3 className="font-medium text-gray-900">영상 생성</h3>
                  <p className="text-sm text-gray-600 mt-1">
                    TTS로 음성 강의 생성
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>
      ) : (
        <PresentationEditor
          presentation={presentation}
          onPresentationUpdate={handlePresentationUpdate}
        />
      )}
    </main>
  );
}
