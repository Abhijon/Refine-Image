import * as tf from '@tensorflow/tfjs';
import * as blazeface from '@tensorflow-models/blazeface';

export interface FaceData {
  x: number;
  y: number;
  w: number;
  h: number;
  dataUrl: string;
}

export interface PrivacyResult {
  blob: Blob;
  faces: FaceData[];
}

export class PrivacyAgent {
  private static model: blazeface.BlazeFaceModel | null = null;

  static async init() {
    if (!this.model) {
      await tf.ready();
      this.model = await blazeface.load();
    }
  }

  /**
   * Detects faces on a given image element.
   */
  static async detectFaces(img: HTMLImageElement | HTMLCanvasElement): Promise<any[]> {
    await this.init();
    return await this.model!.estimateFaces(img, false);
  }

  static async processImage(file: File): Promise<PrivacyResult> {
    await this.init();

    const img = await this.loadImage(file);
    const predictions = await this.model!.estimateFaces(img, false);

    const canvas = document.createElement('canvas');
    canvas.width = img.width;
    canvas.height = img.height;
    const ctx = canvas.getContext('2d');

    if (!ctx) throw new Error("Could not initialize privacy engine context.");

    ctx.drawImage(img, 0, 0);

    const faces: FaceData[] = [];

    predictions.forEach((prediction: any) => {
      const start = prediction.topLeft as [number, number];
      const end = prediction.bottomRight as [number, number];
      
      const width = end[0] - start[0];
      const height = end[1] - start[1];

      // Extract original face patch before redaction
      const faceCanvas = document.createElement('canvas');
      faceCanvas.width = width;
      faceCanvas.height = height;
      const faceCtx = faceCanvas.getContext('2d')!;
      faceCtx.drawImage(img, start[0], start[1], width, height, 0, 0, width, height);
      
      faces.push({
        x: start[0],
        y: start[1],
        w: width,
        h: height,
        dataUrl: faceCanvas.toDataURL('image/png')
      });

      this.applyPremiumRedaction(ctx, start[0], start[1], width, height);
    });

    const blob = await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob((b) => {
        if (b) resolve(b);
        else reject(new Error("Privacy processing failed."));
      }, file.type);
    });

    return { blob, faces };
  }

  private static loadImage(file: File): Promise<HTMLImageElement> {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = (e) => {
        const img = new Image();
        img.onload = () => resolve(img);
        img.onerror = reject;
        img.src = e.target?.result as string;
      };
      reader.readAsDataURL(file);
    });
  }

  /**
   * Applies a heavy pixelation effect to make identity completely invisible.
   */
  private static applyPremiumRedaction(
    ctx: CanvasRenderingContext2D, 
    x: number, 
    y: number, 
    w: number, 
    h: number
  ) {
    // Large pixel size for absolute invisibility
    const pixelSize = Math.max(15, Math.floor(w / 8));
    
    const tempCanvas = document.createElement('canvas');
    tempCanvas.width = w;
    tempCanvas.height = h;
    const tempCtx = tempCanvas.getContext('2d')!;
    
    // Disable smoothing to get sharp, solid blocks
    tempCtx.imageSmoothingEnabled = false;
    ctx.imageSmoothingEnabled = false;

    // Draw scaled down and then back up to create the block effect
    tempCtx.drawImage(ctx.canvas, x, y, w, h, 0, 0, w / pixelSize, h / pixelSize);
    ctx.drawImage(tempCanvas, 0, 0, w / pixelSize, h / pixelSize, x, y, w, h);
    
    ctx.imageSmoothingEnabled = true;
  }
}
