/**
 * Object3D layer indices shared by the single CIVITAS scene graph.
 *
 * Layers are NOT inherited by children in three.js, so every descendant mesh must be tagged
 * (see `setLayerDeep`). Cameras opt in to the layers they render:
 *   - governor (iso):   LAYER_WORLD + LAYER_GOV_OVERLAY + LAYER_PINS
 *   - citizen (street): LAYER_WORLD + LAYER_STREET_DETAIL + LAYER_PINS
 *   - raycasters:       LAYER_PICK only (PICK meshes use an invisible material, never drawn)
 */
export const LAYER_WORLD = 0;
export const LAYER_GOV_OVERLAY = 1;
export const LAYER_STREET_DETAIL = 2;
export const LAYER_PICK = 3;
export const LAYER_PINS = 4;

export type LayerIndex = 0 | 1 | 2 | 3 | 4;

interface LayerTarget {
	layers: { set(layer: number): void };
	traverse(cb: (o: LayerTarget) => void): void;
}

/** Put an object and all its descendants on exactly one layer. */
export function setLayerDeep(root: LayerTarget, layer: number): void {
	root.traverse((o) => o.layers.set(layer));
}
