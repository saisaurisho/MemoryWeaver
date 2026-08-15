import cv2
import os

video_path = "video1.mp4"   # Change this to your video path
output_folder = "frames"

os.makedirs(output_folder, exist_ok=True)

video = cv2.VideoCapture(video_path)

if not video.isOpened():
    print("❌ Could not open video!")
    exit()

frame_no = 0
saved = 0

while True:
    ret, frame = video.read()

    if not ret:
        break

    if frame_no % 60 == 0:      # Save every 60th frame
        filename = os.path.join(output_folder, f"frame_{saved}.jpg")
        cv2.imwrite(filename, frame)
        print(f"✅ Saved {filename}")
        saved += 1

    frame_no += 1

video.release()

print(f"\n🎉 Finished! Saved {saved} frames.")