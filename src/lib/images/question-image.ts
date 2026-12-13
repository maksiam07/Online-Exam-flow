import sharp from "sharp";

/**
 * Question pictures: every upload is decoded and re-encoded here, so what is stored and served
 * is always a plain WebP image of bounded size, upright, and without metadata (phone photos
 * carry EXIF such as GPS position). Nothing the uploader sent is kept as-is.
 */
export const QUESTION_IMAGE_LIMITS = {
  /** Largest upload accepted. The editor shrinks big photos first; Vercel caps requests at 4.5 MB. */
  maxUploadBytes: 4 * 1024 * 1024,
  /** Longest side after re-encoding. */
  maxDimension: 1600,
  /** Refuse "decompression bombs" before decoding them. */
  maxInputPixels: 40_000_000,
  /** Stored size ceiling (also a CHECK constraint). */
  maxStoredBytes: 2 * 1024 * 1024,
} as const;

/**
 * Students' photos of handwritten answers: same rules, but a little larger so handwriting on a
 * full page stays readable.
 */
export const ANSWER_PHOTO_LIMITS = {
  ...QUESTION_IMAGE_LIMITS,
  maxDimension: 2000,
} as const;

/** Formats sharp decodes that a teacher would upload. SVG is refused (it is a document, not a picture). */
const ACCEPTED_FORMATS = new Set(["jpeg", "png", "webp", "gif", "avif", "tiff"]);

export type ProcessedQuestionImage = {
  data: Buffer;
  width: number;
  height: number;
  sizeBytes: number;
};

export type ProcessImageResult =
  { ok: true; image: ProcessedQuestionImage } | { ok: false; error: string };

const UNREADABLE = "This file is not a picture that can be read. Use a JPG, PNG or WebP image.";

export function processQuestionImage(input: Uint8Array): Promise<ProcessImageResult> {
  return processUploadedImage(input, QUESTION_IMAGE_LIMITS.maxDimension);
}

export function processAnswerPhoto(input: Uint8Array): Promise<ProcessImageResult> {
  return processUploadedImage(input, ANSWER_PHOTO_LIMITS.maxDimension);
}

async function processUploadedImage(
  input: Uint8Array,
  maxDimension: number,
): Promise<ProcessImageResult> {
  if (input.byteLength === 0) return { ok: false, error: "The file is empty." };
  if (input.byteLength > QUESTION_IMAGE_LIMITS.maxUploadBytes) {
    return { ok: false, error: "The picture is larger than 4 MB." };
  }
  const options = { limitInputPixels: QUESTION_IMAGE_LIMITS.maxInputPixels, animated: false };

  let format: string | undefined;
  try {
    format = (await sharp(input, options).metadata()).format;
  } catch {
    return { ok: false, error: UNREADABLE };
  }
  if (format === "heif") {
    return {
      ok: false,
      error:
        "HEIC photos cannot be read here. Choose the photo as JPG, or take a screenshot of it.",
    };
  }
  if (!format || !ACCEPTED_FORMATS.has(format)) return { ok: false, error: UNREADABLE };

  try {
    const { data, info } = await sharp(input, options)
      .rotate() // upright according to EXIF orientation; metadata itself is not copied
      .resize({
        width: maxDimension,
        height: maxDimension,
        fit: "inside",
        withoutEnlargement: true,
      })
      .webp({ quality: 82 })
      .toBuffer({ resolveWithObject: true });
    if (data.byteLength > QUESTION_IMAGE_LIMITS.maxStoredBytes) {
      return { ok: false, error: "The picture is too detailed to store. Try a smaller one." };
    }
    return {
      ok: true,
      image: { data, width: info.width, height: info.height, sizeBytes: data.byteLength },
    };
  } catch {
    return { ok: false, error: UNREADABLE };
  }
}
