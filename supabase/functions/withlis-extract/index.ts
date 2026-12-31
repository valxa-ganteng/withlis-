/* ==========================================================================
   Supabase Edge Function — withlis-extract
   Backend extractor: TikTok / Instagram / YouTube → video bersih + thumbnail
   + lokasi dari caption.

   Deploy:
     supabase functions deploy withlis-extract --no-verify-jwt

   Secrets (wajib untuk penyimpanan permanen ke Storage):
     supabase secrets set SUPABASE_SERVICE_ROLE_KEY=<service-role-key>

   Test:
     curl -X POST "https://<ref>.supabase.co/functions/v1/withlis-extract" \
       -H "Content-Type: application/json" \
       -d '{"url":"https://www.tiktok.com/@user/video/123"}'
   ========================================================================== */

import { handleExtract, jsonResponse } from "../../../backend/extract-core.js";

Deno.serve(async (req) => {
  // Preflight CORS
  if (req.method === "OPTIONS") {
    return new Response(null, {
      status: 204,
      headers: {
        "Access-Control-Allow-Origin": "*",
        "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
        "Access-Control-Allow-Headers": "Content-Type, Authorization, apikey, x-client-info",
      },
    });
  }

  try {
    const env = {
      SUPABASE_URL: Deno.env.get("SUPABASE_URL") || "",
      SUPABASE_SERVICE_ROLE_KEY: Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || "",
    };
    const { status, body } = await handleExtract(req, env);
    return jsonResponse(body, status);
  } catch (e) {
    return jsonResponse(
      { ok: false, reason: "internal_error", detail: String(e && e.message || e) },
      200
    );
  }
});
