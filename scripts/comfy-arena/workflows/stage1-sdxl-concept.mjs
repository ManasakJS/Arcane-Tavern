/**
 * Stage 1 Workflow Builder: SDXL 1.0 Concept Art + BiRefNet Background Removal
 * Outputs two saved PNGs per asset:
 *  - Node "7": Raw studio concept image (arcane_arena/stage1_raw/<id>)
 *  - Node "11": Transparent RGBA cutout (arcane_arena/stage1_cutout/<id>)
 */

export const STAGE1_RAW_NODE_ID = '7';
export const STAGE1_CUTOUT_NODE_ID = '11';

export function buildStage1ConceptWorkflow({
  id,
  positivePrompt,
  negativePrompt,
  seed,
  checkpointName = 'sd_xl_base_1.0.safetensors',
  bgRemovalModel = 'birefnet.safetensors',
  width = 1024,
  height = 1024,
  steps = 28,
  cfg = 7.0,
  samplerName = 'dpmpp_2m',
  scheduler = 'karras',
  bgRemovalResolution = 1024,
}) {
  return {
    '1': {
      class_type: 'CheckpointLoaderSimple',
      inputs: {
        ckpt_name: checkpointName,
      },
    },
    '2': {
      class_type: 'CLIPTextEncode',
      inputs: {
        text: positivePrompt,
        clip: ['1', 1],
      },
    },
    '3': {
      class_type: 'CLIPTextEncode',
      inputs: {
        text: negativePrompt,
        clip: ['1', 1],
      },
    },
    '4': {
      class_type: 'EmptyLatentImage',
      inputs: {
        width,
        height,
        batch_size: 1,
      },
    },
    '5': {
      class_type: 'KSampler',
      inputs: {
        seed,
        steps,
        cfg,
        sampler_name: samplerName,
        scheduler,
        denoise: 1.0,
        model: ['1', 0],
        positive: ['2', 0],
        negative: ['3', 0],
        latent_image: ['4', 0],
      },
    },
    '6': {
      class_type: 'VAEDecode',
      inputs: {
        samples: ['5', 0],
        vae: ['1', 2],
      },
    },
    [STAGE1_RAW_NODE_ID]: {
      class_type: 'SaveImage',
      inputs: {
        images: ['6', 0],
        filename_prefix: `arcane_arena/stage1_raw/${id}`,
      },
    },
    '8': {
      class_type: 'LoadBackgroundRemovalModel',
      inputs: {
        bg_removal_name: bgRemovalModel,
      },
    },
    '9': {
      class_type: 'RemoveBackground',
      inputs: {
        bg_removal_model: ['8', 0],
        image: ['6', 0],
        resolution: bgRemovalResolution,
      },
    },
    '10': {
      class_type: 'InvertMask',
      inputs: {
        mask: ['9', 0],
      },
    },
    '12': {
      class_type: 'JoinImageWithAlpha',
      inputs: {
        image: ['6', 0],
        alpha: ['10', 0],
      },
    },
    [STAGE1_CUTOUT_NODE_ID]: {
      class_type: 'SaveImage',
      inputs: {
        images: ['12', 0],
        filename_prefix: `arcane_arena/stage1_cutout/${id}`,
      },
    },
  };
}
