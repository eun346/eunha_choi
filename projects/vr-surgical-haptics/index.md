---
title: VR Surgical Simulation with Haptic Feedback
category: XR / Haptics / HCI
description: I connected tracked hand contact in a VR surgical simulation to vibration on a TactGlove DK2.
outcome: An initial prototype with right-hand tracking and Unity mesh overlap-triggered vibration. SOFA tissue deformation remains in testing.
tags: [XR, Haptics, HCI, Unity, SOFA, OpenXR]
primaryTags: [Unity, SOFA, TactGlove DK2]
accent: cyan
order: 0
image: ./tracked-hand.webp
preview: ./thumb.webp
imageAlt: A tracked right hand interacting with a virtual liver in SofaUnityXR.
draft: false
github:
demo:
---

# VR Surgical Simulation with Haptic Feedback

## 01 Problem

Seeing a virtual organ does not tell me when my fingers touch it. I wanted to add a tactile cue to a VR surgical simulation.

## 02 Approach

I used SofaUnityXR as the simulation environment, implemented right-hand tracking, and connected Unity mesh overlap detection to a TactGlove DK2.

## 03 Result

I built an initial prototype with tracked finger movement and contact-triggered vibration. Tissue deformation and SOFA contact mapping are still in testing.

## Research Overview

At SMM Lab, I am developing the VR simulation side of a wearable haptics research project. I started with hand tracking and vibration feedback as a foundation for studying palpation and grasping. Thermal feedback is a longer-term goal.

I reviewed 14 wearable haptics papers, comparing actuation methods, feedback types, wear locations, demonstrations, and experimental results. That review helped me identify relevant approaches before choosing a simulation environment.

I selected open-source SofaUnityXR by InfinyTech3D (opens in a new tab) and its Demo-02 LiverInteraction scene. The existing framework connects SOFA simulation with Unity and provides the liver model, demo environment, and simulation tools.

The starting environment, extracted from my November 9 presentation, slide 4. Original simulation: InfinyTech3D.

## My Contribution

- I reviewed the 14 papers and selected SofaUnityXR for the initial surgical interaction tests.

- I set up the environment in Unity and tested it with the XR Device Simulator and Meta Quest 2.

- I implemented right-hand tracking through Air Link and OpenXR, including testing while wearing the DK2.

- I integrated the bHaptics SDK and developed contact-triggered vibration using Unity mesh overlap detection.

- I troubleshot the headset-to-glove connection and moved the DK2 connection directly to the PC over Bluetooth.

I built on the existing SofaUnityXR framework; I did not develop its simulation engine or liver model. My work focuses on the tracking, glove integration, and contact-to-vibration connection.

## System Architecture

Unity and SOFA run on the PC. Meta Quest 2 provides the VR view and hand tracking through Air Link. The DK2 connects separately to the PC through Bluetooth and bHaptics Player.

PC · Simulation and haptic control

Unity + SofaUnityXR + SOFATracked fingers → Unity mesh overlap → C# vibration command → bHaptics SDK / Player

↕ Air LinkVR view + hand tracking

Meta Quest 2OpenXR · Tracked right hand

↓ BluetoothVibration commands

TactGlove DK2Wearable vibration feedback

Adapted from my November 23 architecture slide (slide 5), with the working vibration path confirmed in my final report. The glove connects to the PC, not to the headset.

## Implementation

## Simulation and tracking

I configured Unity 6 LTS with URP, SofaUnity, XR Interaction Toolkit, and OpenXR. After testing the example scene with the XR Device Simulator, I ran it on Meta Quest 2 through Air Link and implemented right-hand tracking so the virtual fingers followed my movements.

## Contact-triggered vibration

I imported the bHaptics SDK, configured the application privately, and added its prefab to the scene. I used Unity C# to issue vibration commands when tracked fingers overlapped the liver mesh. This initial contact signal comes from Unity mesh overlap, not SOFA contact data.

I also linked tracked fingers to SOFA collision objects. I am still checking that mapping and whether finger interactions produce the intended tissue deformation.

## Technical Challenges

## Inconsistent headset-to-glove pairing

The glove appeared connected in the headset’s bHaptics app, while the Bluetooth settings showed a different status. I resolved this for the prototype by pairing the DK2 directly with the PC through Bluetooth and bHaptics Player. This connection was more stable in my tests.

## Two different contact systems

SofaUnityXR uses SOFA’s physics system, so I could not assume that Unity physics events represented SOFA tissue contact. I compared the bHaptics SDK with the Physics Glove SDK and chose direct vibration control for the first prototype. Unity mesh overlap let me test the feedback path while I investigated SOFA contact access.

## Results and Demonstration

I tested the virtual hand following my finger movements while wearing the DK2 and felt vibration when touching the liver. The recording shows the hand movement and apparent contact; vibration itself is not visible.

Watch the hand-tracking demonstration.DK2 test · 15 seconds. The tracked right hand opens and points toward the liver. This is an interaction demonstration, not validation of contact force or deformation.

Watch the VR environment demonstration.VR environment · 17 seconds. A headset view of the liver and simulation panels. This clip shows the scene running through Air Link; it does not demonstrate glove vibration. Presented without audio.

I have not measured end-to-end latency or contact force, and I have not validated tissue deformation. These demonstrations document an initial integration prototype.

## Current Status and Future Work

The initial prototype supports the VR view, right-hand tracking, and Unity overlap-triggered DK2 vibration. Based on my fall progress reports, the remaining work is:

- In testing: SOFA collision mapping and tissue deformation during finger interaction.
- Next: access SOFA contact data and use it to adjust vibration intensity for palpation.
- Future work: thumb-and-index grasping and coordinated feedback to individual fingers.
- Future work: integrate thermal feedback into the simulation.
