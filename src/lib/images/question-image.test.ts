import sharp from "sharp";
import { describe, expect, it } from "vitest";
import { QUESTION_IMAGE_LIMITS, processQuestionImage } from "./question-image";
import { questionImageSrc, toQuestionImageView } from "./question-image-view";

function solid(width: number, height: number) {
  return sharp({ create: { width, height, channels: 3, background: "#1d4ed8" } });
}

describe("processQuestionImage", () => {
  it("re-encodes to WebP and shrinks the longest side to 1600 px", async () => {
    const input = await solid(3200, 1000).png().toBuffer();
    const result = await processQuestionImage(input);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.image.width).toBe(1600);
    expect(result.image.height).toBe(500);
    expect(result.image.sizeBytes).toBe(result.image.data.byteLength);
    expect((await sharp(result.image.data).metadata()).format).toBe("webp");
  });

  it("never enlarges small pictures", async () => {
    const result = await processQuestionImage(await solid(300, 200).jpeg().toBuffer());
    expect(result.ok && [result.image.width, result.image.height]).toEqual([300, 200]);
  });

  it("removes EXIF metadata such as camera details", async () => {
    const input = await solid(400, 300)
      .jpeg()
      .withExif({ IFD0: { Make: "PhoneMaker", Copyright: "Someone" } })
      .toBuffer();
    expect((await sharp(input).metadata()).exif).toBeDefined();
    const result = await processQuestionImage(input);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect((await sharp(result.image.data).metadata()).exif).toBeUndefined();
  });

  it("turns sideways phone photos upright", async () => {
    // 400 x 200 stored, EXIF orientation 6 = rotate 90° when displayed.
    const input = await solid(400, 200).jpeg().withMetadata({ orientation: 6 }).toBuffer();
    const result = await processQuestionImage(input);
    expect(result.ok && [result.image.width, result.image.height]).toEqual([200, 400]);
  });

  it("refuses files that are not pictures, SVG documents and empty or oversized files", async () => {
    const notImage = new TextEncoder().encode("<html><script>alert(1)</script></html>");
    expect(await processQuestionImage(notImage)).toMatchObject({ ok: false });

    const svg = new TextEncoder().encode(
      '<svg xmlns="http://www.w3.org/2000/svg" width="10" height="10"><rect width="10" height="10"/></svg>',
    );
    expect(await processQuestionImage(svg)).toMatchObject({ ok: false });

    expect(await processQuestionImage(new Uint8Array(0))).toEqual({
      ok: false,
      error: "The file is empty.",
    });
    const huge = new Uint8Array(QUESTION_IMAGE_LIMITS.maxUploadBytes + 1);
    expect(await processQuestionImage(huge)).toEqual({
      ok: false,
      error: "The picture is larger than 4 MB.",
    });
  });
});

describe("questionImageSrc", () => {
  it("points at the access-checked route", () => {
    expect(questionImageSrc("abc123")).toBe("/api/question-images/abc123");
    expect(questionImageSrc("a/b")).toBe("/api/question-images/a%2Fb");
  });

  it("describes a snapshot picture for the page, or nothing", () => {
    expect(toQuestionImageView({ id: "i1", alt: "A circuit", width: 800, height: 600 })).toEqual({
      src: "/api/question-images/i1",
      alt: "A circuit",
      width: 800,
      height: 600,
    });
    expect(toQuestionImageView(null)).toBeNull();
  });
});
