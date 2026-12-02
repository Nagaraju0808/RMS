# DineFlow print bridge (for thermal receipt / kitchen printers)

Browsers cannot talk to USB or network printers directly. This small program runs on the counter PC and passes
DineFlow's print jobs (ESC/POS) to your printers. It needs only **Node.js 18+** (https://nodejs.org).

1. Copy this folder to the counter PC. Open a terminal in it and run `node bridge.mjs` once.
   It creates `printers.json` and stops.
2. Edit `printers.json`:
   - `allowedOrigins`: the address you open DineFlow at, e.g. `https://order.spicegarden.in`.
   - `printers`: one entry per printer. Network printer: `{ "type": "tcp", "host": "192.168.1.50", "port": 9100 }`.
     USB on Linux: `{ "type": "file", "path": "/dev/usb/lp0" }`. Windows shared printer: `{ "type": "file", "path": "\\\\localhost\\POS80" }`.
     Name them `counter` (bills) and `kitchen` (KOTs) – those are the names DineFlow uses.
3. Run `node bridge.mjs` again and keep it running (start it with Windows "Startup" or a service).
   It prints the **bridge token**.
4. In DineFlow open **Billing → any bill → Printer settings**, paste the token, choose paper width, and press **Test**.
   Tick "Print KOT automatically" on the POS device if the kitchen printer should print each new KOT.

Safety: the bridge listens only on this PC (127.0.0.1), accepts requests only from the addresses in `allowedOrigins`,
and only with the token.
