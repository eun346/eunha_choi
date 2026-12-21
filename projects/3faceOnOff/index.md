---
title: FaceOnOff
category: Computer Vision / CSE 327
description: A real-time webcam app that pixelates every face in view, except the ones the user clicks to keep visible.
outcome: A working Python/OpenCV app with multi-cascade face detection, frame-to-frame stabilization, click-to-exempt faces, six pixelation levels and video recording.
tags: [Computer Vision, Face Detection]
accent: cyan
order: 3
github: https://github.com/eun346/faceOnOff
demo:
draft: false
primaryTags: [Python, OpenCV, Haar cascades]
---

# FaceOnOff

# The problem

Most face-blurring tools are all-or-nothing: either every face is hidden or none is. In a live video, though, some people may be happy to appear while others want privacy.

I wanted a tool where privacy is a choice made in real time. Every detected face is pixelated by default, and the user clicks a face to keep it visible.

# Why I chose this approach

I first looked at the webcam examples from the open-source `face_recognition` library, which is accurate but built for identity recognition. It was too slow for an interface that has to redraw and respond to clicks on every frame.

So I switched to OpenCV's pre-trained Haar cascade detectors. They are less accurate than deep-learning models, but fast enough on a CPU to keep the preview responsive. I then built stabilization and interaction on top to make up for their noisier output.

# What I implemented

I built the application around OpenCV's detectors, all in Python:

- **Multi-cascade detection.** Three cascades (two frontal and one profile) run together. The profile cascade also runs on a mirrored frame to catch faces turned the other way.
- **Box merging and filtering.** Overlapping detections are merged by IoU (intersection over union). Boxes with implausible size or aspect ratio are discarded.
- **Temporal stabilization.** A face must appear in two consecutive updates before it is shown, and is dropped after two misses. This reduces flicker and one-frame false positives.
- **Selective exemption.** Clicking a face toggles whether it stays visible. Exempt faces are followed by box overlap, so a brief detection miss does not suddenly reveal or blur them.
- **Pixelation.** Each face region is downscaled and upscaled again, with six strength levels chosen from on-screen controls.
- **Interface and recording.** All controls are drawn directly on the video frame, with hover highlights (yellow = will be exempted, green = already exempt). Recording saves `.mp4` with an `.avi` fallback. Keyboard shortcuts: `r` record, `c` clear exemptions, `q` quit.

# Challenges and how I addressed them

- **Flickering boxes and false positives.** Haar cascades often miss a face for a frame or detect one that is not there. I added the confirm/miss counters and the size and aspect-ratio filters.
- **Turned heads.** Frontal cascades lose faces in profile. I added the profile cascade and run it on both the original and the mirrored frame, so faces turned either way are covered.
- **Real-time speed.** Running several detectors on every full frame was too slow. Detection now runs on a half-scale grayscale frame every third frame, with cached results reused in between.
- **Keeping exemptions stable.** An exempt face that disappeared for one frame could lose its status. Each exempt target now keeps a short "lost" counter before it is released.

# Results

The result is a working webcam application. It detects and pixelates multiple faces in real time, lets the user exempt individual faces with a click, switches between six pixelation levels and records the processed video.

The source code and README are on GitHub.

# Team and tools

- **My work:** the complete application: detection fusion, merging, stabilization, exemptions, pixelation, UI and recording. Individual project.
- **Reused components:** OpenCV and its pre-trained Haar cascade models. The overall webcam workflow was inspired by the `face_recognition` examples.

# Limitations and future work

- Haar cascades are less accurate than deep-learning detectors and are sensitive to lighting.
- Faces are followed by bounding-box overlap, not by identity. An exemption follows the best-overlapping box, not a recognized person.
- I have not measured frame rate or detection accuracy.

Next, I would try a deep-learning face detector (such as RetinaFace or a YOLO face model) and SORT or Kalman-filter tracking, so exemptions follow the person more reliably.
