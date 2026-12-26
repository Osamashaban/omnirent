import { getCurrentUser } from "@/lib/auth";
import { canAccess } from "@/lib/access";
import { getDict } from "@/lib/lang";
import { LISTING_COST_DICTS } from "@/lib/listing-cost-i18n";
import { loadListingCost } from "@/lib/listing-cost-data";
import { costNote, pickMonth, toCsv, PLATFORM_FEE } from "@/lib/listing-cost-rules";

// "Export CSV" on Ops › Listing cost: the month's rows as a spreadsheet file.
// Same access as the page: signed in to Ops with the Listing cost module.
export async function GET(request: Request) {
  const me = await getCurrentUser();
  if (!me || !canAccess(me.moduleKeys, "listing_cost")) return new Response("Not found", { status: 404 });
  const { lang } = await getDict();
  const c = LISTING_COST_DICTS[lang];
  const now = new Date();
  const month = pickMonth(new URL(request.url).searchParams.get("month") ?? undefined, now);
  const data = await loadListingCost(lang, month, now);
  const header = [c.colProperty, c.colType, c.csvChannex, c.colBilling, c.colSetup, c.colUnits, c.colRates, c.colMonthly, c.colStatus, ""];
  const lines = data.rows.map((r) => [
    r.name,
    r.type,
    r.channexType,
    r.billing === "unit" ? c.perUnit : c.perProperty,
    r.setup,
    r.units,
    r.rates ?? "",
    r.cost.toFixed(2),
    r.billed ? c.billed : c.notBilled,
    costNote(r, c).text,
  ]);
  lines.push([c.listingsTotal, "", "", "", "", "", "", data.totals.listings.toFixed(2), "", ""]);
  lines.push([c.kFee, "", "", "", "", "", "", PLATFORM_FEE.toFixed(2), "", ""]);
  lines.push([c.kTotal, "", "", "", "", "", "", data.totals.total.toFixed(2), "", ""]);
  return new Response("\uFEFF" + toCsv(header, lines), {
    headers: {
      "content-type": "text/csv; charset=utf-8",
      "content-disposition": `attachment; filename="omnirent-listing-cost-${month}.csv"`,
      "cache-control": "no-store",
    },
  });
}
