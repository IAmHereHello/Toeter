// notation.js — render a single written quarter note with VexFlow (treble
// clef, horn-in-F written pitch). Browser only.

import * as VexNS from "https://esm.sh/vexflow@4";
import { midiToVexKey } from "./music.js";

// VexFlow 4 has shipped its exports under a few shapes across builds; pick
// whichever namespace actually carries the classes we need.
function resolveVexFlow(ns) {
  for (const cand of [ns, ns.Flow, ns.default, ns.default && ns.default.Flow]) {
    if (cand && cand.Renderer && cand.Stave && cand.StaveNote) return cand;
  }
  throw new Error("Could not resolve VexFlow exports from CDN module");
}

const VF = resolveVexFlow(VexNS);

export function createNotation(container) {
  const width = 240;
  const height = 220;

  function draw(writtenMidi) {
    // Recreate the renderer each draw: the SVG backend appends its <svg> on
    // construction, so we must build it *after* clearing the container, or
    // we'd be drawing into a node we just removed.
    container.innerHTML = "";
    const renderer = new VF.Renderer(container, VF.Renderer.Backends.SVG);
    renderer.resize(width, height);
    const ctx = renderer.getContext();

    const stave = new VF.Stave(10, 55, width - 20);
    stave.addClef("treble");
    stave.setContext(ctx).draw();

    const { key, hasAccidental } = midiToVexKey(writtenMidi);
    const note = new VF.StaveNote({ keys: [key], duration: "q", clef: "treble" });
    if (hasAccidental) note.addModifier(new VF.Accidental("#"), 0);

    const voice = new VF.Voice({ num_beats: 1, beat_value: 4 });
    voice.setMode(VF.Voice.Mode.SOFT);
    voice.addTickables([note]);

    new VF.Formatter().joinVoices([voice]).format([voice], width - 90);
    voice.draw(ctx, stave);
  }

  return { draw };
}
