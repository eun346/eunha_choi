// Generated from archive/*/index.md and projects/*/index.md.
// Run `python tools/update-content-index.py` after adding or editing content.

export const projects = [
  {
    "slug": "vr-surgical-haptics",
    "title": "VR Surgical Simulation with Haptic Feedback",
    "category": "XR / Haptics / HCI",
    "description": "I connected tracked hand contact in a VR surgical simulation to vibration on a TactGlove DK2.",
    "outcome": "An initial prototype with right-hand tracking and Unity mesh overlap-triggered vibration. SOFA tissue deformation remains in testing.",
    "tags": [
      "XR",
      "Haptics",
      "HCI",
      "Unity",
      "SOFA",
      "OpenXR"
    ],
    "accent": "cyan",
    "image": "./tracked-hand.webp",
    "preview": "./thumb.webp",
    "imageAlt": "A tracked right hand interacting with a virtual liver in SofaUnityXR.",
    "primaryTags": [
      "Unity",
      "SOFA",
      "TactGlove DK2"
    ],
    "order": 0,
    "github": "",
    "demo": ""
  },
  {
    "slug": "1UGV-Lidar-SLAM",
    "title": "UGV LiDAR–Inertial SLAM",
    "category": "Robotics / Mapping Study",
    "description": "I mapped the same indoor space at different times with a LiDAR-equipped ground robot, aligned the maps and highlighted what had changed.",
    "outcome": "A first-author poster at PHM Korea 2026 showing aligned multi-temporal point clouds with geometric changes highlighted in red.",
    "tags": [
      "UGV",
      "LiDAR",
      "SLAM",
      "Change Detection",
      "Robotics"
    ],
    "accent": "cyan",
    "image": "./PHM_POSTER_EUNHA CHOI.png",
    "preview": "./thumb.webp",
    "imageAlt": "Aligned point-cloud maps of an indoor structure in blue and gray, with detected geometric changes highlighted in red.",
    "primaryTags": [
      "LiDAR",
      "R3LIVE",
      "ICP"
    ],
    "order": 1,
    "github": "",
    "demo": ""
  },
  {
    "slug": "2CourtVision",
    "title": "CourtVision",
    "category": "Computer Vision / CSE 327",
    "description": "A two-person basketball video-analysis pipeline. I built the jersey-number recognition that identifies which player took each shot.",
    "outcome": "Annotated shot outcomes with jersey numbers and distances, plus a 2D made/missed shot map, across multiple game clips.",
    "tags": [
      "Computer Vision",
      "OpenCV",
      "YOLO",
      "Object Tracking"
    ],
    "accent": "cyan",
    "image": "./CSE327_ChoiVyas.png",
    "preview": "./thumb.webp",
    "imageAlt": "Basketball game frame annotated with player, referee and ball detection boxes and jersey-number regions.",
    "primaryTags": [
      "OpenCV",
      "Supervision",
      "OCR",
      "YOLO"
    ],
    "order": 2,
    "github": "",
    "demo": ""
  },
  {
    "slug": "3faceOnOff",
    "title": "FaceOnOff",
    "category": "Computer Vision / CSE 327",
    "description": "A real-time webcam app that pixelates every face in view, except the ones the user clicks to keep visible.",
    "outcome": "A working Python/OpenCV app with multi-cascade face detection, frame-to-frame stabilization, click-to-exempt faces, six pixelation levels and video recording.",
    "tags": [
      "Computer Vision",
      "Face Detection"
    ],
    "accent": "cyan",
    "image": "",
    "preview": "",
    "imageAlt": "",
    "primaryTags": [
      "Python",
      "OpenCV",
      "Haar cascades"
    ],
    "order": 3,
    "github": "https://github.com/eun346/faceOnOff",
    "demo": ""
  },
  {
    "slug": "4gearbox",
    "title": "Gearbox Design and Motion Study",
    "category": "Mechanical Engineering / MEC 203",
    "description": "I modeled, assembled and animated a multi-stage spur-gear gearbox in Autodesk Fusion 360, and documented it in a technical assembly drawing.",
    "outcome": "A complete Fusion 360 gearbox assembly, an assembly drawing with views and a parts list, and a motion study of the gear train.",
    "tags": [
      "Mechanical Engineering",
      "CAD",
      "Gearbox",
      "Mechanical Design",
      "Motion Study"
    ],
    "accent": "cyan",
    "image": "./gearbox.png",
    "preview": "./thumb.webp",
    "imageAlt": "Isometric Fusion 360 view of the assembled gearbox showing spur gears, shafts and bearings inside the housing.",
    "primaryTags": [
      "Fusion 360",
      "CAD",
      "Motion Study"
    ],
    "order": 4,
    "github": "",
    "demo": ""
  }
];

