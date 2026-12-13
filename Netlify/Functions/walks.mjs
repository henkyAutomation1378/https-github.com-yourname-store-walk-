import { getStore } from "@netlify/blobs";

const json = (data, status = 200) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { "content-type": "application/json", "cache-control": "no-store" },
  });

const key = (id) => `walk-${id}`;

export default async (req) => {
  const store = getStore("store-walks");

  // Works for both /api/walks/ID and /.netlify/functions/walks/ID
  const parts = new URL(req.url).pathname.split("/").filter(Boolean);
  const id = parts[parts.indexOf("walks") + 1];

  try {
    // List walks (summaries only, so the home screen stays light)
    if (req.method === "GET" && !id) {
      const { blobs } = await store.list({ prefix: "walk-" });
      const walks = await Promise.all(blobs.map((b) => store.get(b.key, { type: "json" })));
      const summaries = walks
        .filter(Boolean)
        .map((w) => ({
          id: w.id,
          storeName: w.storeName,
          date: w.date,
          status: w.status,
          total: w.findings.length,
          openCount: w.findings.filter((f) => !f.done).length,
        }))
        .sort((a, b) => (b.date || "").localeCompare(a.date || ""));
      return json(summaries);
    }

    if (!id || !/^[a-z0-9]+$/i.test(id)) return json({ error: "Bad walk id" }, 400);

    if (req.method === "GET") {
      const walk = await store.get(key(id), { type: "json" });
      return walk ? json(walk) : json({ error: "Not found" }, 404);
    }

    if (req.method === "PUT") {
      const body = await req.json();
      if (body.id !== id || !Array.isArray(body.findings)) {
        return json({ error: "Invalid walk" }, 400);
      }
      body.updatedAt = new Date().toISOString();
      await store.setJSON(key(id), body);
      return json(body);
    }

    if (req.method === "DELETE") {
      await store.delete(key(id));
      return json({ ok: true });
    }

    return json({ error: "Method not allowed" }, 405);
  } catch (err) {
    return json({ error: err.message }, 500);
  }
};
