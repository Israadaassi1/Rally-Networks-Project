# DNS spoofing — feasibility and decision

**Decision: scoped OUT of the core rubric, then implemented as an OPTIONAL,
additional attack.** The analysis below (why it is not a core-rubric item) still
stands — read it to understand *why* DNS spoofing is "extra credit," not part of
the graded MITM. What changed since this was first written: the contained,
lab-only version described at the end of this doc **was built** and is now
documented in [`../mitm/dns-spoof-runbook.md`](../mitm/dns-spoof-runbook.md),
with attacker helpers (`scripts/start-attacker.sh dns ...`). It is **not required
for any grade tier** — the ARP MITM already satisfies Prestigious — and runs only
on an isolated lab. The reasoning below is preserved because the jury may ask why
DNS spoofing is presented as a *separate, optional* attack rather than the main one.

## 1. Does the client resolve a hostname, or connect to an IP?

Direct IP, everywhere. Verified in the code:

- `test_all.sh` builds `http://<ip>:<port>` from its arguments — no name lookup.
- `mitm/attack-runbook.md` has the victim `curl` `http://192.168.100.10:8080/login`.
- `dashboard/server.py` proxies to a `host:port` string; the default is the IP
  `192.168.100.10:8080`.
- The README's architecture and the ping matrix are all numbered IPs.

Nothing in the project resolves a DNS name to reach the server.

## 2. Would DNS spoofing show a *distinct* vulnerability?

No. DNS spoofing attacks the **name→IP resolution step**. Our clients have no
resolution step to attack — they already hold the IP. To make DNS spoofing do
anything we would first have to *re-architect the clients to use a hostname*
(e.g. `race.hq.lab`) and stand up a resolver, purely to then attack it. And the
end state it reaches — the attacker sitting in the path, reading a plaintext
`POST /login` — is **exactly what the existing ARP-spoof MITM already
demonstrates**. It would be a longer road to the same conclusion.

## 3. What new infrastructure / failure modes would it add?

- A controlled DNS resolver on the lab network (e.g. `dnsmasq`) + its config.
- A lab hostname and a client resolver change (`/etc/hosts` or `resolv.conf`)
  on every client — machine-specific state to set and then *reliably revert*.
- New live-demo failure modes: resolver not answering, client caching an old
  answer, a client ignoring the lab resolver — each a way for the demo to
  silently not show what we claim.

All of that competes for the same fragile live-networking slot the ARP demo
already occupies.

## 4. Is it relevant to the grading criteria?

No. The rubric tiers (README) are: Infrastructure → 5+ status codes → 3
physical machines → **a simulated MITM attack**. The Prestigious tier is
satisfied by the ARP-based MITM, which is implemented and documented. DNS
spoofing is not a rubric item.

## 5. Can the educational goal be met more simply and safely?

Yes — and it already is. The educational goal is "show the confidentiality
risk of plaintext HTTP and name the fix (TLS)." The ARP MITM shows the risk;
`README.md` → *The fix* and the dashboard's MITM-theatre "fix" state name TLS
as the cure. If we want to *strengthen* the security story with time to spare,
the higher-value, lower-risk addition is a **plaintext-vs-HTTPS comparison**:
run the same `POST /login` once over the current plaintext server and once
through a TLS-terminating reverse proxy (stdlib `http.server` + `ssl`, or a
one-line `openssl`/`socat` wrapper) in the lab, and show Wireshark's
Follow-HTTP-Stream going from readable credentials to ciphertext. That maps
directly onto the fix we already claim, needs no DNS, and stays inside the
isolated lab.

## How it was implemented (contained, lab-only)

The *only* acceptable shape — and the one actually built — is: a lab-only
hostname (`race.hq.lab`), a forged DNS answer from the attacker on the isolated
internal network, a client that resolves the name for the duration of the demo,
and a documented revert (restore `resolv.conf`/`/etc/hosts`, flush caches) with a
verification step that the client resolves normally again afterwards. It never
touches public DNS, the campus network, or any machine we don't own. Full steps:
[`../mitm/dns-spoof-runbook.md`](../mitm/dns-spoof-runbook.md). Given points 1–5,
it stays **optional and additional** — the core MITM evidence is the ARP attack.
