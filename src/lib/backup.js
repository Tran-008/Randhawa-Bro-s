// Backups are a single JSON file with the company's full data.
// USB / local: Chrome and Edge can save straight to a chosen drive; other browsers download the file.
// Google Drive: uploads to the owner's Drive using the drive.file scope (only files this app creates).

const FORMAT = "stockly-inventory-backup";

export function makeBackup(companyName, data) {
  const payload = { format: FORMAT, version: 1, exportedAt: new Date().toISOString(), company: companyName, data };
  const safe = (companyName || "company").replace(/[^a-z0-9]+/gi, "-").toLowerCase();
  const stamp = new Date().toISOString().slice(0, 10);
  return { json: JSON.stringify(payload, null, 2), filename: `${safe}-backup-${stamp}.json` };
}

export async function saveBackupToDisk(json, filename) {
  if (window.showSaveFilePicker) {
    try {
      const handle = await window.showSaveFilePicker({
        suggestedName: filename,
        types: [{ description: "Backup file", accept: { "application/json": [".json"] } }],
      });
      const writable = await handle.createWritable();
      await writable.write(json);
      await writable.close();
      return "saved";
    } catch (err) {
      if (err?.name === "AbortError") return "cancelled";
      // fall through to download when the picker is not permitted
    }
  }
  const url = URL.createObjectURL(new Blob([json], { type: "application/json" }));
  const a = document.createElement("a");
  a.href = url; a.download = filename; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  return "downloaded";
}

export function readBackupFile(file) {
  return file.text().then((text) => {
    let parsed;
    try { parsed = JSON.parse(text); } catch { throw new Error("This file is not a valid backup."); }
    if (![FORMAT, "randhawa-inventory-backup"].includes(parsed?.format) || !parsed.data?.company) throw new Error("This file is not a Stockly backup.");
    return parsed;
  });
}

function loadGoogleScript() {
  return new Promise((resolve, reject) => {
    if (window.google?.accounts?.oauth2) return resolve();
    const s = document.createElement("script");
    s.src = "https://accounts.google.com/gsi/client";
    s.async = true;
    s.onload = () => resolve();
    s.onerror = () => reject(new Error("Could not load Google sign-in. Check your connection."));
    document.head.appendChild(s);
  });
}

export async function uploadToDrive(json, filename) {
  const clientId = import.meta.env.VITE_GOOGLE_CLIENT_ID;
  if (!clientId) throw new Error("Google Drive is not set up yet. Ask your administrator to add the Google client ID.");
  await loadGoogleScript();
  const accessToken = await new Promise((resolve, reject) => {
    const client = window.google.accounts.oauth2.initTokenClient({
      client_id: clientId,
      scope: "https://www.googleapis.com/auth/drive.file",
      callback: (resp) => (resp.error ? reject(new Error("Google sign-in was cancelled.")) : resolve(resp.access_token)),
    });
    client.requestAccessToken();
  });

  const boundary = "rbim" + Math.random().toString(36).slice(2);
  const metadata = JSON.stringify({ name: filename, mimeType: "application/json" });
  const body = [
    `--${boundary}`, "Content-Type: application/json; charset=UTF-8", "", metadata,
    `--${boundary}`, "Content-Type: application/json", "", json,
    `--${boundary}--`,
  ].join("\r\n");

  const res = await fetch("https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart", {
    method: "POST",
    headers: { Authorization: `Bearer ${accessToken}`, "Content-Type": `multipart/related; boundary=${boundary}` },
    body,
  });
  if (!res.ok) throw new Error("Upload to Google Drive failed.");
  return res.json();
}

// WhatsApp: opens a chat with the customer and a prefilled message. The user taps send.
export function whatsappLink(phone, message) {
  let digits = String(phone || "").replace(/\D/g, "");
  if (digits.length === 10) digits = `91${digits}`;
  if (digits.length < 11) return null;
  return `https://wa.me/${digits}?text=${encodeURIComponent(message)}`;
}
