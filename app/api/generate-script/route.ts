import { NextRequest, NextResponse } from 'next/server';
import { generateScriptForSlide } from '@/lib/script-generator';
import { Slide } from '@/lib/types';

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { slide, context, totalSlides, slidePosition, previousScript, nextScript } = body;

    if (!slide) {
      return NextResponse.json(
        { error: 'No slide data provided' },
        { status: 400 }
      );
    }

    const script = await generateScriptForSlide(
      slide as Slide,
      context,
      totalSlides,
      slidePosition,
      previousScript,
      nextScript
    );

    return NextResponse.json({ script });
  } catch (error) {
    console.error('Error generating script:', error);
    return NextResponse.json(
      { error: 'Failed to generate script' },
      { status: 500 }
    );
  }
}