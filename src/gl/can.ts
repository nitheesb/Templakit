// Kept apart from three.js, so a page can ask before it downloads it.
import { wasSlow } from './pace';
export const params = new URLSearchParams(location.search);
export const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
/** Whether this device draws WebGL itself. Software drawing would crawl, so it gets the pictures. ?3d overrules it. */
export function canDraw() {
  if (wasSlow() && !params.has('3d')) return false;
  try {
    const gl = document.createElement('canvas').getContext('webgl2'); if (!gl) return false;
    const x = gl.getExtension('WEBGL_debug_renderer_info'), name = String(gl.getParameter(x ? x.UNMASKED_RENDERER_WEBGL : gl.RENDERER));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return params.has('3d') || !/swiftshader|llvmpipe|softpipe|basic render/i.test(name);
  } catch { return false; }
}
