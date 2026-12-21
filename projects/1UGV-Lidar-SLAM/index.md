---
title: UGV LiDAR–Inertial SLAM
category: Robotics / Mapping Study
description: I mapped the same indoor space at different times with a LiDAR-equipped ground robot, aligned the maps and highlighted what had changed.
outcome: A first-author poster at PHM Korea 2026 showing aligned multi-temporal point clouds with geometric changes highlighted in red.
tags: [UGV, LiDAR, SLAM, Change Detection, Robotics]
accent: cyan
order: 1
image: ./PHM_POSTER_EUNHA CHOI.png
github:
demo:
draft: false
preview: ./thumb.webp
imageAlt: Aligned point-cloud maps of an indoor structure in blue and gray, with detected geometric changes highlighted in red.
primaryTags: [LiDAR, R3LIVE, ICP]
---

# UGV LiDAR–Inertial SLAM

# The problem

Facilities such as power plants or contaminated sites need regular structural checks, but they are often hard or unsafe for people to enter, and GPS does not work indoors. Manual inspection also tends to measure one point at a time.

I wanted to know whether a ground robot could do this instead: drive the same route at different times, build a 3D map each time, and show where the structure had changed between visits.

# My approach

I chose repeated LiDAR–inertial mapping because it builds dense 3D maps without GPS and without extra precision sensors in the environment. Comparing whole maps also covers the entire scanned space rather than a few chosen points.

The pipeline has four stages:

1. **Collect repeated scans.** A UGV with an Ouster OS0-32 LiDAR and a FLIR Blackfly S camera scans the same environment at two times, T1 and T2.
2. **Build the maps.** R3LIVE fuses LiDAR, IMU and camera data into colorized, dense point clouds.
3. **Prepare and align.** I convert the maps from `.pcd` to `.ply`, downsample them, remove noise and register them with point-to-point ICP.
4. **Find the differences.** I compute cloud-to-cloud distances and use an adaptive threshold to mark changed regions in red.

![System overview: data collection with an Ouster OS0-32 on a UGV, 3D mapping, pre-processing, geometric differences, and the final point cloud](./fig-system-overview.webp "System overview: data collection → 3D mapping → pre-processing → geometric differences → final point cloud.")

# What I implemented

- Collected the repeated scans of the same environment for the time-series comparison.
- Built the T1 and T2 maps with the R3LIVE framework.
- Prepared the point clouds: format conversion, 0.03 m voxel downsampling and statistical outlier removal (20 neighbors, standard-deviation ratio 2.0).
- Aligned the maps with point-to-point ICP using a 0.20 m correspondence threshold.
- Applied Median Absolute Deviation (MAD) thresholding to the distances and produced the change visualizations.
- Designed the poster and presented it as first author at PHM Korea 2026.

# Challenges and how I addressed them

- **Noise and moving objects.** Raw maps contained sensor noise and artifacts from things that moved during scanning. Statistical outlier removal cleaned these up before the comparison.
- **Uneven point density.** Density varied across each map and between the two sessions, which would bias the distance comparison. Voxel downsampling on a 0.03 m grid made the density uniform.
- **Separate coordinate frames.** Each mapping session starts in its own frame, so the maps could not be compared directly. ICP registration put both into one coordinate system first.
- **Choosing a change threshold.** A fixed cut-off would either miss real changes or flag ordinary noise. I used MAD to set the threshold from the distance distribution itself, so it adapts to the baseline noise in each dataset.

# Results

- The source map (T1, gray) and the compared map (T2, blue) were aligned into one coordinate system.
- Cloud-to-cloud distances with the MAD threshold isolated the geometric differences, shown in red.
- The poster's "Other Dataset" panel shows the same pipeline applied to a second structure.

![Gray source map and blue compared map of a corridor, with detected changes shown as red points](./fig-change-detection.webp "Adaptive geometric change detection: source map (gray) and compared map (blue), with detected differences in red.")

The full poster at the top of this page has the system diagram, the hardware specifications and every result figure.

# Team and tools

- **My work:** the mapping and comparison workflow above, and the first-author poster.
- **Co-authors:** Sungwook Choi and Semin Bae. Prof. Jongseong Brad Choi was the corresponding author and advisor (MEIC Lab, SUNY Korea).
- **Existing tools I used:** R3LIVE (open-source LiDAR–inertial–visual SLAM) and standard ICP registration. I applied these algorithms; I did not develop them.
- **Funding:** National Research Foundation of Korea (NRF) grant funded by the Korean government (MSIT).

# Limitations and future work

- The results are qualitative. I have not yet measured detection accuracy against changes of known size and location.
- So far the pipeline has been applied to the two datasets shown on the poster.
- The code and raw point clouds are not published here.

Next, I would build a test with deliberately introduced changes of known size, so I could measure detection accuracy and tune the MAD threshold against ground truth.
