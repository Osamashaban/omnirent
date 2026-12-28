import { NoAccessPage } from "@/components/broker/NoAccess";
import { propertyVisible } from "@/lib/team-rules";
import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { requireBroker } from "@/lib/broker-auth";
import { getLang } from "@/lib/lang";
import { prisma } from "@/lib/db";
import { PROPERTY_DICTS } from "@/lib/property-i18n";
import { defaultNames, loadPropertyInclude, wizardOptions } from "@/lib/property-data";
import { STEP_COUNT, formFromStored, hostelHoldOf, isHostelKind } from "@/lib/property-rules";
import { sizeOf } from "@/lib/rooms-rules";
import { whatsappLink } from "@/lib/support";
import { HOSTEL_PLAN_MESSAGE } from "@/lib/v110-i18n";
import { BrokerCloseBar, BrokerMain } from "@/components/broker/BrokerShell";
import { channexConfigured } from "@/lib/channex";
import { photoStorageConfigured } from "@/lib/photo-storage";
import { upcomingStays } from "@/lib/channel-data";
import { Wizard } from "../../_wizard/Wizard";

export const metadata: Metadata = { title: "Omnirent · Edit property" };

type Props = { params: Promise<{ id: string }>; searchParams: Promise<{ step?: string }> };

// Reopens the wizard on a saved property: at the step in the address (from
// the review's Edit links), or the first step not yet completed.
export default async function EditPropertyPage({ params, searchParams }: Props) {
  const current = await requireBroker();
  const [{ id }, query, lang] = await Promise.all([params, searchParams, getLang()]);
  const property = await prisma.property.findFirst({ where: { id, brokerId: current.broker.id }, include: loadPropertyInclude });
  if (!property || !propertyVisible(current.access, property.id)) notFound();
  if (current.access.areas.props !== "edit") return <NoAccessPage current={current} lang={lang} title={PROPERTY_DICTS[lang].properties} section="properties" />;
  // An archived property can't be edited: show its page instead.
  if (property.archivedAt) redirect(`/broker/properties/${property.id}`);
  const p = PROPERTY_DICTS[lang];
  const hostel = current.broker.propertyKind === "hostel";
  // Design v110 hostel form: the dorms and private rooms from Rooms and beds.
  const hostelRooms = property.unitTypes
    .filter((u) => isHostelKind(u.kind))
    .map((u) => {
      const { beds, qty } = sizeOf(u);
      return { name: u.name, dorm: u.kind === "DORM", qty, beds, price: Number(u.rates.find((r) => !r.parentId)?.price ?? 0) };
    });
  const [options, names, upcoming] = await Promise.all([
    wizardOptions(property.propertyTypeId, hostelHoldOf(property.unitTypes), hostel),
    defaultNames(),
    upcomingStays(property.unitTypes.map((u) => u.id)),
  ]);
  const reachable = Math.min(STEP_COUNT, property.stepsDone + 1);
  const asked = Number(query.step);
  const startStep = Number.isInteger(asked) && asked >= 1 && asked <= reachable ? asked : property.stepsDone >= STEP_COUNT - 1 ? 1 : reachable;
  return (
    <>
      <BrokerCloseBar userName={current.user.name} p={p} title={p.editTitle} href={`/broker/properties/${property.id}`} />
      <BrokerMain>
        <Wizard
          lang={lang}
          options={{ ...options, upcoming, hostelRooms, whatsapp: hostel ? null : whatsappLink(HOSTEL_PLAN_MESSAGE) }}
          id={property.id}
          initialForm={formFromStored(property, names)}
          stepsDone={property.stepsDone}
          startStep={startStep}
          canPublish={channexConfigured()}
          ratesSaved={property.stepsDone >= 4}
          reviewOk={property.reviewOk}
          photos={property.photos.map((ph) => ({ id: ph.id, url: ph.url, width: ph.width, height: ph.height }))}
          photosReady={photoStorageConfigured()}
        />
      </BrokerMain>
    </>
  );
}
