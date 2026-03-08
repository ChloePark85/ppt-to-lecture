'use client';

import React from 'react';
import { Slide } from '@/lib/types';

interface SlideRendererProps {
  slide: Slide;
  width?: number;
  height?: number;
}

export function SlideRenderer({ slide, width = 1280, height = 720 }: SlideRendererProps) {
  // If we have a real slide image, use it directly
  if (slide.imageUrl) {
    return (
      <img
        src={slide.imageUrl}
        alt={`Slide ${slide.slideNumber}`}
        className="w-full h-auto rounded border border-gray-300 shadow-md"
        style={{ maxHeight: '400px', objectFit: 'contain', backgroundColor: 'white' }}
      />
    );
  }

  // Fallback: simple text preview when no image available
  return (
    <div
      className="w-full rounded border border-gray-300 shadow-md bg-white flex flex-col items-center justify-center p-8"
      style={{ maxHeight: '400px', aspectRatio: '16/9' }}
    >
      <div className="text-sm text-blue-600 font-bold mb-2">
        {slide.slideNumber}
      </div>
      <h3 className="text-xl font-semibold text-gray-900 mb-4 text-center">
        {slide.title}
      </h3>
      <p className="text-sm text-gray-500 text-center whitespace-pre-line line-clamp-6">
        {slide.content}
      </p>
      <p className="text-xs text-gray-400 mt-4">Slide {slide.slideNumber}</p>
    </div>
  );
}
