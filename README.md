# Maputo a pé

A flat street map of central Maputo with a live GPS dot. Virtual monuments unlock when you reach them and open in AR.

- `index.html`: the phone map
- `planner.html`: the desktop planner, for placing monuments and copying a phone link
- `camera.js`: a camera view for phones without built-in AR, using three.js (in `three/`, MIT licence)
- `map.json`: streets and place names, © OpenStreetMap contributors, [ODbL](https://www.openstreetmap.org/copyright)
- `*.glb` and `*.usdz`: the monuments for Android and iPhone

The monuments shown by default are listed in `SAMPLE`, near the top of `app.js`.
The 3D viewer is Google's [model-viewer](https://modelviewer.dev), Apache 2.0 licence.
