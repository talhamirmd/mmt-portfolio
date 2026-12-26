import type { ShapeData } from './cloud';
import type { FaceExtras } from './face';

export type ShapeName = 'galaxy' | 'earth' | 'face' | 'cap' | 'satellite' | 'planet' | 'network' | 'shield' | 'moon';

/** Built in the order the visitor meets them. */
export const SHAPES: readonly ShapeName[] = ['galaxy', 'earth', 'moon', 'face', 'cap', 'satellite', 'planet', 'network', 'shield'];

export interface BuildRequest {
  count: number;
  moonCount: number;
  meshUrl: string;
  landUrl: string;
}

export type BuildMessage =
  | { type: 'shape'; name: ShapeName; data: ShapeData; extras?: FaceExtras; sparks?: Float32Array }
  | { type: 'error'; message: string };
