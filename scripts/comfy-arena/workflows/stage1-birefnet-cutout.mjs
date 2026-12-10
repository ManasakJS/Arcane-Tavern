/**
 * Stage 1 BiRefNet Cutout Workflow Builder
 * Used for `hero` concept assets (or standalone cutouts):
 *   LoadImage -> LoadBackgroundRemovalModel -> RemoveBackground -> InvertMask -> JoinImageWithAlpha -> SaveImage
 *
 * Output node:
 *  - Node "6": Transparent RGBA cutout (arcane_arena/stage1_cutout/<id>)
 */

export const STAGE1_BIREFNET_CUTOUT_NODE_ID = '6';

export function buildStage1BirefnetCutoutWorkflow({
  id,
  inputImageName,
  bgRemovalModel = 'birefnet.safetensors',
  resolution = 1024,
}) {
  return {
    '1': {
      class_type: 'LoadImage',
      inputs: {
        image: inputImageName,
      },
    },
    '2': {
      class_type: 'LoadBackgroundRemovalModel',
      inputs: {
        bg_removal_name: bgRemovalModel,
      },
    },
    '3': {
      class_type: 'RemoveBackground',
      inputs: {
        bg_removal_model: ['2', 0],
        image: ['1', 0],
        resolution,
      },
    },
    '4': {
      class_type: 'InvertMask',
      inputs: {
        mask: ['3', 0],
      },
    },
    '5': {
      class_type: 'JoinImageWithAlpha',
      inputs: {
        image: ['1', 0],
        alpha: ['4', 0],
      },
    },
    [STAGE1_BIREFNET_CUTOUT_NODE_ID]: {
      class_type: 'SaveImage',
      inputs: {
        images: ['5', 0],
        filename_prefix: `arcane_arena/stage1_cutout/${id}`,
      },
    },
  };
}
