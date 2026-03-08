#!/usr/bin/env python3
"""
PPTX to Images converter.
Primary: Uses macOS Keynote via AppleScript for faithful slide rendering.
Fallback: Uses python-pptx + Pillow for text-based rendering.

Usage: python3 pptx_to_images.py <input.pptx> <output_dir>
Output: JSON to stdout with slide image base64 data
"""

import sys
import os
import json
import subprocess
import time
import glob
import base64
import shutil


def convert_with_keynote(pptx_path, output_dir):
    """Convert PPTX to images using macOS Keynote via AppleScript."""
    abs_pptx = os.path.abspath(pptx_path)
    abs_output = os.path.abspath(output_dir)
    os.makedirs(abs_output, exist_ok=True)

    applescript = f'''
tell application "Keynote"
    activate
    open POSIX file "{abs_pptx}"
    delay 5

    -- Wait for document to be ready
    repeat 10 times
        if (count of documents) > 0 then
            exit repeat
        end if
        delay 1
    end repeat

    if (count of documents) > 0 then
        set theDoc to document 1
        export theDoc to POSIX file "{abs_output}" as slide images with properties {{image format:PNG}}
        delay 1
        close theDoc saving no
    end if
end tell
'''

    try:
        result = subprocess.run(
            ["osascript", "-e", applescript],
            capture_output=True, text=True, timeout=60
        )

        if result.returncode != 0:
            return None, f"Keynote AppleScript error: {result.stderr}"

        # Wait a moment for file writes to complete
        time.sleep(1)

        # Find exported PNG files
        png_files = sorted(glob.glob(os.path.join(abs_output, "*.png")))

        if not png_files:
            return None, "Keynote exported no images"

        images = {}
        for i, png_path in enumerate(png_files):
            slide_num = i + 1
            with open(png_path, "rb") as f:
                b64 = base64.b64encode(f.read()).decode("utf-8")
            images[f"slide-{slide_num}"] = f"data:image/png;base64,{b64}"

        return images, None

    except subprocess.TimeoutExpired:
        return None, "Keynote conversion timed out"
    except Exception as e:
        return None, str(e)
    finally:
        # Quit Keynote quietly
        try:
            subprocess.run(
                ["osascript", "-e", 'tell application "Keynote" to quit'],
                capture_output=True, timeout=5
            )
        except Exception:
            pass


def convert_with_libreoffice(pptx_path, output_dir):
    """Convert PPTX to images using LibreOffice headless + pdftoppm/pdf2image."""
    import shutil

    soffice = shutil.which("soffice") or shutil.which("libreoffice")
    if not soffice:
        return None, "LibreOffice not found"

    abs_pptx = os.path.abspath(pptx_path)
    abs_output = os.path.abspath(output_dir)
    os.makedirs(abs_output, exist_ok=True)

    try:
        # Convert PPTX to PDF
        result = subprocess.run(
            [soffice, "--headless", "--norestore", "--convert-to", "pdf",
             "--outdir", abs_output, abs_pptx],
            capture_output=True, text=True, timeout=120,
            env={**os.environ, "HOME": "/tmp/libre_home"},
        )

        pdf_name = os.path.splitext(os.path.basename(abs_pptx))[0] + ".pdf"
        pdf_path = os.path.join(abs_output, pdf_name)

        if not os.path.exists(pdf_path):
            return None, f"PDF not created: {result.stderr}"

        # Convert PDF to images using pdftoppm
        pdftoppm = shutil.which("pdftoppm")
        if pdftoppm:
            subprocess.run(
                [pdftoppm, "-png", "-r", "150", pdf_path,
                 os.path.join(abs_output, "slide")],
                check=True, capture_output=True, timeout=120,
            )
        else:
            return None, "pdftoppm not found"

        # Read generated images
        png_files = sorted(glob.glob(os.path.join(abs_output, "slide-*.png")))
        if not png_files:
            return None, "No images generated from PDF"

        images = {}
        for i, png_path in enumerate(png_files):
            slide_num = i + 1
            with open(png_path, "rb") as f:
                b64 = base64.b64encode(f.read()).decode("utf-8")
            images[f"slide-{slide_num}"] = f"data:image/png;base64,{b64}"

        # Cleanup PDF
        os.unlink(pdf_path)

        return images, None

    except subprocess.TimeoutExpired:
        return None, "LibreOffice conversion timed out"
    except Exception as e:
        return None, str(e)


