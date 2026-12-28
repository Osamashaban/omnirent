import type { Photo } from "@/app/actions/property-photos";
import type { Lang } from "@/lib/i18n";
import type { PropertyDict } from "@/lib/property-i18n";
import type { FormErrors, PropertyForm } from "@/lib/property-rules";

// What the wizard can offer, loaded on the server.
export type WizardOptions = {
  types: { id: string; nameAr: string; nameEn: string }[];
  mostUsed: string[]; // type ids, most used first
  countries: { id: string; nameAr: string; nameEn: string; currency: string; timezone: string; cities: { id: string; nameAr: string; nameEn: string }[] }[];
  // Hostels: guests the Rooms and beds page's rooms hold (see StepContext).
  hostelHold?: number;
  // Design v110: upcoming stays per saved unit type id, so lowering an
  // identical quantity below a booked unit is stopped before saving.
  // Design v110 hostel form: the account signed up as a hostel (Hostel is
  // offered as a type), and the property's dorms and private rooms from the
  // Rooms and beds page, shown on step 3 and the review.
  hostelAccount?: boolean;
  // Map tiles for the Location pin (MAP_TILE_URL, OpenStreetMap by default).
  mapTiles?: string;
  // Apartment accounts: the Omnirent team's WhatsApp, to ask for the Hostel plan.
  whatsapp?: string | null;
  hostelRooms?: { name: string; dorm: boolean; qty: number; beds: number; price: number }[];
  upcoming?: Record<string, { apt: number; splitApt: number | null; arrival: string; departure: string }[]>;
};

export type StepProps = {
  form: PropertyForm;
  update: (change: (f: PropertyForm) => PropertyForm) => void;
  errors: FormErrors;
  p: PropertyDict;
  lang: Lang;
  options: WizardOptions;
  // Rates are saved: the currency can't change any more.
  ratesSaved: boolean;
  goTo: (step: number) => void;
  // Step 7 photos. The property is saved by then (every step's Next saves).
  propertyId: string | null;
  photos: Photo[];
  setPhotos: (photos: Photo[]) => void;
  photosReady: boolean;
  // Design v110 hostel form: saves a draft, then opens Rooms and beds.
  openRooms?: () => void;
};
