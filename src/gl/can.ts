// Kept apart from three.js, so a page can ask before it downloads it.
const SLOW = 'nk-slow', OLD = /swiftshader|llvmpipe|softpipe|software|basic render|gma |mobile intel.*express|hd graphics( family| 2000| 2500| 3000)?(?! *\d)|geforce (8|9)\d{3}|radeon hd [2-6]\d{3}|mali-4|powervr sgx/i;
/** The 3D did not run well here: for the rest of this visit the pages start as posters. */
export const tooSlow = () => { try { sessionStorage.setItem(SLOW, '1'); } catch { /* the next page finds out for itself */ } };
export const params = new URLSearchParams(location.search);
export const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
/** Whether this device draws WebGL itself. Software drawing would crawl, and so would old chips, two cores or 2 GB, so those get the pictures. ?3d overrules it. */
export function canDraw() {
  try {
    if (!params.has('3d') && (sessionStorage.getItem(SLOW) || (navigator.hardwareConcurrency || 8) <= 2 || ((navigator as { deviceMemory?: number }).deviceMemory || 8) <= 2)) return false;
    const gl = document.createElement('canvas').getContext('webgl2'); if (!gl) return false;
    const x = gl.getExtension('WEBGL_debug_renderer_info'), name = String(gl.getParameter(x ? x.UNMASKED_RENDERER_WEBGL : gl.RENDERER));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return params.has('3d') || !OLD.test(name);
  } catch { return false; }
}
