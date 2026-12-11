import * as THREE from 'three/webgpu';
import type { Pack, Product } from '../core/types';
import type { Cell } from './labels';

type Region = 'label' | 'bg' | 'cap';

/** Unit-size template for each pack type, origin at the bottom centre, front facing +Z. */
function template(pack: Pack): { geo: THREE.BufferGeometry; region: (n: THREE.Vector3) => Region; uvFromHeight?: boolean } {
  switch (pack) {
    case 'box':
      return { geo: new THREE.BoxGeometry(1, 1, 1), region: (n) => (Math.abs(n.z) > 0.5 ? 'label' : n.y > 0.5 ? 'cap' : 'bg') };
    case 'tray':
      return { geo: new THREE.BoxGeometry(1, 1, 1), region: (n) => (n.y > 0.5 ? 'label' : 'cap') };
    case 'can':
      // thetaStart = π puts the middle of the label (u = 0.5) on the front.
      return {
        geo: new THREE.CylinderGeometry(0.5, 0.5, 1, 20, 1, false, Math.PI),
        region: (n) => (n.y > 0.5 ? 'cap' : n.y < -0.5 ? 'bg' : 'label'),
      };
    case 'bottle': {
      const prof = [
        [0, 0], [0.44, 0], [0.5, 0.04], [0.5, 0.56], [0.46, 0.64], [0.3, 0.76],
        [0.19, 0.83], [0.17, 0.88], [0.2, 0.9], [0.2, 1], [0, 1],
      ].map(([r, y]) => new THREE.Vector2(r, y - 0.5));
      return { geo: new THREE.LatheGeometry(prof, 18, Math.PI), region: () => 'label', uvFromHeight: true };
    }
    case 'pouch': {
      const geo = new THREE.BoxGeometry(1, 1, 1, 4, 6, 1);
      return { geo, region: (n) => (Math.abs(n.z) > 0.5 ? 'label' : n.y > 0.5 ? 'cap' : 'bg') };
    }
    case 'produce':
      return { geo: new THREE.SphereGeometry(0.5, 12, 9), region: () => 'label' };
  }
}

/** Builds a product's mesh: template stretched to its real dims, UVs pointing into its atlas cell. */
export function productGeometry(p: Product, cell: Cell): THREE.BufferGeometry {
  const { geo, region, uvFromHeight } = template(p.pack);
  const pos = geo.attributes.position as THREE.BufferAttribute;
  const nor = geo.attributes.normal as THREE.BufferAttribute;
  const uv = geo.attributes.uv as THREE.BufferAttribute;
  const n = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    n.fromBufferAttribute(nor, i);
    const r = region(n);
    if (r === 'label') {
      const u = uv.getX(i);
      const v = uvFromHeight ? pos.getY(i) + 0.5 : uv.getY(i);
      uv.setXY(i, cell.u0 + u * (cell.u1 - cell.u0), cell.v0 + v * (cell.v1 - cell.v0));
    } else {
      const spot = r === 'cap' ? cell.cap : cell.bg;
      uv.setXY(i, spot[0], spot[1]);
    }
  }
  if (p.pack === 'pouch') {
    // Pillow bag: bulge the faces, pinch the sealed top and bottom.
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const y = pos.getY(i);
      const z = pos.getZ(i);
      const k = (1 - 0.5 * (2 * x) ** 4) * (1 - 0.85 * (2 * y) ** 6);
      pos.setZ(i, z * Math.max(0.08, k));
    }
    geo.computeVertexNormals();
  }
  geo.translate(0, 0.5, 0);
  geo.scale(p.dims[0], p.dims[1], p.dims[2]);
  return geo;
}

export function packMaterials(map: THREE.Texture): Record<Pack, THREE.MeshStandardMaterial> {
  const m = (roughness: number, metalness = 0) => new THREE.MeshStandardMaterial({ map, roughness, metalness });
  return { box: m(0.62), tray: m(0.5), can: m(0.32, 0.45), bottle: m(0.22), pouch: m(0.4, 0.1), produce: m(0.55) };
}
