/* ==========================================================================
   Vercel API — /api/extract
   Alternatif backend extractor untuk Withlis (kalau Edge Function tidak
   dipakai). Logika inti sama persis dengan Edge Function (extract-core.js).

   Deploy:
     1. letakkan repo ini (atau folder backend/) di Vercel
     2. set environment variables:
          SUPABASE_URL=https://<ref>.supabase.co
          SUPABASE_SERVICE_ROLE_KEY=<service-role-key>
          (opsional) WITHGIS_AI_KEY=...  → parser AI lokasi

   Test:
     curl "https://<domain>.vercel.app/api/extract?url=https://..."
   ========================================================================== */

import { handleExtract, jsonResponse } from "../backend/extract-core.js";

export default async function handler(req, res) {
  if (req.method === "OPTIONS") {
    res.setHeader("Access-Control-Allow-Origin", "*");
    res.setHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
    res.setHeader("Access-Control-Allow-Headers", "Content-Type, Authorization, apikey");
    return res.status(204).end();
  }

  try {
    const env = {
      SUPABASE_URL: process.env.SUPABASE_URL || "",
      SUPABASE_SERVICE_ROLE_KEY: process.env.SUPABASE_SERVICE_ROLE_KEY || "",
    };
    const out = await handleExtract(req, env);
    res.setHeader("Access-Control-Allow-Origin", "*");
    const status = out && out.status ? out.status : 200;
    const payload = out && out.body ? out.body : out;
    return res.status(status).json(payload);
  } catch (e) {
    return res.status(200).json({
      ok: false,
      reason: "internal_error",
      detail: String((e && e.message) || e),
    });
  }
}
