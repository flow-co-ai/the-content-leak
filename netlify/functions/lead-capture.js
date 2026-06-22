// Monday.com board 8122098964 — column IDs confirmed from dental magnet on same board
const BOARD_ID = "8122098964";
const GROUP_ID  = "new_group_mkm87t4c";

// Source labels known to exist as status options on this board
const SOURCE_LABELS = new Set([
  "apollo","meta","youtube","referral","personal","unknown",
  "Website","website","ig","Guidebook","cold_email","tiktok",
  "Meta","google","Cold Call","Facebook_Mobile_Feed","fb"
]);

function normalizeSource(raw) {
  if (!raw) return null;
  const s = String(raw).toLowerCase();
  if (s === "instagram") return "ig";
  if (s === "facebook" || s === "fb") return "fb";
  return raw;
}

exports.handler = async function (event) {
  const cors = {
    "Access-Control-Allow-Origin":  "*",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type",
  };

  if (event.httpMethod === "OPTIONS") {
    return { statusCode: 200, headers: cors, body: "" };
  }

  try {
    const body = JSON.parse(event.body || "{}");
    const {
      first_name, last_name,
      email, phone,
      sms_consent, consent_timestamp,
      utm_source, utm_campaign,
    } = body;

    const rawSource       = utm_source || body.source || null;
    const normalizedSource = normalizeSource(rawSource);
    // Fall back to "meta" only if we don't recognise the source label
    const sourceLabel = (normalizedSource && SOURCE_LABELS.has(normalizedSource))
      ? normalizedSource
      : (normalizedSource || "direct");

    const fullName = [first_name, last_name].filter(Boolean).join(" ") || email || "unknown";

    // Column mapping (real IDs from board 8122098964):
    //   lead_email        → email column
    //   lead_phone        → phone column
    //   lead_status       → status  ("Form Submitted")
    //   text_mksaxzyk     → text    → campaign
    //   color_mksapa2t    → status  → medium  ("Lead_Magnet")
    //   status_1_mkm8938t → status  → source
    //   text_mknzj871     → text    → SMS consent + timestamp
    const columnValues = {
      lead_email:        { email: email || "", text: email || "" },
      lead_phone:        { phone: phone || "", countryShortName: "US" },
      lead_status:       { label: "Form Submitted" },
      text_mksaxzyk:     "The Content Leak",
      color_mksapa2t:    { label: "Lead_Magnet" },
      status_1_mkm8938t: { label: sourceLabel },
      text_mknzj871:     `SMS consent: ${sms_consent ? "true" : "false"} | ${consent_timestamp || new Date().toISOString()}`,
    };

    const query = `mutation {
      create_item(
        board_id: ${BOARD_ID},
        group_id: "${GROUP_ID}",
        item_name: ${JSON.stringify(fullName)},
        column_values: ${JSON.stringify(JSON.stringify(columnValues))}
      ) { id name }
    }`;

    const resp = await fetch("https://api.monday.com/v2", {
      method:  "POST",
      headers: {
        "Content-Type":  "application/json",
        "Authorization": process.env.MONDAY_API_TOKEN,
        "API-Version":   "2024-01",
      },
      body: JSON.stringify({ query }),
    });

    const data = await resp.json();
    if (data.errors) {
      console.error("Monday API errors:", JSON.stringify(data.errors));
    } else {
      console.log(
        "Monday item created:",
        data?.data?.create_item?.id,
        "| campaign: The Content Leak | source:", sourceLabel
      );
    }
  } catch (err) {
    console.error("lead-capture error:", err);
  }

  // Always return 200 — frontend is fail-open and routes to /clinics regardless
  return {
    statusCode: 200,
    headers: { ...cors, "Content-Type": "application/json" },
    body: JSON.stringify({ ok: true }),
  };
};
