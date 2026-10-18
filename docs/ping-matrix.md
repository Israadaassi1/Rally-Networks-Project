# Ping matrix — infrastructure proof

Fill this in once all three machines are on `intnet` and before writing a
single line of application-level evidence. This table alone proves the
infrastructure gate; a missing cell is a missing network path, not a missing
screenshot.

Run from each machine: `ping -c 4 <target>` for every other machine, plus
one NAT/internet check. Record ✅ (0% loss) or ❌ (any loss / unreachable) and
the actual IP you pinged (DHCP leases vary run to run).

## Internal network (`intnet`, 192.168.100.0/24)

| from ↓ \ to → | Server (.10) | Client1 | Client2 |
|---|:---:|:---:|:---:|
| **Server**  (.10)        | — | | |
| **Client1** (.1__)       | | — | |
| **Client2** (.1__)       | | | — |

## Internet reachability (via NAT, Adapter 1)

| Machine | `ping -c 4 8.8.8.8` | `ping -c 4 google.com` (DNS works) |
|---|:---:|:---:|
| Server | | |
| Client1 | | |
| Client2 | | |

## Recorded IPs (fill in on the day — DHCP leases are not guaranteed stable)

| Machine | `intnet` IP | NAT IP | MAC (`ip link show enp0s8`) |
|---|---|---|---|
| Server | 192.168.100.10 (static) | | |
| Client1 | | | |
| Client2 | | | |

## If a cell is ❌

1. Check `infra/adapter-checklist.md` first — a mistyped `intnet` name is
   the most common cause.
2. `ip a` on the failing machine — does the `enp0s8` interface have an
   address in `192.168.100.0/24` at all?
3. `ip route` — is there a route to `192.168.100.0/24` via `enp0s8`?
4. Host firewall: `sudo ufw status` — if active, `sudo ufw allow from
   192.168.100.0/24`.
5. Re-check the VirtualBox DHCP server exists: `VBoxManage list dhcpservers`
   (see `infra/dhcp-setup.txt`).
