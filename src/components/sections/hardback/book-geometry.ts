import { BoxGeometry } from 'three';

// Merge adjacent runs of identical material slots without changing index order,
// UVs, normals, or the material applied to any triangle.
function groupedBox(slots: readonly number[]) {
  const box = new BoxGeometry(1, 1, 1);
  const faces = box.groups.slice();
  box.clearGroups();
  for (const [i, face] of faces.entries()) {
    const previous = box.groups[box.groups.length - 1];
    if (previous && slots[i] === slots[i - 1]) previous.count += face.count;
    else box.addGroup(face.start, face.count, i);
  }
  return box;
}

// Face order is +X, -X, +Y, -Y, +Z, -Z, matching Book's material arrays.
export const coverBox = groupedBox([0, 1, 0, 0, 2, 3]);
export const pageBox = groupedBox([0, 0, 0, 0, 1, 0]);
export const spineBox = groupedBox([0, 1, 0, 0, 0, 0]);
