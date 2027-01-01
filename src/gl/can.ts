// Kept apart from three.js, so a page can ask before it downloads it.
import { wasSlow } from './pace';
/** Drawn by the processor, or graphics chips from before about 2013. The same list stands in pages/index.astro. */
const OLD = /swiftshader|llvmpipe|softpipe|software|basic render|gma |mobile intel.*express|hd graphics( family| 2000| 2500| 3000)?(?! *\d)|geforce (8|9)\d{3}|radeon hd [2-6]\d{3}|mali-4|powervr sgx/i;
export const params = new URLSearchParams(location.search);
export const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
/** Whether this device draws WebGL itself. Software drawing would crawl, so it gets the pictures. ?3d overrules it. */
export function canDraw() {
  if (!params.has('3d') && (wasSlow() || (navigator.hardwareConcurrency || 8) <= 2 || ((navigator as { deviceMemory?: number }).deviceMemory || 8) <= 2)) return false;
  try {
    const gl = document.createElement('canvas').getContext('webgl2'); if (!gl) return false;
    const x = gl.getExtension('WEBGL_debug_renderer_info'), name = String(gl.getParameter(x ? x.UNMASKED_RENDERER_WEBGL : gl.RENDERER));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return params.has('3d') || !OLD.test(name);
  } catch { return false; }
}
