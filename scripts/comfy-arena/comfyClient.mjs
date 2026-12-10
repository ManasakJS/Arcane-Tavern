/**
 * ComfyUI HTTP API Client for Arcane Tavern 3D Arena Pipeline
 * Targets ComfyUI Desktop server on http://127.0.0.1:8188
 */

import fs from 'node:fs';
import path from 'node:path';

export const DEFAULT_COMFY_URL = process.env.COMFY_URL || 'http://127.0.0.1:8188';

export class ComfyClient {
  constructor(baseUrl = DEFAULT_COMFY_URL) {
    this.baseUrl = baseUrl.replace(/\/+$/, '');
  }

  async checkHealth() {
    const res = await fetch(`${this.baseUrl}/system_stats`);
    if (!res.ok) {
      throw new Error(`ComfyUI /system_stats failed: HTTP ${res.status}`);
    }
    return res.json();
  }

  async getObjectInfo(nodeType) {
    const endpoint = nodeType
      ? `${this.baseUrl}/object_info/${encodeURIComponent(nodeType)}`
      : `${this.baseUrl}/object_info`;
    const res = await fetch(endpoint);
    if (!res.ok) {
      throw new Error(`ComfyUI /object_info failed: HTTP ${res.status}`);
    }
    return res.json();
  }

  async queuePrompt(promptGraph, clientId = 'arcane-arena-pipeline') {
    const res = await fetch(`${this.baseUrl}/prompt`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ prompt: promptGraph, client_id: clientId }),
    });
    const text = await res.text();
    if (!res.ok) {
      throw new Error(`ComfyUI /prompt rejected (${res.status}): ${text}`);
    }
    const json = JSON.parse(text);
    if (json.node_errors && Object.keys(json.node_errors).length > 0) {
      throw new Error(`ComfyUI node_errors: ${JSON.stringify(json.node_errors)}`);
    }
    return json.prompt_id;
  }

  async waitForPrompt(promptId, { pollMs = 1000, timeoutMs = 600_000 } = {}) {
    const started = Date.now();
    while (Date.now() - started < timeoutMs) {
      const res = await fetch(`${this.baseUrl}/history/${encodeURIComponent(promptId)}`);
      if (!res.ok) {
        throw new Error(`ComfyUI /history/${promptId} failed: HTTP ${res.status}`);
      }
      const data = await res.json();
      const entry = data[promptId];
      if (entry) {
        const status = entry.status || {};
        if (status.status_str === 'error') {
          const messages = (status.messages || [])
            .filter(([kind]) => kind === 'execution_error')
            .map(([, payload]) => `${payload?.node_type || '?'}: ${payload?.exception_message || JSON.stringify(payload)}`);
          throw new Error(`ComfyUI execution error for ${promptId}: ${messages.join(' | ') || JSON.stringify(status)}`);
        }
        if (status.completed || (entry.outputs && Object.keys(entry.outputs).length > 0)) {
          return entry;
        }
      }
      await new Promise((r) => setTimeout(r, pollMs));
    }
    throw new Error(`Timed out after ${timeoutMs}ms waiting for prompt ${promptId}`);
  }

  async downloadOutputFile(fileInfo, destPath) {
    const params = new URLSearchParams({
      filename: fileInfo.filename,
      subfolder: fileInfo.subfolder || '',
      type: fileInfo.type || 'output',
    });
    const res = await fetch(`${this.baseUrl}/view?${params.toString()}`);
    if (!res.ok) {
      throw new Error(`Failed downloading output ${fileInfo.filename}: HTTP ${res.status}`);
    }
    const buf = Buffer.from(await res.arrayBuffer());
    fs.mkdirSync(path.dirname(destPath), { recursive: true });
    fs.writeFileSync(destPath, buf);
    return destPath;
  }

  async uploadImage(filePath, subfolder = 'arcane_arena', overwrite = true) {
    const bytes = fs.readFileSync(filePath);
    const filename = path.basename(filePath);
    const form = new FormData();
    form.append('image', new Blob([bytes], { type: 'image/png' }), filename);
    form.append('subfolder', subfolder);
    form.append('type', 'input');
    form.append('overwrite', overwrite ? 'true' : 'false');

    const res = await fetch(`${this.baseUrl}/upload/image`, {
      method: 'POST',
      body: form,
    });
    if (!res.ok) {
      const errText = await res.text();
      throw new Error(`ComfyUI /upload/image failed (${res.status}): ${errText}`);
    }
    return res.json();
  }

  async freeMemory() {
    const res = await fetch(`${this.baseUrl}/free`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ unload_models: true, free_memory: true }),
    });
    if (!res.ok) {
      throw new Error(`ComfyUI /free failed: HTTP ${res.status}`);
    }
  }
}
