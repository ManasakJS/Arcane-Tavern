const FACE_SELECTOR = '[data-arena-upright-face]';

/** Local 2D ground coordinates, before the camera homography. */
function groundOffset(face: HTMLElement, frame: HTMLElement) {
  let x = 0, y = 0;
  let node = face;
  while (node !== frame) {
    const parent = node.offsetParent;
    if (!(parent instanceof HTMLElement) || (parent !== frame && !frame.contains(parent))) return null;
    x += node.offsetLeft + parent.clientLeft;
    y += node.offsetTop + parent.clientTop;
    node = parent;
  }
  for (let el = face.parentElement; el && el !== frame; el = el.parentElement) {
    x -= el.scrollLeft;
    y -= el.scrollTop;
  }
  return { x, y };
}

function project(matrix: DOMMatrixReadOnly, x: number, y: number) {
  const p = matrix.transformPoint({ x, y });
  return { x: p.x / p.w, y: p.y / p.w };
}

export function uprightFaceMatrix(frame: DOMMatrixReadOnly, x: number, y: number, width: number, height: number) {
  const position = frame.translate(x, y);
  const midX = width / 2, midY = height / 2;
  const center = project(position, midX, midY);
  const left = project(position, 0, midY), right = project(position, width, midY);
  const top = project(position, midX, 0), bottom = project(position, midX, height);
  const scaleX = Math.abs(right.x - left.x) / width;
  const scaleY = Math.abs(bottom.y - top.y) / height;
  // Allow a little vertical rise like a physical card standing on the board.
  // Do not use a separate X/Y scale or change the artwork's aspect ratio.
  const scale = Math.min(Math.sqrt(scaleX * scaleY), scaleX * 1.1, scaleY * 1.13);
  if (!(scale > 0) || !Number.isFinite(scale)) return null;
  return position.inverse().translate(center.x, center.y)
    .scale(scale, scale).translate(-midX, -midY);
}

export function alignArenaFaces(root: HTMLElement, groundTransform: string) {
  const frame = new DOMMatrixReadOnly(groundTransform);
  // Read all layout positions first so writing transforms does not cause
  // repeated layouts when the hand is placing cards or the mobile lane scrolls.
  const updates = Array.from(root.querySelectorAll<HTMLElement>(FACE_SELECTOR), (face) => {
    const offset = groundOffset(face, root);
    const w = face.offsetWidth, h = face.offsetHeight;
    const matrix = offset && w && h ? uprightFaceMatrix(frame, offset.x, offset.y, w, h) : null;
    return { face, transform: matrix?.toString() };
  });
  for (const { face, transform } of updates) {
    if (transform) face.style.setProperty('--arena-upright-matrix', transform);
    else face.style.removeProperty('--arena-upright-matrix');
  }
}
