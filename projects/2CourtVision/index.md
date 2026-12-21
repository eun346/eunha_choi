---
title: CourtVision
category: Computer Vision / CSE 327
description: A two-person basketball video-analysis pipeline. I built the jersey-number recognition that identifies which player took each shot.
outcome: Annotated shot outcomes with jersey numbers and distances, plus a 2D made/missed shot map, across multiple game clips.
tags: [Computer Vision, OpenCV, YOLO, Object Tracking]
accent: cyan
order: 2
image: ./CSE327_ChoiVyas.png
github:
demo:
draft: false
preview: ./thumb.webp
imageAlt: Basketball game frame annotated with player, referee and ball detection boxes and jersey-number regions.
primaryTags: [OpenCV, Supervision, OCR, YOLO]
---

# CourtVision

# The problem

Reviewing jump shots after a game is harder than it sounds. Broadcast framing is inconsistent, fast movement causes motion blur, and a detector can say *a* player shot the ball without saying *which* player.

For our CSE 327 (Computer Vision) project, Vedant P. Vyas and I built CourtVision. It takes short game clips, finds each jump shot, decides whether it was made or missed, and links the shot to the shooter's jersey number. The results are plotted on a 2D court map.

# Our approach

We did not train a pipeline from scratch. We started from Roboflow's open-source basketball make-or-miss notebook and adapted it. Detection uses a Roboflow-hosted YOLO26 model trained on a basketball dataset (464 annotated images, 12 classes). That let us spend our time on the parts the notebook did not cover well, especially reliable player identification.

The pipeline runs in four stages:

1. **Detect.** A frame generator feeds the model, which finds players, referees, the ball, jersey-number regions and shot actions.
2. **Track and identify.** ByteTrack assigns IDs that persist across frames, and EasyOCR reads jersey numbers.
3. **Track shot events.** A state machine follows each shot from start to made or missed and records the result with the shooter's number.
4. **Store and visualize.** Results are drawn on the frames and plotted on a custom court map.

# What I implemented

My part was **jersey-number detection and player identification**:

- Running OCR on the jersey-number region inside the jump-shot detection.
- A **confidence-voting** step. It collects number readings across frames and assigns the most consistent one to a tracked player, instead of trusting any single frame.
- A **memory** of past votes for each tracked ID, so a player keeps their number even when it is unreadable in later frames.
- Linking the final jersey number to the shot event, so each made or missed shot is tied to the player who took it.

# Challenges and how I addressed them

- **Unreliable single-frame OCR.** Jersey numbers are small, often turned away from the camera and blurred during a shot, so one frame's reading is often wrong. The voting system and per-ID memory solved this by deciding on a number from many frames.
- **Motion blur and fast actions.** Detection errors were most common during fast player movement and quick shots. This is still an open problem.
- **Low-resolution footage.** Small details such as jersey numbers and the ball were hard to detect in low-quality video. This is also still open.
- **New leagues and broadcasts.** The original model did not transfer well to foreign-league footage, which led us to develop a new model. The two models differ in how consistently they detect.

# Results

We processed clips from Celtics vs. Knicks, Rockets vs. Wolves and France vs. USA (Olympics), each under 10 seconds. The pipeline produced:

- annotated frames showing the shot outcome and shot distance
- detection boxes for players, referees, the ball, the rim and shot events
- jersey-number regions linked to tracked players
- a 2D court map of made and missed shots

![Four result panels: annotated shot outcome, shot and object detection boxes, jersey-number detection, and a 2D made/missed shot map](./fig-results.webp "Results: annotated shot outcome, shot and object detection, jersey-number detection, and the 2D made/missed shot map.")

# Team and tools

- **My work:** jersey-number recognition, confidence voting, ID memory and linking numbers to shot events.
- **Shared with Vedant P. Vyas:** the overall pipeline, shot-event tracking, court mapping, multi-clip processing and the poster.
- **Open-source components:** Roboflow's basketball make-or-miss notebook and its YOLO26 detection model, ByteTrack, EasyOCR, Supervision and OpenCV.

# Limitations and future work

- These are qualitative results. We did not measure detection or identification accuracy.
- Motion blur and low resolution still cause missed or wrong detections.
- Detection consistency varies between leagues and broadcast styles.

Next, I would measure jersey-identification accuracy on labeled clips and test across more leagues and broadcast styles (high school, NBA, Olympic). The poster also proposes individual player shooting profiles and a quarter-long shot timeline, which are not built yet.
