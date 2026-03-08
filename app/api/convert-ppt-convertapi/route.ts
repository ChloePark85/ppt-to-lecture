import { NextRequest, NextResponse } from 'next/server';
import ConvertAPI from 'convertapi';

export async function POST(request: NextRequest) {
  try {
    const formData = await request.formData();
    const file = formData.get('file') as File;

    if (!file) {
      return NextResponse.json({ error: 'No file provided' }, { status: 400 });
    }

    // Check if ConvertAPI key is configured
    const apiKey = process.env.CONVERTAPI_SECRET;
    if (!apiKey) {
      return NextResponse.json({
        error: 'ConvertAPI not configured',
        message: 'Please sign up at https://www.convertapi.com/ and add CONVERTAPI_SECRET to .env.local',
        freeInfo: 'Free tier: 1500 seconds/month'
      }, { status: 500 });
    }

    const convertapi = new ConvertAPI(apiKey);
    const buffer = await file.arrayBuffer();
    const base64 = Buffer.from(buffer).toString('base64');

    try {
      // Convert PPT to PDF first
      const pdfResult = await convertapi.convert('pdf', {
        File: base64,
      }, 'pptx');

      // Then convert PDF to images
      const imagesResult = await convertapi.convert('jpg', {
        File: pdfResult.file.url,
        ImageResolution: '300',
        ColorSpace: 'RGB',
        JpgQuality: '95'
      }, 'pdf');

      // Extract images from result
      const images: Record<string, string> = {};

      for (let i = 0; i < imagesResult.files.length; i++) {
        const imageFile = imagesResult.files[i];
        const imageResponse = await fetch(imageFile.url);
        const imageBuffer = await imageResponse.arrayBuffer();
        const imageBase64 = Buffer.from(imageBuffer).toString('base64');
        images[`slide_${i + 1}`] = `data:image/jpeg;base64,${imageBase64}`;
      }

      return NextResponse.json({
        images,
        slideCount: imagesResult.files.length
      });

    } catch (conversionError: any) {
      console.error('ConvertAPI conversion error:', conversionError);
      return NextResponse.json({
        error: 'Conversion failed',
        details: conversionError.message,
        helpUrl: 'https://www.convertapi.com/doc/pptx-to-jpg'
      }, { status: 500 });
    }

  } catch (error) {
    console.error('Error in ConvertAPI conversion:', error);
    return NextResponse.json(
      { error: 'Failed to convert PPT' },
      { status: 500 }
    );
  }
}