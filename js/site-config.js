/* Public settings for the HydroSense workforce page (construction, manufacturing, engineering, firefighting).
   BEFORE GOING LIVE: set productionOrigins to the real domain, confirm the lead backend accepts industry "workforce",
   and point bookingUrl (and CAL in js/sections/s08.js) at the workforce Calendly event if you make one. No secrets belong here.
   leadEndpoint / eventsEndpoint: Supabase Edge Functions. turnstileSiteKey: public Cloudflare site key.
   clarityProjectId: Microsoft Clarity project. pixelId: Meta Pixel. productionOrigins: the only origins that
   send leads, events, Clarity and Meta; any other copy of the page (local preview, review links) sends nothing.
   V3.1: privacyVersion is the notice in privacy.html; privacyVersionFallback is used only if a backend that
   has not been updated refuses it. schedulerMode "popup" opens Calendly over the page so bookings are
   confirmed ("tab" restores the V3 new-tab link). attributionDays: how long campaign tokens are kept. */
window.HS_CONFIG = {
  "mode": "production",
  "industry": "workforce",
  "pixelId": "743509325171589",
  "clarityProjectId": "yytkxbavkd",
  "bookingUrl": "https://calendly.com/sirisha-2/hydrosense-for-firefighters",
  "productionOrigins": ["https://workforce.hydrosense.store", "https://work-force-mu.vercel.app"],
  "leadEndpoint": "https://zsdsxnqielnmyolsgqoz.supabase.co/functions/v1/hs-inquiries",
  "googleSheetsEndpoint": "https://script.google.com/macros/s/AKfycbyOa99NeH9x8GAsfrczzsb1xVUqTDGQi3aNCWvw88EKGr0Y2HWzw6cPxF41h7hkwFp3/exec",
  "eventsEndpoint": "https://zsdsxnqielnmyolsgqoz.supabase.co/functions/v1/hs-events",
  "turnstileSiteKey": "0x4AAAAAAFY2myygLHL90Rf3",
  "privacyVersion": "hs-inquiry-v2",
  "privacyVersionFallback": "hs-inquiry-v1",
  "privacyUrl": "privacy.html",
  "schedulerMode": "popup",
  "schedulerPrefill": true,
  "attributionDays": 30,
  "previewCaptureEnabled": true
};
