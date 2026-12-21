export const WORLD_SIZE = 1800;
export const ISO_X = 0.78;
export const ISO_Y = 0.39;

export interface Camera {
  x: number; // screen-space world origin X
  y: number; // screen-space world origin Y
  zoom: number;
  shake: number;
}

export function worldToIso(wx: number, wy: number): { ix: number; iy: number } {
  return {
    ix: (wx - wy) * ISO_X,
    iy: (wx + wy) * ISO_Y,
  };
}

export function isoToWorld(ix: number, iy: number): { wx: number; wy: number } {
  const a = ix / ISO_X;
  const b = iy / ISO_Y;
  return {
    wx: (a + b) * 0.5,
    wy: (b - a) * 0.5,
  };
}

export function worldToScreen(
  wx: number,
  wy: number,
  cam: Camera,
  viewW: number,
  viewH: number
): { sx: number; sy: number } {
  const { ix, iy } = worldToIso(wx, wy);
  return {
    sx: (ix - cam.x) * cam.zoom + viewW * 0.5,
    sy: (iy - cam.y) * cam.zoom + viewH * 0.5,
  };
}

export function screenToWorld(
  sx: number,
  sy: number,
  cam: Camera,
  viewW: number,
  viewH: number
): { wx: number; wy: number } {
  const ix = (sx - viewW * 0.5) / cam.zoom + cam.x;
  const iy = (sy - viewH * 0.5) / cam.zoom + cam.y;
  return isoToWorld(ix, iy);
}

export function clampCamera(cam: Camera): void {
  const maxX = WORLD_SIZE * ISO_X * 0.85;
  const minY = WORLD_SIZE * ISO_Y * 0.14;
  const maxY = WORLD_SIZE * ISO_Y * 1.86;
  cam.x = Math.max(-maxX, Math.min(maxX, cam.x));
  cam.y = Math.max(minY, Math.min(maxY, cam.y));
}
