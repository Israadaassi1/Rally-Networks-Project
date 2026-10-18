# Jury Q&A — likely questions, crisp answers

## "What's the difference between 401 and 403?"
401 means *the server doesn't know who you are* — no credentials, or bad
ones. 403 means *the server knows exactly who you are, and the answer is
still no* — you're authenticated but not authorized. `GET /admin` with no
token is 401; the same route with a valid rider token (not admin) is 403.

## "What happens on an OPTIONS request?"
`501 Not Implemented` — the stdlib default for an unhandled verb. We only
wrote handlers for `GET`, `POST`, and the wrong-verb cases (`DELETE`/`PUT`,
which return `405` on a real route and `404` otherwise). Anything else, such
as `OPTIONS` or `HEAD`, falls through to `BaseHTTPRequestHandler`'s built-in
`501`. That's expected and sits outside the seven status codes we demonstrate.

## "Why bind to 0.0.0.0 instead of 127.0.0.1?"
`127.0.0.1` only accepts connections from the same machine — the loopback
interface. `0.0.0.0` means "listen on every network interface this
machine has," which is what lets Client1 and Client2 reach the server over
`intnet` at all. A server bound to `127.0.0.1` would pass every local test
and then fail completely the moment another machine tried to connect — the
GOOD tier is specifically testing that we didn't make that mistake.

## "Why does each VM have two network adapters?"
They serve opposite, deliberately separated purposes: Adapter 1 (NAT) gives
each VM internet access but keeps VMs isolated from each other (NAT doesn't
let VMs see one another by default). Adapter 2 (Internal Network, `intnet`)
is a private switch that only our three VMs are on, with no internet
access of its own. We need both: internet to install tools, `intnet` to run
the actual demo traffic on a network we fully control.

## "How does the attacker stay invisible to the victim?"
Two things together. First, ARP spoofing: the attacker broadcasts forged
ARP replies claiming "I am 192.168.100.10" (the server's IP), so the
victim's OS updates its ARP table to route traffic to the attacker's MAC
instead. Second, IP forwarding (`net.ipv4.ip_forward=1`) on the attacker:
without it, traffic arriving at the attacker would just stop there — a
denial of service, and an obvious one. With it, the attacker reads the
traffic *and* relays it onward to the real server, so the victim's
request still completes normally. The victim sees a working connection;
nothing in their experience changes.

## "Why was the password readable in Wireshark?"
Because HTTP sends the request body as plain, unencrypted bytes on the
wire. There's no cryptography to break — the attacker isn't decrypting
anything, they're just reading what was never hidden in the first place,
once they're positioned to see the traffic at all (which is what the ARP
spoof achieves).

## "How does HTTPS fix this?"
TLS (what makes HTTP into HTTPS) encrypts the body between client and
server, so even though the attacker can still position themselves in the
middle via the exact same ARP spoof, the bytes they intercept are
ciphertext — unreadable without the private key, which only the real
server has. TLS also authenticates the server: the client checks the
server's certificate is signed by a trusted authority for that hostname,
so an attacker impersonating the server would trigger a visible
certificate warning instead of a silent success.

## "Why port 8080, and what does /24 mean?"
8080 is just a non-privileged port above 1024 so the server doesn't need
root to bind it (port 80 does, on Linux) — any unused port above 1024 would
have worked equally well. `/24` is CIDR notation for a subnet mask of
255.255.255.0: the first 24 bits of the IP address identify the network,
leaving the last 8 bits (256 addresses, 254 usable) for hosts — enough for
our server plus up to 253 clients on `192.168.100.0/24`.

## "Why no database?"
Scope. The assignment is about HTTP semantics and networking, not data
persistence — an in-memory Python dict is a complete, honest stand-in for
"a data store" without pulling in a dependency or hiding the status-code
logic behind an ORM. Everything the jury cares about (which code gets
returned, when, and why) is visible in a few lines of `server.py`.

## "Why didn't you use Flask/Django?"
Deliberately, for the code review: standard-library `http.server` means
every status code is sent by an explicit `self.send_response(code)` call
we wrote, not a framework default we'd have to explain by reading
someone else's source. It also means zero `pip install` — the server runs
on a bare Ubuntu image with nothing extra installed, which matters for a
demo that has to work on a VM built from scratch on a deadline.

## "What would you add for a real production version of this?"
TLS termination (so the MITM's capture fails against ciphertext), real
authentication (hashed + salted passwords, not a plaintext dict, and
short-lived tokens instead of static ones), input validation beyond just
"is it valid JSON," and a real datastore so state survives a restart. All
of these are intentionally out of scope for a networking-course
demonstration of HTTP status codes and a MITM attack — adding them would
have obscured the thing being graded.
