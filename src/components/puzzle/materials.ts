/** Look of the puzzle intro: piece geometry, the pearl material and the soft studio the pieces reflect. */
import {
  BufferAttribute, BufferGeometry, Color, DoubleSide, Mesh, MeshBasicMaterial,
  MeshPhysicalMaterial, PMREMGenerator, PlaneGeometry, Scene, type WebGLRenderer,
} from "three";
import type { PieceBuffers } from "./geometry";

export function toGeometry(p: PieceBuffers): BufferGeometry {
  const g = new BufferGeometry();
  g.setAttribute("position", new BufferAttribute(p.position, 3));
  g.setAttribute("normal", new BufferAttribute(p.normal, 3));
  g.computeBoundingSphere();
  return g;
}

/** One neutral pearl for every piece: a little metallic, softly iridescent. */
export function pearlMaterial() {
  return new MeshPhysicalMaterial({
    color: 0xf5f6f8, metalness: 0.6, roughness: 0.24,
    iridescence: 1, iridescenceIOR: 1.7, iridescenceThicknessRange: [200, 1000],
    clearcoat: 1, clearcoatRoughness: 0.12,
  });
}

/** Soft studio for reflections: large glowing panels in a light grey room, no hard dark edges. */
export function studioEnvironment(renderer: WebGLRenderer) {
  const studio = new Scene();
  studio.background = new Color(0xaeb1ba);
  const panels: [number, number, number, number, number, number][] = [
    [0, 6, 0, 10, 6, 3.2], [-6, 1, 2, 4, 8, 2.2], [6, 2, -1, 4, 8, 1.8], [0, -1, 7, 8, 3, 1.4],
  ];
  for (const [x, y, z, w, h, k] of panels) {
    const panel = new Mesh(new PlaneGeometry(w, h), new MeshBasicMaterial({ color: new Color(k, k, k * 1.02), side: DoubleSide }));
    panel.position.set(x, y, z);
    panel.lookAt(0, 0, 0);
    studio.add(panel);
  }
  const pmrem = new PMREMGenerator(renderer);
  const tex = pmrem.fromScene(studio, 0.05).texture;
  pmrem.dispose();
  studio.traverse((o) => {
    if (o instanceof Mesh) { o.geometry.dispose(); (o.material as MeshBasicMaterial).dispose(); }
  });
  return tex;
}

