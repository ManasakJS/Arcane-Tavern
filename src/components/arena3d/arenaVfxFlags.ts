/**
 * Feature flags controlling which 3D arena combat VFX layers are mounted.
 *
 * Polished 4-stage 3D pipelines (FreezeVfx3D, WetVfx3D, BurnVfx3D + RED fire spells,
 * CardFrostShell3D, CardWetShell3D, CardBurnShell3D, CardCutsceneOverlay, and Legendary V2)
 * remain active on Desktop High FX, while general combat VFX and foreground emblems
 * fall back to the original 2D ParticleEngine & GuardCrestFx.
 */
export const ENABLE_LEGACY_3D_COMBAT_VFX = false;
export const ENABLE_3D_COMBAT_EMBLEMS = false;
