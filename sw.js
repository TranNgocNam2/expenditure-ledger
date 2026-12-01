/* =====================================================================
   Service worker — CHỈ dùng để nhận nội dung "Chia sẻ" từ Android.
   Không lưu bộ nhớ đệm trang (để mỗi lần cập nhật app là có bản mới ngay).
   Android gửi POST tới ./share-target -> lưu tạm vào Cache "share"
   -> chuyển về index.html?share=1 -> app đọc ra và mở form điền sẵn.
   ===================================================================== */
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (event) => event.waitUntil(self.clients.claim()));

self.addEventListener("fetch", (event) => {
  const url = new URL(event.request.url);
  if (event.request.method !== "POST" || !url.pathname.endsWith("/share-target")) return;

  event.respondWith((async () => {
    const cache = await caches.open("share");
    try {
      const form = await event.request.formData();
      const text = ["title", "text", "url"]
        .map((k) => form.get(k))
        .filter((v) => typeof v === "string" && v.trim())
        .join("\n");
      await cache.put("shared-text", new Response(text));
      const file = form.get("image");
      if (file && typeof file !== "string" && file.size) await cache.put("shared-image", new Response(file));
      else await cache.delete("shared-image");
    } catch (e) {
      await cache.put("shared-text", new Response(""));
    }
    return Response.redirect(new URL("./index.html?share=1", self.registration.scope).href, 303);
  })());
});
