export async function preparePhoto(file: File, edge = 2048) {
  if (
    file.size > 12 * 1024 * 1024 ||
    !["image/jpeg", "image/png", "image/webp"].includes(file.type)
  )
    throw Error("Chọn JPEG, PNG hoặc WebP dưới 12 MB.");
  const bitmap = await createImageBitmap(file).catch(() => {
    throw Error("Không đọc được ảnh này.");
  });
  try {
    if (Math.min(bitmap.width, bitmap.height) < 200)
      throw Error("Cạnh ngắn của ảnh cần ít nhất 200 px.");
    const scale = Math.min(1, edge / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(bitmap.width * scale);
    canvas.height = Math.round(bitmap.height * scale);
    const ctx = canvas.getContext("2d");
    if (!ctx) throw Error("Không thể xử lý ảnh trên trình duyệt này.");
    ctx.fillStyle = "white";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    const jpg = canvas.toDataURL("image/jpeg", 0.93);
    return jpg.length > 2_400_000 ? canvas.toDataURL("image/jpeg", 0.82) : jpg;
  } finally {
    bitmap.close();
  }
}

// Personal photos are local and opt-in. Never put them in the session JSON or look records.
export async function localPhoto(
  owner: string,
  change?: string | null,
): Promise<string> {
  return new Promise((resolve, reject) => {
    const open = indexedDB.open("nep-photos", 1);
    open.onupgradeneeded = () => open.result.createObjectStore("profiles");
    open.onerror = () => reject(open.error);
    open.onsuccess = () => {
      const db = open.result;
      const tx = db.transaction(
        "profiles",
        change === undefined ? "readonly" : "readwrite",
      );
      const photos = tx.objectStore("profiles");
      const read = change === undefined ? photos.get(owner) : null;
      if (change === null) photos.delete(owner);
      else if (change !== undefined) photos.put(change, owner);
      tx.oncomplete = () => {
        resolve(read?.result ?? "");
        db.close();
      };
      tx.onabort = () => {
        reject(tx.error);
        db.close();
      };
    };
  });
}
