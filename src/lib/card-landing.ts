type Bounds = Pick<DOMRect, 'left' | 'top' | 'width' | 'height'>;

// A translated 3D slot moves farther on screen when it is closer to the camera.
// Use the projected face bounds, including the tilt and perspective origins.
export function centerCard(panel: Bounds, face: Bounds, perspective: number, depth: number) {
  const inverseScale = (perspective - depth) / perspective;
  return {
    x: (panel.left - face.left + (panel.width - face.width) / 2) * inverseScale,
    y: (panel.top - face.top + (panel.height - face.height) / 2) * inverseScale,
  };
}
