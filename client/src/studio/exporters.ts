import * as THREE from 'three';
import { GLTFExporter } from 'three/examples/jsm/exporters/GLTFExporter.js';
import { OBJExporter } from 'three/examples/jsm/exporters/OBJExporter.js';
import { STLExporter } from 'three/examples/jsm/exporters/STLExporter.js';

export type ExportFormat = 'glb' | 'obj' | 'stl';

function sanitizeFileName(name: string): string {
  const cleaned = name
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9_-]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .toLowerCase();
  return cleaned || 'pieza_construct3d';
}

function triggerDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function hasExportableGeometry(group: THREE.Group): boolean {
  let found = false;
  group.traverse((obj) => {
    if ((obj as THREE.Mesh).isMesh) {
      found = true;
    }
  });
  return found;
}

export function exportAsGLB(group: THREE.Group, baseName: string): Promise<void> {
  return new Promise((resolve, reject) => {
    if (!hasExportableGeometry(group)) {
      reject(new Error('No hay geometría visible para exportar.'));
      return;
    }

    const exporter = new GLTFExporter();
    group.updateMatrixWorld(true);

    exporter.parse(
      group,
      (result) => {
        if (result instanceof ArrayBuffer) {
          const blob = new Blob([result], { type: 'model/gltf-binary' });
          triggerDownload(blob, `${sanitizeFileName(baseName)}.glb`);
          resolve();
        } else {
          const json = JSON.stringify(result, null, 2);
          const blob = new Blob([json], { type: 'application/json' });
          triggerDownload(blob, `${sanitizeFileName(baseName)}.gltf`);
          resolve();
        }
      },
      (error) => {
        reject(error instanceof Error ? error : new Error('Error al exportar el modelo GLB.'));
      },
      { binary: true }
    );
  });
}

export function exportAsOBJ(group: THREE.Group, baseName: string): Promise<void> {
  return new Promise((resolve, reject) => {
    if (!hasExportableGeometry(group)) {
      reject(new Error('No hay geometría visible para exportar.'));
      return;
    }

    try {
      const exporter = new OBJExporter();
      group.updateMatrixWorld(true);
      const output = exporter.parse(group);
      const blob = new Blob([output], { type: 'text/plain;charset=utf-8' });
      triggerDownload(blob, `${sanitizeFileName(baseName)}.obj`);
      resolve();
    } catch (error) {
      reject(error instanceof Error ? error : new Error('Error al exportar el modelo OBJ.'));
    }
  });
}

export function exportAsSTL(group: THREE.Group, baseName: string): Promise<void> {
  return new Promise((resolve, reject) => {
    if (!hasExportableGeometry(group)) {
      reject(new Error('No hay geometría visible para exportar.'));
      return;
    }

    try {
      const exporter = new STLExporter();
      group.updateMatrixWorld(true);
      const result = exporter.parse(group, { binary: true });
      let blobPart: BlobPart;
      if (result instanceof DataView) {
        const copy = new Uint8Array(result.byteLength);
        copy.set(
          new Uint8Array(result.buffer, result.byteOffset, result.byteLength)
        );
        blobPart = copy;
      } else {
        blobPart = result;
      }
      const blob = new Blob([blobPart], { type: 'application/octet-stream' });
      triggerDownload(blob, `${sanitizeFileName(baseName)}.stl`);
      resolve();
    } catch (error) {
      reject(error instanceof Error ? error : new Error('Error al exportar el modelo STL.'));
    }
  });
}

export async function exportScene(
  group: THREE.Group,
  format: ExportFormat,
  baseName: string
): Promise<void> {
  if (format === 'glb') {
    return exportAsGLB(group, baseName);
  }
  if (format === 'obj') {
    return exportAsOBJ(group, baseName);
  }
  return exportAsSTL(group, baseName);
}
