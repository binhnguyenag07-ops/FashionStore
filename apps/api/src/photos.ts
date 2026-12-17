import sharp from "sharp";
import {
  BadRequestException,
  ServiceUnavailableException,
} from "@nestjs/common";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { templates, type Style } from "../../../packages/domain/model";

export function photoProvider() {
  const name = process.env.AI_PROVIDER?.trim() || "huggingface";
  if (name === "huggingface" && process.env.HF_TOKEN?.trim()) return name;
  if (name === "fashn" && process.env.FASHN_API_KEY?.trim()) return name;
  return null;
}

// Decode only raster input, normalize orientation and strip metadata before sharing.
export async function normalizePhoto(value: unknown, edge = 2048) {
  if (
    typeof value !== "string" ||
    value.length > 6_000_000 ||
    !/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/]+=*$/.test(value)
  )
    throw new BadRequestException("Chọn ảnh JPEG, PNG hoặc WebP hợp lệ.");
  try {
    const data = Buffer.from(value.slice(value.indexOf(",") + 1), "base64");
    const image = sharp(data, { limitInputPixels: 24000000, failOn: "error" });
    const meta = await image.metadata();
    if (
      !["jpeg", "png", "webp"].includes(meta.format) ||
      Math.min(meta.width, meta.height) < 200 ||
      Math.max(meta.width, meta.height) >
        6 * Math.min(meta.width, meta.height) ||
      (meta.pages ?? 1) > 1
    )
      throw Error();
    const result = await image
      .rotate()
      .resize(edge, edge, { fit: "inside", withoutEnlargement: true })
      .flatten({ background: "white" })
      .jpeg({ quality: 94 })
      .toBuffer();
    return result.toString("base64");
  } catch {
    throw new BadRequestException(
      "Ảnh không đọc được hoặc quá nhỏ. Hãy chọn ảnh rõ, mỗi cạnh ít nhất 200 px.",
    );
  }
}

type Reference = { style: Style; color: string; image?: string };
export async function productSheet(refs: Reference[]) {
  const panels = await Promise.all(
    refs.map(async ({ style, color, image }, i) => {
      const index = templates[style].palette.indexOf(color);
      const data = image
        ? Buffer.from(image, "base64")
        : await readFile(
            join(
              process.cwd(),
              "apps/web/public/garments",
              style + "-" + index + ".png",
            ),
          );
      const input = await sharp(data)
        .flatten({ background: "white" })
        .trim({ threshold: 12 })
        .resize(1200, refs.length === 1 ? 1600 : 984, {
          fit: "contain",
          background: "white",
        })
        .png()
        .toBuffer();
      return { input, left: 0, top: i * 984 };
    }),
  );
  return (
    await sharp({
      create: {
        width: 1200,
        height: refs.length === 1 ? 1600 : 1968,
        channels: 3,
        background: "white",
      },
    })
      .composite(panels)
      .jpeg({ quality: 95 })
      .toBuffer()
  ).toString("base64");
}
export async function provider(path: string, body?: object) {
  const key = process.env.FASHN_API_KEY?.trim();
  if (!key)
    throw new ServiceUnavailableException("Máy chủ chưa bật thử đồ bằng ảnh.");
  let result;
  try {
    const res = await fetch("https://api.fashn.ai/v1/" + path, {
      method: body ? "POST" : "GET",
      headers: {
        Authorization: "Bearer " + key,
        "Content-Type": "application/json",
      },
      redirect: "error",
      signal: AbortSignal.timeout(24000),
      body: body ? JSON.stringify(body) : undefined,
    });
    if (!res.ok) {
      const message: Record<number, string> = {
        401: "Hãy kiểm tra API key trên máy chủ.",
        402: "Tài khoản FASHN đã hết credit.",
        429: "FASHN đang giới hạn lượt thử. Hãy thử lại sau.",
        422: "Ảnh chưa phù hợp. Hãy chọn ảnh toàn thân rõ hơn.",
      };
      throw new ServiceUnavailableException(
        message[res.status] ?? "Dịch vụ thử đồ đang bận. Vui lòng thử lại sau.",
      );
    }
    result = await res.json();
  } catch (error) {
    if (error instanceof ServiceUnavailableException) throw error;
    throw new ServiceUnavailableException(
      "Chưa nhận được phản hồi từ FASHN. Kiểm tra kết nối trước khi thử lại.",
    );
  }
  if (!result || result.error || result.status === "failed")
    throw new BadRequestException(
      "Không tạo được ảnh. Hãy dùng ảnh chính diện của một người và ảnh sản phẩm rõ nét.",
    );
  return result;
}
export function tryOnInputs(person: string, clothes: string, parts: string) {
  return {
    model_name: "tryon-max",
    inputs: {
      model_image: "data:image/jpeg;base64," + person,
      product_image: "data:image/jpeg;base64," + clothes,
      prompt:
        "Replace only the " +
        parts +
        " with the corresponding clothing shown in the product reference. Keep the same face, hair, skin tone, body proportions, pose, camera framing, lighting, background, and all other garments unchanged. Preserve fabric texture, garment details and color.",
      resolution: "2k",
      generation_mode: "quality",
      num_images: 1,
      output_format: "jpeg",
      return_base64: true,
    },
  };
}
