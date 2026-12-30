export interface Image {
  readonly data: Uint8Array | Uint8ClampedArray
  readonly width: number
  readonly height: number
}
export interface Prepared {
  compare(candidate: Image): number
  compareMany(candidates: readonly Image[]): Float64Array
  dispose(): void
}
export declare function ssim(original: Image, candidate: Image): number
export declare function prepare(original: Image): Prepared
export declare function init(bytes: BufferSource): Promise<void>
