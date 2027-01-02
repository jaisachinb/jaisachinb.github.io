# jaisachinb.github.io

My portfolio: **[jaisachinb.github.io](https://jaisachinb.github.io)**

[![Portfolio home page with a 3D chip](preview.png)](https://jaisachinb.github.io)

An interactive 3D site about my security work, from the chip to the app. As you scroll, one scene moves from a chip to each project and then to a globe of the places I've worked.

## What you can try

| Demo | Project behind it | Status |
| --- | --- | --- |
| **App privacy labels:** compare what the same apps declare on Google Play and in the App Store | IIT Gandhinagar, 2026 | Work in progress, paper in preparation |
| **Hardware countermeasures:** switch defences on and see what an attacker can still read | University of Queensland, 2025 | Completed |
| **Key authentication:** send a simplified 8-bit key to a logic-locked chip | IIIT Kottayam, 2023 | Published, patent filed |

The countermeasure and key demos show the principle, not measured data.

## How it's built

- Plain HTML, CSS and JavaScript, with no framework and no build step
- [Three.js](https://threejs.org) for the 3D scene, with custom shaders
- English and German
- Works without WebGL and respects reduced-motion settings

## Run it locally

```
git clone https://github.com/jaisachinb/jaisachinb.github.io
cd jaisachinb.github.io
python3 -m http.server
```

Then open `http://localhost:8000`.

## Credits

Three.js (MIT), Mona Sans (SIL Open Font License) and map data from Natural Earth (public domain).
