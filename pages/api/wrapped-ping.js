// Tiny notifier for /cynthia: the page posts an event name, this route forwards a
// short message to WRAPPED_NOTIFY_URL (a Discord webhook or an ntfy.sh topic URL).
// Only fixed messages are sent: no IP, no location, no free text from the client.

const MESSAGES = {
  open: "👀 Iemand opent alexcheng.nl/cynthia",
  wrong: "🔐 3x een foute code op /cynthia",
  unlock: "🔓 Code goed, nu het woordraadsel",
  wrongword: "🧩 3x een fout woord geraden",
  solved: "🧩 Woord geraden: het cadeautje is open",
  end: "🏁 Ons 2026 helemaal tot het einde bekeken",
};

const hits = new Map(); // ip -> [timestamps], best-effort spam guard per instance
const LIMIT = 20;
const WINDOW_MS = 60 * 60 * 1000;

function device(ua = "") {
  if (/iPhone/i.test(ua)) return "iPhone";
  if (/iPad/i.test(ua)) return "iPad";
  if (/Android/i.test(ua)) return "Android";
  if (/Macintosh/i.test(ua)) return "Mac";
  if (/Windows/i.test(ua)) return "Windows";
  return "onbekend apparaat";
}

// Who gets pinged on Discord. WRAPPED_NOTIFY_MENTION can be "<@yourUserId>" to
// ping only you; without it the message pings @everyone who can see the channel.
function discordBody(text) {
  const mention = (process.env.WRAPPED_NOTIFY_MENTION || "@everyone").trim();
  const user = mention.match(/^<@!?(\d{5,25})>$/);
  if (user) return { content: `${mention} ${text}`, allowed_mentions: { users: [user[1]] } };
  if (mention === "@everyone" || mention === "@here") {
    return { content: `${mention} ${text}`, allowed_mentions: { parse: ["everyone"] } };
  }
  return { content: text, allowed_mentions: { parse: [] } };
}

export default async function handler(req, res) {
  if (req.method !== "POST") return res.status(405).end();
  let event;
  try {
    event = (typeof req.body === "string" ? JSON.parse(req.body) : req.body || {}).event;
  } catch {
    return res.status(400).end();
  }
  const base = MESSAGES[event];
  if (!base) return res.status(400).end();

  const ip = String(req.headers["x-forwarded-for"] || req.socket.remoteAddress || "").split(",")[0].trim();
  const now = Date.now();
  const recent = (hits.get(ip) || []).filter((t) => now - t < WINDOW_MS);
  if (recent.length >= LIMIT) return res.status(429).end();
  recent.push(now);
  hits.set(ip, recent);

  const time = new Date().toLocaleTimeString("nl-NL", { timeZone: "Europe/Amsterdam", hour: "2-digit", minute: "2-digit" });
  const text = `${base} (${device(req.headers["user-agent"])}, ${time})`;
  const url = process.env.WRAPPED_NOTIFY_URL;

  if (!url) {
    console.log("[wrapped-ping]", text);
    return res.status(204).end();
  }
  try {
    if (/discord(app)?\.com\/api\/webhooks\//.test(url)) {
      await fetch(url, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(discordBody(text)),
      });
    } else {
      await fetch(url, { method: "POST", headers: { Title: "Ons 2026", Tags: "gift" }, body: text });
    }
  } catch {
    // Notification failures must never affect the page.
  }
  return res.status(204).end();
}
