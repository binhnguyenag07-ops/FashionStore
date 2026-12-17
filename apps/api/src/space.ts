import { NotFoundException, ServiceUnavailableException } from "@nestjs/common";
import { normalizePhoto } from "./photos";

const origin = "https://fashn-ai-fashn-vton-1-5.hf.space";
const api = origin + "/gradio_api";
type Garment = { category: "tops" | "bottoms"; image: string };
type State =
  | { status: "processing" }
  | { status: "completed"; image: string }
  | { error: string };
const jobs = new Map<string, State>();
const busy = "Hugging Face đang bận hoặc đã hết hạn mức GPU. Hãy thử lại sau.";

async function request(
  url: string,
  signal: AbortSignal,
  body?: FormData | string,
) {
  const target = new URL(url);
  const token = process.env.HF_TOKEN?.trim();
  if (
    !token ||
    target.origin !== origin ||
    !target.pathname.startsWith("/gradio_api/")
  )
    throw Error();
  const headers = new Headers({ Authorization: "Bearer " + token });
  if (typeof body === "string") headers.set("Content-Type", "application/json");
  const response = await fetch(target.href, {
    method: body ? "POST" : "GET",
    body,
    headers,
    redirect: "error",
    signal,
  });
  if (response.status === 401 || response.status === 403)
    throw new ServiceUnavailableException(
      "Hugging Face từ chối truy cập. Kiểm tra HF_TOKEN và quyền truy cập Space.",
    );
  if (!response.ok)
    throw new ServiceUnavailableException(
      response.status === 429
        ? busy
        : "Hugging Face chưa xử lý được yêu cầu. Hãy thử lại sau.",
    );
  return response;
}

// Gradio sends heartbeat events followed by a complete/error event. Records can
// span chunks and the server may leave the stream open after the result.
async function resultFile(response: Response) {
  if (!response.body) throw Error();
  const decoder = new TextDecoder();
  let pending = "";
  for await (const chunk of response.body) {
    pending += decoder.decode(chunk, { stream: true });
    if (pending.length > 100000) throw Error();
    const records = pending.split(/\r?\n\r?\n/);
    pending = records.pop()!;
    for (const record of records) {
      const event = /^event:\s*(\w+)/m.exec(record)?.[1];
      if (event === "error") throw new ServiceUnavailableException(busy);
      if (event !== "complete") continue;
      const data = /^data: *(.*)$/m.exec(record)?.[1];
      if (!data) throw Error();
      const file = JSON.parse(data)?.[0];
      const url = new URL(file.url || api + "/file=" + file.path, origin);
      if (
        url.origin !== origin ||
        !url.pathname.startsWith("/gradio_api/file=")
      )
        throw Error();
      return url.href;
    }
  }
  throw Error();
}

async function tryOn(person: string, garment: Garment, signal: AbortSignal) {
  const form = new FormData();
  for (const [name, value] of [
    ["person", person],
    ["garment", garment.image],
  ]) {
    form.append(
      "files",
      new Blob([Buffer.from(value, "base64")], { type: "image/jpeg" }),
      name + ".jpg",
    );
  }
  const paths = await (await request(api + "/upload", signal, form)).json();
  if (
    !Array.isArray(paths) ||
    paths.length !== 2 ||
    !paths.every((p) => typeof p === "string" && p.startsWith("/"))
  )
    throw Error();
  const files = paths.map((path) => ({
    path,
    meta: { _type: "gradio.FileData" },
  }));
  const endpoint = api + "/call/try_on";
  const payload = JSON.stringify({
    data: [...files, garment.category, "flat-lay", 50, 1.5, 42, true],
  });
  const { event_id } = await (await request(endpoint, signal, payload)).json();
  if (typeof event_id !== "string" || !/^[\w-]{1,128}$/.test(event_id))
    throw Error();
  const url = await resultFile(
    await request(endpoint + "/" + event_id, signal),
  );
  const output = await request(url, signal);
  if (!output.body) throw Error();
  const chunks: Uint8Array[] = [];
  let size = 0;
  for await (const chunk of output.body) {
    size += chunk.length;
    if (size > 4400000) throw Error();
    chunks.push(chunk);
  }
  return normalizePhoto(
    "data:image/jpeg;base64," + Buffer.concat(chunks).toString("base64"),
  );
}

export function startSpaceJob(id: string, person: string, garments: Garment[]) {
  jobs.set(id, { status: "processing" });
  const signal = AbortSignal.timeout(300000);
  async function render() {
    let image = person;
    for (const garment of garments) image = await tryOn(image, garment, signal);
    return "data:image/jpeg;base64," + image;
  }
  void render()
    .then(
      (image) => jobs.set(id, { status: "completed", image }),
      (err) =>
        jobs.set(id, {
          error:
            err instanceof ServiceUnavailableException
              ? err.message
              : "Chưa nhận được ảnh hợp lệ từ Hugging Face. Kiểm tra kết nối và thử lại.",
        }),
    )
    .finally(() => {
      setTimeout(() => jobs.delete(id), 600000).unref();
    });
}

export function spaceStatus(id: string) {
  const job = jobs.get(id);
  if (!job)
    throw new NotFoundException(
      "Ảnh đã hết hạn hoặc máy chủ đã khởi động lại.",
    );
  if ("error" in job) throw new ServiceUnavailableException(job.error);
  return job;
}
