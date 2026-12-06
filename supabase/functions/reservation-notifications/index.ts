import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const messages = {
  requested: {
    subject: "Ace Bar received your reservation request",
    en: "We received your reservation request. It is pending confirmation.",
    zh: "我们已收到你的预约申请，目前等待确认。",
  },
  confirmed: {
    subject: "Your Ace Bar reservation is confirmed",
    en: "Good news — your Ace Bar reservation is confirmed.",
    zh: "好消息！你的 Ace Bar 预约已确认。",
  },
  declined: {
    subject: "Update on your Ace Bar reservation",
    en: "We’re sorry, but we can’t accept this reservation.",
    zh: "很抱歉，Ace Bar 目前无法接受这次预约。",
  },
  cancelled: {
    subject: "Your Ace Bar reservation was cancelled",
    en: "Your Ace Bar reservation has been cancelled.",
    zh: "你的 Ace Bar 预约已取消。",
  },
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return new Response("Method not allowed", { status: 405, headers: cors });

  try {
    const url = Deno.env.get("SUPABASE_URL");
    const anon = Deno.env.get("SUPABASE_ANON_KEY");
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
    if (!url || !anon || !serviceKey) {
      console.error("Reservation notification configuration missing", {
        hasUrl: !!url, hasAnonKey: !!anon, hasServiceRoleKey: !!serviceKey,
      });
      throw new Error("Reservation notification Supabase configuration is incomplete");
    }
    const projectRef = (() => {
      try { return new URL(url).hostname.split(".")[0]; } catch { return "invalid-url"; }
    })();
    const admin = createClient(url, serviceKey);
    const { reservation_id, event, access_token } = await req.json();
    if (!reservation_id || !["requested", "confirmed", "declined", "cancelled"].includes(event)) {
      return new Response(JSON.stringify({ error: "Invalid request" }), { status: 400, headers: { ...cors, "Content-Type": "application/json" } });
    }

    if (event === "requested") {
      const { data: row } = await admin.from("bar_reservations").select("access_token").eq("id", reservation_id).maybeSingle();
      if (!row?.access_token || row.access_token !== access_token) {
        return new Response(JSON.stringify({ error: "Invalid reservation access token" }), { status: 403, headers: { ...cors, "Content-Type": "application/json" } });
      }
    } else {
      const auth = req.headers.get("Authorization") || "";
      const token = auth.replace(/^Bearer\\s+/i, "");
      const userClient = createClient(url, anon, { global: { headers: { Authorization: auth } } });
      const { data: userData, error: authError } = await userClient.auth.getUser(token);
      if (authError || !userData?.user) {
        console.error("Reservation notification auth validation failed", {
          projectRef, authError: authError?.message || null,
        });
        return new Response(JSON.stringify({ error: "Staff sign-in required" }), { status: 401, headers: { ...cors, "Content-Type": "application/json" } });
      }
      const { data: staff, error: staffError } = await admin
        .from("staff_users")
        .select("user_id,is_active")
        .eq("user_id", userData.user.id)
        .maybeSingle();
      console.log("Reservation staff authorization diagnostic", {
        projectRef,
        authenticatedUserId: userData.user.id,
        staffRowFound: !!staff,
        staffActive: staff?.is_active ?? null,
        staffLookupError: staffError ? {
          code: staffError.code, message: staffError.message, details: staffError.details,
        } : null,
      });
      if (staffError) {
        console.error("Staff permission lookup failed", staffError);
        return new Response(JSON.stringify({ error: "Staff permission lookup failed; check Edge Function logs", code: staffError.code || null }), { status: 500, headers: { ...cors, "Content-Type": "application/json" } });
      }
      if (!staff?.is_active) {
        return new Response(JSON.stringify({ error: "Active staff access required", authenticated_user_id: userData.user.id, project_ref: projectRef, staff_row_found: !!staff, staff_active: staff?.is_active ?? null }), { status: 403, headers: { ...cors, "Content-Type": "application/json" } });
      }
    }

    const { data: r, error } = await admin.from("bar_reservations")
      .select("id,guest_name,email,phone,reservation_date,reservation_time,party_size,notes,status")
      .eq("id", reservation_id).maybeSingle();
    if (error) {
      console.error("Reservation lookup failed", { projectRef, reservationId: reservation_id, code: error.code, message: error.message, details: error.details, hint: error.hint });
      throw new Error(`Reservation lookup failed (${error.code || "unknown"}): ${error.message}`);
    }
    if (!r) {
      console.error("Reservation row not found", { projectRef, reservationId: reservation_id });
      throw new Error(`Reservation not found in project ${projectRef} for id ${reservation_id}`);
    }

    const detail = `\\n\\nGuest: ${r.guest_name}\\nDate: ${r.reservation_date}\\nTime: ${String(r.reservation_time).slice(0,5)}\\nParty: ${r.party_size}\\nNotes: ${r.notes || "-"}`;
    const msg = messages[event];
    const results: Record<string, string> = {};

    const resendKey = Deno.env.get("RESEND_API_KEY");
    const fromEmail = Deno.env.get("RESERVATION_FROM_EMAIL");
    if (r.email && resendKey && fromEmail) {
      const response = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: { "Authorization": `Bearer ${resendKey}`, "Content-Type": "application/json" },
        body: JSON.stringify({
          from: fromEmail,
          to: [r.email],
          reply_to: "wuzhekun2964458926@gmail.com",
          subject: msg.subject,
          text: `Hi ${r.guest_name},\\n\\n${msg.en}\\n${msg.zh}${detail}\\n\\nAce Bar`,
        }),
      });
      results.email = response.ok ? "sent" : `failed: ${await response.text()}`;
    } else results.email = r.email ? "not_configured" : "no_email";

    const sid = Deno.env.get("TWILIO_ACCOUNT_SID");
    const twilioToken = Deno.env.get("TWILIO_AUTH_TOKEN");
    const fromPhone = Deno.env.get("TWILIO_FROM_NUMBER");
    if (r.phone && sid && twilioToken && fromPhone) {
      const body = new URLSearchParams({ To: r.phone, From: fromPhone, Body: `Ace Bar: ${msg.en} ${msg.zh} Date: ${r.reservation_date}, Time: ${String(r.reservation_time).slice(0,5)}, Party: ${r.party_size}.` });
      const response = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${sid}/Messages.json`, {
        method: "POST",
        headers: { "Authorization": "Basic " + btoa(`${sid}:${twilioToken}`), "Content-Type": "application/x-www-form-urlencoded" },
        body,
      });
      results.sms = response.ok ? "sent" : `failed: ${await response.text()}`;
    } else results.sms = r.phone ? "not_configured" : "no_phone";

    return new Response(JSON.stringify({ ok: true, results }), { headers: { ...cors, "Content-Type": "application/json" } });
  } catch (error) {
    return new Response(JSON.stringify({ error: error instanceof Error ? error.message : "Unexpected error" }), { status: 500, headers: { ...cors, "Content-Type": "application/json" } });
  }
});
