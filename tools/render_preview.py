#!/usr/bin/env python3
# Regenerates ../preview.png from an STL using VTK (a real z-buffered
# rasterizer). An earlier version used matplotlib's Poly3DCollection, which
# has no true 3D occlusion (painter's algorithm only) and produced visible
# crossing/bowtie artifacts on this model's sloped ledge faces - confirmed
# by cross-checking the same STL in both renderers. VTK's offscreen
# rendering doesn't have that problem.
#
# Usage: python3 tools/render_preview.py <path-to-stl> [out-png]
# Requires `vtk` (not part of this repo's own runtime deps - a dev-only
# tool, run manually whenever the drawer design changes enough to need a
# new reference image).
import sys
from pathlib import Path

import vtk

REPO_ROOT = Path(__file__).resolve().parent.parent

stl_path = sys.argv[1] if len(sys.argv) > 1 else None
out_path = sys.argv[2] if len(sys.argv) > 2 else str(REPO_ROOT / "preview.png")
if not stl_path:
    sys.exit("usage: render_preview.py <path-to-stl> [out-png]")

reader = vtk.vtkSTLReader()
reader.SetFileName(stl_path)
reader.Update()

mapper = vtk.vtkPolyDataMapper()
mapper.SetInputConnection(reader.GetOutputPort())

actor = vtk.vtkActor()
actor.SetMapper(mapper)
actor.GetProperty().SetColor(0.9, 0.45, 0.1)
actor.GetProperty().SetDiffuse(0.8)
actor.GetProperty().SetSpecular(0.1)
actor.GetProperty().SetAmbient(0.25)

renderer = vtk.vtkRenderer()
renderer.AddActor(actor)
renderer.SetBackground(1, 1, 1)

render_window = vtk.vtkRenderWindow()
render_window.SetOffScreenRendering(1)
render_window.AddRenderer(renderer)
render_window.SetSize(900, 900)

bounds = reader.GetOutput().GetBounds()  # xmin,xmax,ymin,ymax,zmin,zmax
cx = (bounds[0] + bounds[1]) / 2
cy = (bounds[2] + bounds[3]) / 2
cz = (bounds[4] + bounds[5]) / 2
diag = ((bounds[1] - bounds[0]) ** 2 + (bounds[3] - bounds[2]) ** 2 + (bounds[5] - bounds[4]) ** 2) ** 0.5

camera = renderer.GetActiveCamera()
camera.SetFocalPoint(cx, cy, cz)
# Front-left-above, so the ledge slopes and front label both read clearly.
camera.SetPosition(cx - diag * 0.5, cy - diag * 1.1, cz + diag * 0.75)
camera.SetViewUp(0, 0, 1)
renderer.ResetCamera()
camera.Zoom(1.3)
renderer.ResetCameraClippingRange()

render_window.Render()

w2if = vtk.vtkWindowToImageFilter()
w2if.SetInput(render_window)
w2if.SetInputBufferTypeToRGB()
w2if.ReadFrontBufferOff()
w2if.Update()

writer = vtk.vtkPNGWriter()
writer.SetFileName(out_path)
writer.SetInputConnection(w2if.GetOutputPort())
writer.Write()
print("wrote", out_path)
