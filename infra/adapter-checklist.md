# Adapter checklist — the #1 cause of failure

Every VM gets **two** network adapters. Mixing these up, or mistyping the
internal network's name, is the single most common reason three machines
fail to see each other. Check this before anything else.

## Per-VM adapter config

| Adapter | Type | Name | Purpose |
|---|---|---|---|
| **Adapter 1** | NAT | (default) | Internet access only. VMs cannot reach each other over this — it's isolated per VM by design. Linux device: `enp0s3`. |
| **Adapter 2** | Internal Network | `intnet` | VM-to-VM traffic. Linux device: `enp0s8`. |

Settings path in VirtualBox: **Settings → Network → Adapter 1 / Adapter 2**,
each set to "Enable Network Adapter" and the type above.

> ⚠️ **The name `intnet` must be typed identically on all three VMs.**
> `intnet`, `Intnet`, `int-net`, and `intnet ` (trailing space) are four
> different, mutually invisible networks to VirtualBox. If ping fails between
> VMs, this is the first thing to re-check — open every VM's settings side by
> side and compare the exact string.

## Cloning Client2 from Client1

Cloning is faster than building from scratch, but a raw clone is a twin, not
a sibling — fix its identity before using it:

1. **Clone with "Reinitialize the MAC address of all network cards"
   checked.** A duplicate MAC on the same network causes ARP confusion that
   looks exactly like the MITM attack you're trying to demonstrate on
   purpose — don't debug a ghost of it by accident beforehand.
2. **Boot the clone and give it a new hostname:**
   ```bash
   sudo hostnamectl set-hostname client2
   sudo nano /etc/hosts     # update the 127.0.1.1 line to match
   ```
3. **Regenerate the machine-id** (systemd uses this for DHCP client IDs and
   logging; a cloned one can confuse DHCP lease tracking):
   ```bash
   sudo rm /etc/machine-id
   sudo systemd-machine-id-setup
   sudo reboot
   ```
4. **Confirm the new MAC took effect:**
   ```bash
   ip link show enp0s8
   ```

## Final check before moving on

- [ ] Both adapters enabled on all three VMs
- [ ] Adapter 1 = NAT on all three
- [ ] Adapter 2 = Internal Network, named exactly `intnet`, on all three
- [ ] Server has the static address from `60-intnet.yaml` applied
      (`ip a show enp0s8` shows `192.168.100.10/24`)
- [ ] Client1 and Client2 each got a DHCP lease in `.101`–`.200`
      (`ip a show enp0s8`)
- [ ] Client2 has its own hostname and MAC, not a copy of Client1's
- [ ] All three reach the internet (`ping -c 2 8.8.8.8`) over Adapter 1
- [ ] All three ping each other over `intnet` — see `docs/ping-matrix.md`

Only once every box above is checked does it make sense to start the server
or run any `curl` test — a networking problem here will masquerade as a
"server bug" otherwise.
