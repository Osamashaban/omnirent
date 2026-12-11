# Product decisions

The one list of product decisions for Omnirent. The design chat decides,
the building Claude records them here at step 1 of each feature (see "The
decision log" in `PIPELINE.md`). Newest first. When a decision changes, add
a new entry that says what it replaces; do not edit old entries.

Each entry: date, the decision in plain words, where it came from.

## 2026-12

- **2026-12-11. A trial ending changes only the label.** Sync keeps running
  when a trial ends; nothing pauses it yet. (Ossama, Ops onboarding build)
- **2026-12-11. Hostel dorms map to Channex as rooms.** For a dorm, the
  number of rooms sent to Channex is the number of dorm rooms, and capacity
  is the beds per room. Check once on a Channex test account with
  Hostelworld before hostels go live. (Design chat, v101)
- **2026-12-11. Support WhatsApp number is a setting, not code.** It is set
  in Ops › Settings › Trial and plans › Contact on each site. (Design chat,
  v101)
- **2026-12-09. Customers pay offline for the first 6 months.** No payment
  gateway. Ops records payments by hand (bank transfer, InstaPay, Vodafone
  Cash or cash). Plan prices are not decided yet. Receipts on WhatsApp are
  sent by hand; there is no WhatsApp provider. (Design chat, v96)
- **2026-12-09. Off the roadmap for now:** alerts, the sync log and the
  phone app. (Design chat, v96)
- **2026-12-08. Before going live, nothing is sent to or read from the
  platforms.** Going live turns the Channex channel on, which starts
  bookings and a full push of prices and availability together. (Design
  chat, v94, checked against Channex)

## 2026-10

- **2026-10-22. One Channex group per broker company,** and the listing
  title is sent as the Channex property name. (Channex publish build)
- **2026-10-09. Every screen comes from Claude Design.** Only backend-only
  work skips the design. (Ossama)
- **2026-10-03. Channel connections go through Channex.** Going live needs
  Channex certification. (Ossama)
- **2026-10-03. Arabic first,** with English as the second language, on
  desktop and phone. (Ossama)
