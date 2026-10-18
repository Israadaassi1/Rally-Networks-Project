// Every fact here comes from the repo: README.md, BUILD-GUIDE.md and ROADMAP.md.
// Nothing is invented. Client addresses are issued by DHCP, so they show as .1xx.

export const STAGES = [
  { id: "cover", label: "Title" },
  { id: "mission", label: "Mission" },
  { id: "network", label: "The network" },
  { id: "server", label: "The server" },
  { id: "codes", label: "Seven codes" },
  { id: "physical", label: "Go physical" },
  { id: "attack", label: "The attack" },
  { id: "fix", label: "The fix" },
  { id: "tools", label: "Toolchain" },
  { id: "workflow", label: "How we built it" },
  { id: "recap", label: "Recap" },
  { id: "credits", label: "Team" },
] as const;

/* ---------- Mission: the goalposts ---------- */

export const MISSION =
  "Build a private network, run a standard-library HTTP server on it for a desert rally, then prove why plain HTTP is unsafe by capturing a login off the wire.";

export type Tier = { tier: string; proof: string; evidence: string; reached: boolean };
export const TIERS: Tier[] = [
  { tier: "Fail", proof: "Infrastructure not ready by the deadline.", evidence: "—", reached: false },
  { tier: "Pass", proof: "Network up and the server returns 5+ correct status codes.", evidence: "test_all.sh, all codes", reached: true },
  { tier: "Good", proof: "The same demo on three physical laptops over a phone hotspot.", evidence: "ping matrix + screenshots", reached: true },
  { tier: "Prestigious", proof: "Good, plus a live MITM attack with the plaintext login captured.", evidence: "Wireshark Follow-HTTP-Stream", reached: true },
];

/* ---------- The lab network ---------- */

export type NodeId = "hq" | "c1" | "c2";
export const NODES: Record<NodeId, { tag: string; ip: string; addr: string; role: string }> = {
  c1: { tag: "C1", ip: "192.168.100.1xx", addr: "DHCP", role: "A rider / official — curl, later the victim" },
  hq: { tag: "HQ", ip: "192.168.100.10", addr: "fixed", role: "Race control — runs server.py on :8080" },
  c2: { tag: "C2", ip: "192.168.100.1xx", addr: "DHCP", role: "A rider / spectator — curl, later the attacker" },
};

export const NET_FACTS = [
  { k: "Two adapters / VM", v: "NAT (enp0s3) for the internet; Internal Network “intnet” (enp0s8) for the private race LAN." },
  { k: "DHCP on intnet", v: "A VirtualBox DHCP server on 192.168.100.1 leases 192.168.100.101–200 to the clients." },
  { k: "Fixed server address", v: "HQ is pinned to 192.168.100.10/24 by netplan (60-intnet.yaml) so clients always find it." },
  { k: "The Friday gate", v: "The ping matrix must be all green — every VM reaches the internet and the other two — before anything else counts." },
];

export const VMS = [
  { name: "Server (HQ)", os: "Ubuntu Server", spec: "2 GB RAM · 20 GB" },
  { name: "Client1", os: "Ubuntu Desktop", spec: "4 GB RAM · 25 GB" },
  { name: "Client2", os: "cloned from Client1", spec: "new MAC + host-id" },
];

/* ---------- The server ---------- */

export const SERVER_FACTS = [
  { k: "Standard library only", v: "http.server.ThreadingHTTPServer — no pip, no framework. Every status code is sent by hand and reads in review." },
  { k: "Binds 0.0.0.0:8080", v: "Listens on every interface, so any rider on intnet can reach it." },
  { k: "In-memory data", v: "Riders and sessions live in plain dicts — no database, deliberately, to keep the whole thing code-reviewable." },
];

export const API: { method: string; path: string; desc: string; codes: string }[] = [
  { method: "GET", path: "/health", desc: "Liveness check", codes: "200 · 405" },
  { method: "GET", path: "/leaderboard", desc: "All riders, by distance", codes: "200" },
  { method: "GET", path: "/riders/<id>", desc: "Look up one rider", codes: "200 · 404" },
  { method: "POST", path: "/riders/<id>/telemetry", desc: "A bike posts a position", codes: "200 · 400 · 404" },
  { method: "POST", path: "/login", desc: "Official or rider signs in", codes: "200 · 400 · 401" },
  { method: "GET", path: "/admin", desc: "Officials-only panel", codes: "200 · 401 · 403" },
  { method: "GET", path: "/crash", desc: "Deliberately throws", codes: "500" },
];

export const ACCOUNTS = [
  { user: "official", pass: "rally2026", role: "admin", token: "token-official" },
  { user: "rider7", pass: "bike7", role: "rider", token: "token-rider7" },
];

/* ---------- The seven status codes ---------- */

export type Verdict = "ok" | "gold" | "rose" | "muted" | "steel" | "red";
export const CODES: { code: number; method: string; path: string; verdict: string; name: string; v: Verdict }[] = [
  { code: 200, method: "GET", path: "/riders/7", verdict: "Rider found", name: "OK", v: "ok" },
  { code: 400, method: "POST", path: "/riders/7/telemetry", verdict: "Broken telemetry body", name: "Bad Request", v: "gold" },
  { code: 401, method: "GET", path: "/admin", verdict: "No token — who are you?", name: "Unauthorized", v: "rose" },
  { code: 403, method: "GET", path: "/admin (rider token)", verdict: "Known rider, not an official", name: "Forbidden", v: "rose" },
  { code: 404, method: "GET", path: "/riders/999", verdict: "No such rider", name: "Not Found", v: "muted" },
  { code: 405, method: "DELETE", path: "/health", verdict: "Wrong method on a real route", name: "Not Allowed", v: "steel" },
  { code: 500, method: "GET", path: "/crash", verdict: "Deliberate server error", name: "Server Error", v: "red" },
];

