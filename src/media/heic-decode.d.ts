declare module 'heic-decode' {
  interface HeicImage {
    width: number;
    height: number;
    /** RGBA pixels, already rotated the way the photo should be shown. */
    decode(): Promise<{
      width: number;
      height: number;
      data: Uint8ClampedArray;
    }>;
  }

  function decode(input: {
    buffer: Uint8Array;
  }): Promise<{ width: number; height: number; data: Uint8ClampedArray }>;

  namespace decode {
    function all(input: {
      buffer: Uint8Array;
    }): Promise<HeicImage[] & { dispose(): void }>;
  }

  export = decode;
}
