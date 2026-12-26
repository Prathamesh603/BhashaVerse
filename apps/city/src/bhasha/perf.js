// Frame-time savers for integrated GPUs. ?noopt turns them off for comparison.
import * as THREE from 'three';

// The facade shader is the most expensive thing on screen. Lay down its depth first, so each
// pixel is shaded once instead of once for every wall behind it.
export function addFacadeDepthPrepass(scene) {
  const facades = [];
  scene.traverse((o) => { if (o.isMesh && o.material?.customProgramCacheKey?.().startsWith('hk-facade')) facades.push(o); });
  for (const mesh of facades) {
    const depth = new THREE.Mesh(mesh.geometry, new THREE.MeshBasicMaterial({ colorWrite: false, side: mesh.material.side }));
    depth.renderOrder = -5; // child of the facade, so it follows the facade's distance culling
    mesh.add(depth);
  }
  return facades.length;
}
