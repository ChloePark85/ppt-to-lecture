#!/usr/bin/env python3
"""
Merge slide images and audio files into a lecture video using ffmpeg.

Usage: python3 merge_video.py <input.json> <output.mp4>

input.json format:
{
  "slides": [
    { "image": "/path/to/slide1.png", "audio": "/path/to/slide1.mp3" },
    ...
  ],
  "ffmpeg": "/path/to/ffmpeg"  (optional)
}
"""

import sys
import os
import json
import subprocess
import tempfile


def get_audio_duration(ffprobe_path, audio_path):
    """Get audio duration in seconds using ffprobe."""
    result = subprocess.run(
        [ffprobe_path, "-v", "quiet", "-show_entries", "format=duration",
         "-of", "default=noprint_wrappers=1:nokey=1", audio_path],
        capture_output=True, text=True
    )
    return float(result.stdout.strip())


def create_slide_video(ffmpeg_path, image_path, audio_path, output_path, duration):
    """Create a video clip from a single slide image and audio."""
    subprocess.run([
        ffmpeg_path, "-y",
        "-loop", "1", "-i", image_path,
        "-i", audio_path,
        "-c:v", "libx264",
        "-preset", "ultrafast",
        "-tune", "stillimage",
        "-c:a", "aac", "-b:a", "128k",
        "-pix_fmt", "yuv420p",
        "-r", "1",
        "-vf", "scale=1920:1080:force_original_aspect_ratio=decrease,pad=1920:1080:(ow-iw)/2:(oh-ih)/2:white",
        "-t", str(duration),
        "-shortest",
        output_path
    ], check=True, capture_output=True)


def merge_videos(ffmpeg_path, video_paths, output_path):
    """Concatenate multiple video clips into one."""
    with tempfile.NamedTemporaryFile(mode='w', suffix='.txt', delete=False) as f:
        for vp in video_paths:
            f.write(f"file '{vp}'\n")
        list_path = f.name

    try:
        subprocess.run([
            ffmpeg_path, "-y",
            "-f", "concat", "-safe", "0",
            "-i", list_path,
            "-c", "copy",
            output_path
        ], check=True, capture_output=True)
    finally:
        os.unlink(list_path)


def main():
    if len(sys.argv) < 3:
        print(json.dumps({"error": "Usage: merge_video.py <input.json> <output.mp4>"}))
        sys.exit(1)

    input_json = sys.argv[1]
    output_path = sys.argv[2]

    with open(input_json) as f:
        data = json.load(f)

    slides = data["slides"]
    ffmpeg_path = data.get("ffmpeg", "ffmpeg")
    ffprobe_path = os.path.join(os.path.dirname(ffmpeg_path), "ffprobe")

    temp_dir = tempfile.mkdtemp(prefix="lecture-video-")
    clip_paths = []

    try:
        for i, slide in enumerate(slides):
            image_path = slide["image"]
            audio_path = slide["audio"]

            if not os.path.exists(image_path) or not os.path.exists(audio_path):
                print(json.dumps({"error": f"Missing file for slide {i+1}"}))
                sys.exit(1)

            duration = get_audio_duration(ffprobe_path, audio_path)
            clip_path = os.path.join(temp_dir, f"clip_{i:03d}.mp4")

            print(f"Creating clip {i+1}/{len(slides)} ({duration:.1f}s)...", file=sys.stderr)
            create_slide_video(ffmpeg_path, image_path, audio_path, clip_path, duration)
            clip_paths.append(clip_path)

        print(f"Merging {len(clip_paths)} clips...", file=sys.stderr)
        merge_videos(ffmpeg_path, clip_paths, output_path)

        # Get final video info
        total_duration = get_audio_duration(ffprobe_path, output_path)
        file_size = os.path.getsize(output_path)

        print(json.dumps({
            "success": True,
            "output": output_path,
            "duration": round(total_duration, 1),
            "fileSize": file_size,
            "slideCount": len(slides),
        }))

    except subprocess.CalledProcessError as e:
        print(json.dumps({
            "error": f"ffmpeg error: {e.stderr.decode() if e.stderr else str(e)}"
        }))
        sys.exit(1)
    finally:
        # Cleanup temp clips
        for cp in clip_paths:
            try:
                os.unlink(cp)
            except Exception:
                pass
        try:
            os.rmdir(temp_dir)
        except Exception:
            pass


if __name__ == "__main__":
    main()
