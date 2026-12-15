# Publishing kit

Everything needed for the project's own listings on Thingiverse,
MakerWorld and Printables. `.github/workflows/release.yml` builds it as the
`screw-organizer-publish` artifact of each release run (Actions tab, open
the run, Artifacts). It is deliberately not attached to the release itself.

| File | What it's for |
| --- | --- |
| `description.md` | Listing text: summary, features, printing, assembly, license. Fill in the bracketed print settings from your own print before pasting. |
| `screw-organizer.scad` | The whole model in one file (`lib/` inlined). Upload it where a site runs OpenSCAD customizers, and as the source file everywhere else. |
| `stl/drawers/inlay/` | One drawer per size, with a pocket for a glue-in letter |
| `stl/drawers/raised/` | One drawer per size, with the size raised on the front |
| `stl/letters/` | The glue-in letters for the inlay drawers |
| `stl/cabinets/` | Cabinets for 1 to 6 drawers |
| `images/` | Photos, renders, the generator screenshot and the assembly animation |
| `LICENSE.txt` | The license the listing must match |

The STL drawers include every length plus washers and nuts. Other
combinations come from the customizer or the web generator.

## Per site

- **Thingiverse**: upload the STLs and `screw-organizer.scad`, and enable
  Customizer for the `.scad` file.
- **MakerWorld**: upload the STLs, and the `.scad` file if you set up a
  parametric (customizable) model. MakerWorld also asks for a print
  profile: slice the parts in Bambu Studio and upload the `.3mf` project.
  That part can't be generated here.
- **Printables**: no OpenSCAD customizer, so upload the STLs and the
  `.scad` file, and put the web generator link at the top of the
  description.

On every site: put `images/hero.jpg` first (it becomes the cover), and
pick **CC BY 4.0** (Creative Commons Attribution), which matches
`LICENSE.txt`. Check each site's current
upload rules before publishing; they change.
