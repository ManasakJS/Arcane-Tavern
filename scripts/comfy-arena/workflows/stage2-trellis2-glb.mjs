/**
 * Stage 2 Workflow Builder: TRELLIS.2 Image-to-GLB Mesh & PBR Texture Bake
 *
 * Matches ComfyUI's official 3d_pixal3d_trellis2_image_to_model.json TRELLIS.2 branch
 * while omitting Pixal3D/MoGe nodes and tuning defaults for an RTX 4060 8GB GPU.
 *
 * Output node:
 *  - Node "34" (STAGE2_SAVE_GLB_NODE_ID): SaveGLB -> outputs["3d"]
 */

export const STAGE2_SAVE_GLB_NODE_ID = '34';

export function buildStage2Trellis2Workflow({
  id,
  inputImageName,
  seed = 42,
  targetTriangles = 2400,
  textureSize = 512,
  stage2Config = {},
}) {
  const {
    unet = 'trellis_2_int8_convrot.safetensors',
    shapeVae = 'trellis_2_shape_vae_bf16.safetensors',
    textureVae = 'trellis_2_texture_vae_bf16.safetensors',
    clipVision = 'dino_v3_L_naf_fp32.safetensors',
    useUpsample = true,
    upsampleResolution = 1024,
    structureResolution = '32',
    structureSteps = 12,
    structureCfg = 7.5,
    shapeSteps = 20,
    shapeCfg = 7.5,
    upsampleSteps = 12,
    upsampleCfg = 7.5,
    textureSteps = 12,
    textureCfg = 1.0,
    samplerName = 'euler',
    scheduler = 'normal',
    upsampleScheduler = 'simple',
    remeshResolution = 512,
    remeshSignMode = 'solid',
    remeshSmoothIters = 10,
    bakeNormalMap = true,
    bakeAO = true,
    aoSamples = 32,
    uvPadding = 2,
    cropPadFactor = 1.05,
    cropBackground = '#000000',
  } = stage2Config;

  // Dynamic combo extra inputs for RemeshMesh.sign_mode
  const remeshSignInputs =
    remeshSignMode === 'udf'
      ? {
          sign_mode: 'udf',
          'sign_mode.qef': false,
          'sign_mode.drop_inverted_components': false,
          'sign_mode.drop_enclosed_components': false,
        }
      : remeshSignMode === 'sdf'
        ? {
            sign_mode: 'sdf',
            'sign_mode.qef': true,
            'sign_mode.manifold': false,
          }
        : {
            sign_mode: 'solid',
            'sign_mode.fill': 20,
            'sign_mode.qef': false,
          };

  const graph = {
    '1': {
      class_type: 'UNETLoader',
      inputs: {
        unet_name: unet,
        weight_dtype: 'default',
      },
    },
    '2': {
      class_type: 'VAELoader',
      inputs: {
        vae_name: shapeVae,
      },
    },
    '3': {
      class_type: 'VAELoader',
      inputs: {
        vae_name: textureVae,
      },
    },
    '4': {
      class_type: 'CLIPVisionLoader',
      inputs: {
        clip_name: clipVision,
      },
    },
    '5': {
      class_type: 'LoadImage',
      inputs: {
        image: inputImageName,
      },
    },
    // ComfyUI LoadImage MASK is (1 - alpha); InvertMask yields foreground=1, bg=0.
    '6': {
      class_type: 'InvertMask',
      inputs: {
        mask: ['5', 1],
      },
    },
    '7': {
      class_type: 'ImageCropToMask',
      inputs: {
        images: ['5', 0],
        masks: ['6', 0],
        width: 1024,
        height: 1024,
        pad_factor: cropPadFactor,
        grow_mask: 0,
        background: cropBackground,
      },
    },
    '8': {
      class_type: 'Trellis2Conditioning',
      inputs: {
        clip_vision_model: ['4', 0],
        image: ['7', 0],
      },
    },
    '9': {
      class_type: 'EmptyTrellis2LatentStructure',
      inputs: {
        batch_size: 1,
      },
    },
    // Structure model CFG schedule (matches official TRELLIS.2 template)
    '10': {
      class_type: 'CFGOverride',
      inputs: {
        model: ['1', 0],
        cfg: 1,
        start_percent: 0.667,
        end_percent: 1,
      },
    },
    '11': {
      class_type: 'RescaleCFG',
      inputs: {
        model: ['10', 0],
        multiplier: 0.7,
      },
    },
    '12': {
      class_type: 'ModelSamplingSD3',
      inputs: {
        model: ['11', 0],
        shift: 5,
      },
    },
    // Shape model CFG schedule (matches official TRELLIS.2 template)
    '13': {
      class_type: 'CFGOverride',
      inputs: {
        model: ['1', 0],
        cfg: 1,
        start_percent: 0.769,
        end_percent: 1,
      },
    },
    '14': {
      class_type: 'RescaleCFG',
      inputs: {
        model: ['13', 0],
        multiplier: 0.5,
      },
    },
    // Sparse structure sampling
    '15': {
      class_type: 'KSampler',
      inputs: {
        model: ['12', 0],
        seed,
        steps: structureSteps,
        cfg: structureCfg,
        sampler_name: samplerName,
        scheduler,
        positive: ['8', 0],
        negative: ['8', 1],
        latent_image: ['9', 0],
        denoise: 1,
      },
    },
    '16': {
      class_type: 'VaeDecodeStructureTrellis2',
      inputs: {
        samples: ['15', 0],
        vae: ['2', 0],
        resolution: String(structureResolution),
      },
    },
    // 512 Base shape stage
    '17': {
      class_type: 'Trellis2ShapeStage',
      inputs: {
        positive: ['8', 0],
        negative: ['8', 1],
        voxel: ['16', 0],
      },
    },
    '18': {
      class_type: 'KSampler',
      inputs: {
        model: ['14', 0],
        seed,
        steps: shapeSteps,
        cfg: shapeCfg,
        sampler_name: samplerName,
        scheduler,
        positive: ['17', 0],
        negative: ['17', 1],
        latent_image: ['17', 2],
        denoise: 1,
      },
    },
  };

  let finalShapePos = ['17', 0];
  let finalShapeNeg = ['17', 1];
  let finalShapeLatent = ['18', 0];

  if (useUpsample) {
    graph['19'] = {
      class_type: 'Trellis2UpsampleStage',
      inputs: {
        positive: ['17', 0],
        negative: ['17', 1],
        shape_latent: ['18', 0],
        vae: ['2', 0],
        target_resolution: upsampleResolution,
      },
    };
    graph['20'] = {
      class_type: 'KSampler',
      inputs: {
        model: ['14', 0],
        seed,
        steps: upsampleSteps,
        cfg: upsampleCfg,
        sampler_name: samplerName,
        scheduler: upsampleScheduler,
        positive: ['19', 0],
        negative: ['19', 1],
        latent_image: ['19', 2],
        denoise: 1,
      },
    };
    finalShapePos = ['19', 0];
    finalShapeNeg = ['19', 1];
    finalShapeLatent = ['20', 0];
  }

  // Decode shape + sample & decode PBR voxel textures
  graph['21'] = {
    class_type: 'VaeDecodeShapeTrellis',
    inputs: {
      samples: finalShapeLatent,
      vae: ['2', 0],
    },
  };
  graph['22'] = {
    class_type: 'Trellis2TextureStage',
    inputs: {
      positive: finalShapePos,
      negative: finalShapeNeg,
      shape_latent: finalShapeLatent,
    },
  };
  graph['23'] = {
    class_type: 'KSampler',
    inputs: {
      model: ['1', 0],
      seed: seed + 1,
      steps: textureSteps,
      cfg: textureCfg,
      sampler_name: samplerName,
      scheduler,
      positive: ['22', 0],
      negative: ['22', 1],
      latent_image: ['22', 2],
      denoise: 1,
    },
  };
  graph['24'] = {
    class_type: 'VaeDecodeTextureTrellis',
    inputs: {
      samples: ['23', 0],
      vae: ['3', 0],
      shape_subdivides: ['21', 1],
    },
  };

  // Mesh post-processing: Remesh -> Decimate -> Smooth -> Unwrap -> Bake -> Apply -> SaveGLB
  graph['25'] = {
    class_type: 'RemeshMesh',
    inputs: {
      mesh: ['21', 0],
      resolution: remeshResolution,
      ...remeshSignInputs,
      band: 1,
      project_back: 0,
      fix_poles: false,
      smooth_iters: remeshSmoothIters,
      drop_small_components: 0.01,
      precluster_max_verts: 20000000,
    },
  };
  graph['26'] = {
    class_type: 'DecimateMesh',
    inputs: {
      mesh: ['25', 0],
      target_face_count: targetTriangles,
      placement_mode: 'midpoint',
    },
  };
  graph['27'] = {
    class_type: 'MeshSmoothNormals',
    inputs: {
      mesh: ['26', 0],
      crease_angle: 180,
    },
  };
  graph['28'] = {
    class_type: 'UnwrapMesh',
    inputs: {
      mesh: ['27', 0],
      segmenter: 'pec',
      resolution: textureSize,
      padding: uvPadding,
      weld_distance: 0.0002,
    },
  };
  graph['29'] = {
    class_type: 'BakeTextureFromVoxel',
    inputs: {
      mesh: ['28', 0],
      voxel_colors: ['24', 0],
      reference_mesh: ['21', 0],
      texture_size: textureSize,
    },
  };

  const applyInputs = {
    mesh: ['28', 0],
    base_color: ['29', 0],
    metallic: ['29', 1],
    roughness: ['29', 2],
  };

  if (bakeNormalMap) {
    graph['30'] = {
      class_type: 'BakeNormalMapFromMesh',
      inputs: {
        low_poly: ['28', 0],
        high_poly: ['25', 0],
        resolution: textureSize,
        cage_distance: 0.05,
        ignore_backfaces: true,
      },
    };
    applyInputs.normal_map = ['30', 0];
  }

  if (bakeAO) {
    graph['31'] = {
      class_type: 'BakeAmbientOcclusion',
      inputs: {
        low_poly: ['28', 0],
        high_poly: ['25', 0],
        resolution: textureSize,
        samples: aoSamples,
        max_distance: 0.5,
        strength: 1,
        bias: 0.01,
      },
    };
    applyInputs.occlusion = ['31', 0];
  }

  graph['32'] = {
    class_type: 'ApplyTextureToMesh',
    inputs: applyInputs,
  };
  graph['33'] = {
    class_type: 'MeshSmoothNormals',
    inputs: {
      mesh: ['32', 0],
      crease_angle: 180,
    },
  };
  graph[STAGE2_SAVE_GLB_NODE_ID] = {
    class_type: 'SaveGLB',
    inputs: {
      mesh: ['33', 0],
      filename_prefix: `arcane_arena/stage2_glb/${id}`,
    },
  };

  return graph;
}
