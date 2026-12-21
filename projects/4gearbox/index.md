---
title: Gearbox Design and Motion Study
category: Mechanical Engineering / MEC 203
description: I modeled, assembled and animated a multi-stage spur-gear gearbox in Autodesk Fusion 360, and documented it in a technical assembly drawing.
outcome: A complete Fusion 360 gearbox assembly, an assembly drawing with views and a parts list, and a motion study of the gear train.
tags: [Mechanical Engineering, CAD, Gearbox, Mechanical Design, Motion Study]
accent: cyan
order: 4
image: ./gearbox.png
github:
demo:
draft: false
preview: ./thumb.webp
imageAlt: Isometric Fusion 360 view of the assembled gearbox showing spur gears, shafts and bearings inside the housing.
primaryTags: [Fusion 360, CAD, Motion Study]
---

# Gearbox Design and Motion Study

# The problem

For MEC 203 (Engineering Graphics and CAD), I had to design a working multi-component gearbox in Autodesk Fusion 360. That meant modeling every part, assembling them so the gears mesh correctly, documenting the result in a technical drawing and showing that the gear train moves as intended.

# My approach

I treated the gearbox as a real mechanical assembly, not just a set of shapes. Each part was modeled separately with its own dimensions. Standard catalog bearings were used where a real design would buy rather than make a part. A motion study at the end checked that the gears engage and turn as designed.

The final assembly has:

- a steel housing (case)
- four spur gears with 20, 50, 70 and 100 teeth
- three shafts
- three standard ball bearings

# What I implemented

This was an individual project. I:

1. **Modeled the parts:** the housing, three shafts and four spur gears, each with its own tooth count, bore diameter and thickness.
2. **Assembled the system:** positioned the gears, shafts and bearings inside the housing with the right alignment and mesh.
3. **Made the technical drawing:** an assembly drawing with an isometric view, orthographic views, numbered balloons and a parts list.
4. **Ran the motion study:** animated the gear train in Fusion 360 to check gear engagement and rotation.

# Challenges and how I addressed them

The hardest part was **aligning the gears with the shafts**.

My first approach was to place the shafts and bearings first, then slide each gear onto its shaft. This made precise alignment difficult.

I reversed the order. I positioned the gears first, where they needed to be to mesh, and then built each shaft from the gear locations. This made component placement and alignment much easier to manage.

# Results

- A complete 3D gearbox assembly in Fusion 360.
- A technical assembly drawing with an isometric view, orthographic views and a parts list.
- A motion study showing the gears meshing and rotating together.

# Team and tools

- **My work:** all part modeling, assembly, the drawing and the motion study.
- **Standard parts:** three ball bearings from a supplier catalog (7487N69, 6651K17 and 6651K18), placed into the assembly rather than modeled from scratch.
- **Tools:** Autodesk Fusion 360 for modeling, assembly, drawing and motion study.

# Limitations and future work

- The gearbox exists only as a CAD model. It was not manufactured or physically tested.
- The motion study checks kinematics (engagement and rotation), not loads or stresses.

Next, I would calculate the gear ratios and tooth loads by hand, check gear and shaft strength with a stress analysis, and add tolerances so the design could be manufactured.
