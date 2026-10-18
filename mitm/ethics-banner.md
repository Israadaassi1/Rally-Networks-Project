# Say this before running the attack

Read aloud (or paraphrase) to the jury immediately before the MITM
demonstration starts. This is graded maturity, not a formality — say it
like you mean it.

> "What you're about to see is an ARP-spoofing man-in-the-middle attack,
> run entirely on our own isolated lab network: three machines we own,
> connected only to each other and to a phone hotspot we control, with no
> other devices attached. The victim and the server are both ours. We are
> not demonstrating this against any network, device, or person outside
> this room's control, and running this technique against a network you
> don't own and don't have written permission to test is illegal almost
> everywhere, including under Tunisian law. The point of the demo is
> defensive: to show concretely why plaintext HTTP cannot be trusted on a
> shared network, and to justify the fix we present at the end."

Then, after the capture is shown:

> "We're now reverting the ARP tables and turning off IP forwarding to
> leave the network exactly as we found it."

Keep this file's content in mind, not necessarily memorized verbatim — the
jury is listening for genuine understanding of *why* this matters, not a
recital.
