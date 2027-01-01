export type HolidayKind = "national" | "special" | "substitute" | "citizens";
export type Locale = "ja" | "en";

const englishNames: Readonly<Record<string, string>> = {
  元日: "New Year's Day",
  成人の日: "Coming of Age Day",
  建国記念の日: "National Foundation Day",
  天皇誕生日: "Emperor's Birthday",
  春分の日: "Vernal Equinox Day",
  昭和の日: "Showa Day",
  憲法記念日: "Constitution Memorial Day",
  みどりの日: "Greenery Day",
  こどもの日: "Children's Day",
  海の日: "Marine Day",
  山の日: "Mountain Day",
  敬老の日: "Respect for the Aged Day",
  秋分の日: "Autumnal Equinox Day",
  スポーツの日: "Sports Day",
  文化の日: "Culture Day",
  勤労感謝の日: "Labor Thanksgiving Day",
  体育の日: "Health and Sports Day",
  "体育の日（スポーツの日）": "Health and Sports Day",
  結婚の儀: "Imperial Wedding Ceremony",
  大喪の礼: "State Funeral of Emperor Showa",
  即位礼正殿の儀: "Enthronement Ceremony",
  天皇の即位の日: "Emperor's Accession Day",
  振替休日: "Substitute Holiday",
  国民の休日: "Citizens' Holiday",
};

export function holidayName(date: string, label: string, kind: HolidayKind, locale: Locale) {
  let ja = label;
  if (kind === "substitute") ja = "振替休日";
  if (kind === "citizens") ja = "国民の休日";
  if (label === "休日（祝日扱い）") {
    if (date === "2019-05-01") ja = "天皇の即位の日";
    if (date === "2019-10-22") ja = "即位礼正殿の儀";
  }
  const en = englishNames[ja];
  if (!en) throw new Error(`Missing holiday translation for ${date}: ${ja}`);
  return locale === "ja" ? ja : en;
}