def convert_with_pillow(pptx_path, output_dir):
    """Fallback: Render slides using python-pptx + Pillow (text only)."""
    from pptx import Presentation
    from pptx.enum.text import PP_ALIGN
    from PIL import Image, ImageDraw, ImageFont
    import io

    TARGET_WIDTH = 1920
    TARGET_HEIGHT = 1080

    def emu_to_px(emu_val, slide_emu, target_px):
        if slide_emu == 0:
            return 0
        return int(emu_val / slide_emu * target_px)

    def get_font(size_pt=18):
        font_paths = [
            "/System/Library/Fonts/AppleSDGothicNeo.ttc",
            "/System/Library/Fonts/Supplemental/Arial.ttf",
            "/System/Library/Fonts/Helvetica.ttc",
            "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf",
        ]
        for fp in font_paths:
            if os.path.exists(fp):
                try:
                    return ImageFont.truetype(fp, size_pt)
                except Exception:
                    continue
        return ImageFont.load_default()

    prs = Presentation(pptx_path)
    sw = prs.slide_width
    sh = prs.slide_height
    os.makedirs(output_dir, exist_ok=True)

    images = {}
    for i, slide in enumerate(prs.slides):
        slide_num = i + 1
        img = Image.new("RGB", (TARGET_WIDTH, TARGET_HEIGHT), (255, 255, 255))
        draw = ImageDraw.Draw(img)

        for shape in slide.shapes:
            left = emu_to_px(shape.left, sw, TARGET_WIDTH)
            top = emu_to_px(shape.top, sh, TARGET_HEIGHT)
            width = emu_to_px(shape.width, sw, TARGET_WIDTH)
            height = emu_to_px(shape.height, sh, TARGET_HEIGHT)

            if shape.shape_type == 13:  # Picture
                try:
                    pic = Image.open(io.BytesIO(shape.image.blob)).convert("RGB")
                    pic = pic.resize((width, height), Image.LANCZOS)
                    img.paste(pic, (left, top))
                except Exception:
                    pass
                continue

            if shape.has_text_frame:
                y_offset = top + 5
                for para in shape.text_frame.paragraphs:
                    if not para.text.strip():
                        y_offset += 10
                        continue
                    font_size = 18
                    for run in para.runs:
                        if run.font.size:
                            font_size = int(run.font.size.pt)
                        break
                    scaled = max(10, min(60, int(font_size * TARGET_WIDTH / 1280)))
                    font = get_font(scaled)
                    text = para.text.strip()
                    if y_offset < top + height - 5:
                        draw.text((left + 5, y_offset), text, fill=(51, 51, 51), font=font)
                    y_offset += scaled + 6

        buf = io.BytesIO()
        img.save(buf, format="PNG")
        b64 = base64.b64encode(buf.getvalue()).decode("utf-8")
        images[f"slide-{slide_num}"] = f"data:image/png;base64,{b64}"

    return images, None


def main():
    if len(sys.argv) < 3:
        print(json.dumps({"error": "Usage: pptx_to_images.py <input.pptx> <output_dir>"}))
        sys.exit(1)

    pptx_path = sys.argv[1]
    output_dir = sys.argv[2]

    if not os.path.exists(pptx_path):
        print(json.dumps({"error": f"File not found: {pptx_path}"}))
        sys.exit(1)

    # Try Keynote first (macOS only, best quality)
    images, error = convert_with_keynote(pptx_path, output_dir)
    method = "keynote"

    # Fallback to LibreOffice (Linux/Docker)
    if images is None:
        print(f"Keynote failed ({error}), trying LibreOffice", file=sys.stderr)
        images, error = convert_with_libreoffice(pptx_path, output_dir)
        method = "libreoffice"

    # Fallback to Pillow rendering
    if images is None:
        print(f"LibreOffice failed ({error}), falling back to Pillow", file=sys.stderr)
        images, error = convert_with_pillow(pptx_path, output_dir)
        method = "pillow-fallback"

    if images is None:
        print(json.dumps({"error": error or "Conversion failed"}))
        sys.exit(1)

    print(json.dumps({
        "images": images,
        "slideCount": len(images),
        "method": method,
    }))


if __name__ == "__main__":
    main()