export const archivePosts = [
  {
    "slug": "7Csharp-studying",
    "title": "C# Foundations for Unity",
    "date": "2025-12-16",
    "category": "Study Notes",
    "tags": [
      "C#",
      "Unity",
      "Programming Fundamentals"
    ],
    "excerpt": "Study notes and small code examples on types, operators, control flow, arrays, and methods as preparation for Unity scripting.",
    "readingTime": "3 minutes"
  },
  {
    "slug": "6mcp-unity-blender",
    "title": "Testing MCP Workflows in Blender and Unity",
    "date": "2025-08-11",
    "category": "Experiment",
    "tags": [
      "MCP",
      "Blender",
      "Unity",
      "AI Tools"
    ],
    "excerpt": "An experiment connecting Claude to Blender and Unity through MCP, with setup notes and observations about scene inspection, object edits, and current limitations.",
    "readingTime": "4 minutes"
  },
  {
    "slug": "5blender",
    "title": "Blender Practice: A Cookie and a Floor Plan",
    "date": "2025-08-08",
    "category": "Learning Log",
    "tags": [
      "Blender",
      "3D Modeling",
      "Materials",
      "Unity"
    ],
    "excerpt": "Notes from two Blender exercises focused on mesh editing, modifiers, materials, lighting, and preparing simple 3D assets for future Unity scenes.",
    "readingTime": "6 minutes"
  },
  {
    "slug": "4mr-tutorial",
    "title": "Meta Quest 3 Passthrough Physics Experiment",
    "date": "2025-08-06",
    "category": "Experiment",
    "tags": [
      "Mixed Reality",
      "Unity",
      "Meta Quest 3",
      "Passthrough"
    ],
    "excerpt": "An MR practice build that places throwable virtual balls in a room-scale passthrough scene and tests scene scanning, collisions, and Quest deployment in Unity.",
    "readingTime": "5 minutes"
  },
  {
    "slug": "3tcp-ro2-unity",
    "title": "Connecting ROS 2 and Unity over TCP",
    "date": "2025-07-24",
    "category": "Build Log",
    "tags": [
      "ROS 2",
      "Unity",
      "TCP",
      "SLAM"
    ],
    "excerpt": "A build log for linking ROS 2 Humble with Unity and testing publishers, subscribers, services, and a Nav2 and SLAM visualization workflow.",
    "readingTime": "5 minutes"
  },
  {
    "slug": "2ros2-tutorial",
    "title": "ROS 2 Foundations: Nodes, Topics, and Robot Tools",
    "date": "2025-07-14",
    "category": "Study Notes",
    "tags": [
      "ROS 2",
      "Robotics",
      "Ubuntu",
      "RViz"
    ],
    "excerpt": "Study notes on ROS 2 communication, launch files, TF2, URDF, RViz, and the debugging steps I used while moving toward robot workflows.",
    "readingTime": "6 minutes"
  },
  {
    "slug": "1vr-tutorial",
    "title": "Building Core VR Interactions in Unity",
    "date": "2025-07-07",
    "category": "Learning Log",
    "tags": [
      "Unity",
      "VR",
      "XR Interaction Toolkit",
      "Meta Quest"
    ],
    "excerpt": "A learning log from building locomotion, grabbing, haptics, world-space UI, and comfort features with Unity’s XR Interaction Toolkit.",
    "readingTime": "6 minutes"
  }
];

export const archiveCategories = [...new Set(archivePosts.map((post) => post.category))].sort();
export const archiveTags = [...new Set(archivePosts.flatMap((post) => post.tags))].sort();