/* ---------- Going physical (GOOD) ---------- */

export const PHYSICAL = [
  { k: "Three real laptops", v: "The server and two clients, no VMs — the same roles on real hardware." },
  { k: "One phone hotspot", v: "The private LAN becomes a mobile hotspot; each laptop reads its real address with ip a." },
  { k: "Same test, same result", v: "./test_all.sh <server-ip> from a physical client lands all seven codes — proof it was never a VM trick." },
];

/* ---------- The attack (PRESTIGIOUS) ---------- */

export const MITM = {
  before: { title: "Before", line: "The victim talks straight to HQ. The link is clean." },
  during: {
    title: "During",
    line: "An ARP spoof bends the route through the attacker. IP forwarding keeps the victim's traffic flowing, so nothing looks wrong.",
  },
  fix: {
    title: "The fix",
    line: "Wrap it in TLS. The attacker still sees the packets and loses the credentials; the spoof now trips a certificate warning.",
  },
};

export const MITM_STEPS = [
  "sudo sysctl -w net.ipv4.ip_forward=1",
  "sudo bettercap -iface wlan0",
  "set arp.spoof.targets <victim-ip>",
  "arp.spoof on",
];

export const WIRESHARK_FILTER = "http and ip.addr == 192.168.100.10";

export const CAPTURED = {
  request: "POST /login HTTP/1.1",
  host: "Host: 192.168.100.10:8080",
  body: '{"username":"official","password":"rally2026"}',
};

export const WHY_IT_WORKS = [
  "ARP has no authentication",
  "so the spoof is believed",
  "IP forwarding keeps the victim alive",
  "and HTTP is plaintext",
];

/* ---------- The fix ---------- */

export const FIX_POINTS = [
  { k: "Encrypt the body", v: "TLS wraps the request, so the captured login is unreadable ciphertext instead of plain JSON." },
  { k: "Authenticate the server", v: "The client validates HQ's certificate, so the attacker impersonating HQ trips a warning." },
  { k: "In production", v: "Require TLS end-to-end and pin the server's certificate so a forged one is rejected outright." },
];

/* ---------- The toolchain ---------- */

export const TOOLCHAIN = [
  { group: "Virtualization", items: ["Oracle VirtualBox", "Ubuntu Server / Desktop"] },
  { group: "The server", items: ["Python 3 — standard library", "http.server.ThreadingHTTPServer", "netplan (static IP)"] },
  { group: "Client & tests", items: ["curl", "Bash — test_all.sh", "Python unittest — tests/"] },
  { group: "Attack & capture", items: ["bettercap / ettercap", "IP forwarding (sysctl)", "Wireshark — Follow HTTP Stream"] },
  { group: "Source & CI", items: ["Git", "GitHub Actions — tests on every push"] },
];

/* ---------- How it was built ---------- */

export const PHASES = [
  { n: "0", name: "Set up", what: "Install VirtualBox, pull the Ubuntu ISOs, open the repo." },
  { n: "1", name: "Build the VMs", what: "Three machines, two adapters each, DHCP and the static server IP." },
  { n: "2", name: "The Friday gate", what: "Ping matrix all green — the hard infrastructure deadline.", tier: "Pass gate" },
  { n: "3", name: "The server", what: "Run server.py, land all seven codes with test_all.sh.", tier: "Pass" },
  { n: "4", name: "Go physical", what: "Repeat the demo on three laptops over a phone hotspot.", tier: "Good" },
  { n: "5", name: "The attack", what: "ARP-spoof the victim and capture the plaintext login in Wireshark.", tier: "Prestigious" },
  { n: "6", name: "Lock it down", what: "VM snapshots, a recorded fallback, and rehearse the 20-minute talk." },
];

export const ROLES = [
  { name: "Israa Daassi", owns: "Infrastructure & networking", detail: "The three VMs, both adapters, DHCP, the static IP, the ping matrix — the Friday gate." },
  { name: "Maether Guennichi", owns: "HTTP server & code review", detail: "server.py, the seven scenarios, test_all.sh, the tests/ suite and CI — the Pass tier." },
  { name: "Hiba Allah Msallem", owns: "Attack operator", detail: "The live MITM: ARP spoof, IP forwarding, cleanup, and the ethics banner — the offense." },
  { name: "Ahmed Said", owns: "Capture, evidence & presentation", detail: "Wireshark, every screenshot, the fallback recording, and the deck — the analysis." },
];

export const DEMO_PLAN = [
  { t: "0–3", block: "Context — who we are, the architecture, the target tier." },
  { t: "3–6", block: "The server — the code, the data model, the 500 wrapper." },
  { t: "6–12", block: "Live demo — test_all.sh across the physical laptops (Pass → Good)." },
  { t: "12–17", block: "The MITM attack — ethics banner, ARP spoof, the Wireshark reveal." },
  { t: "17–19", block: "The fix — TLS, and why each link in the chain mattered." },
  { t: "19–20", block: "Q&A — the floor is open." },
];

/* ---------- Recap ---------- */

export const RECAP = [
  { b: "3", s: "machines on one private network" },
  { b: "7", s: "status codes, sent by hand" },
  { b: "4", s: "tiers — we reached Prestigious" },
  { b: "TLS", s: "the fix we named" },
];
