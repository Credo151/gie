import countriesIsoFr from "../data/countriesIsoFr.json";

/** Indicatifs téléphoniques internationaux (E.164) par code pays ISO2. */
export const ISO2_TO_DIAL_CODE = {
  AF: "+93", ZA: "+27", AL: "+355", DZ: "+213", DE: "+49", AD: "+376", AO: "+244",
  SA: "+966", AR: "+54", AM: "+374", AU: "+61", AT: "+43", AZ: "+994", BH: "+973",
  BD: "+880", BE: "+32", BZ: "+501", BJ: "+229", BT: "+975", BY: "+375", BO: "+591",
  BA: "+387", BW: "+267", BR: "+55", BN: "+673", BG: "+359", BF: "+226", BI: "+257",
  KH: "+855", CM: "+237", CA: "+1", CV: "+238", CL: "+56", CN: "+86", CY: "+357",
  CO: "+57", KM: "+269", CG: "+242", CD: "+243", KR: "+82", CR: "+506", CI: "+225",
  HR: "+385", CU: "+53", DK: "+45", DJ: "+253", EG: "+20", AE: "+971", EC: "+593",
  ER: "+291", ES: "+34", EE: "+372", SZ: "+268", US: "+1", ET: "+251", FJ: "+679",
  FI: "+358", FR: "+33", GA: "+241", GM: "+220", GE: "+995", GH: "+233", GR: "+30",
  GT: "+502", GN: "+224", GQ: "+240", GW: "+245", GY: "+592", GF: "+594", HT: "+509",
  HN: "+504", HU: "+36", IN: "+91", ID: "+62", IQ: "+964", IR: "+98", IE: "+353",
  IS: "+354", IL: "+972", IT: "+39", JP: "+81", JO: "+962", KZ: "+7", KE: "+254",
  KG: "+996", KW: "+965", RE: "+262", LA: "+856", LS: "+266", LV: "+371", LB: "+961",
  LR: "+231", LY: "+218", LI: "+423", LT: "+370", LU: "+352", MK: "+389", MG: "+261",
  MY: "+60", MW: "+265", MV: "+960", ML: "+223", MT: "+356", MA: "+212", MQ: "+596",
  MU: "+230", MR: "+222", YT: "+262", MX: "+52", MD: "+373", MC: "+377", MN: "+976",
  ME: "+382", MZ: "+258", MM: "+95", NA: "+264", NP: "+977", NI: "+505", NE: "+227",
  NG: "+234", NO: "+47", NC: "+687", NZ: "+64", OM: "+968", UG: "+256", UZ: "+998",
  PK: "+92", PA: "+507", PG: "+675", PY: "+595", NL: "+31", PE: "+51", PH: "+63",
  PL: "+48", PF: "+689", PT: "+351", QA: "+974", HK: "+852", MO: "+853", CF: "+236",
  RO: "+40", GB: "+44", RU: "+7", RW: "+250", ST: "+239", SN: "+221", RS: "+381",
  SC: "+248", SL: "+232", SG: "+65", SK: "+421", SI: "+386", SO: "+252", SD: "+249",
  SS: "+211", LK: "+94", SE: "+46", CH: "+41", SR: "+597", SY: "+963", TJ: "+992",
  TW: "+886", TZ: "+255", TD: "+235", CZ: "+420", PS: "+970", TH: "+66", TL: "+670",
  TG: "+228", TN: "+216", TM: "+993", TR: "+90", UA: "+380", UY: "+598", VE: "+58",
  VN: "+84", YE: "+967", ZM: "+260", ZW: "+263", GP: "+590",
};

function isoToFlag(iso2) {
  if (!iso2 || iso2.length !== 2) return "";
  return String.fromCodePoint(
    ...iso2
      .toUpperCase()
      .split("")
      .map((c) => 0x1f1e6 + c.charCodeAt(0) - 65),
  );
}

/** Retourne l'indicatif (+XXX) pour un code pays ISO2, ou "" si inconnu. */
export function getDialCodeForCountry(iso2) {
  const key = String(iso2 || "").trim().toUpperCase();
  return ISO2_TO_DIAL_CODE[key] || "";
}

/** Liste complète des options d'indicatifs (dédoublonnée par valeur pour le <select>). */
export const DIAL_CODE_OPTIONS = (() => {
  const parCode = new Map();
  for (const row of countriesIsoFr) {
    const code = ISO2_TO_DIAL_CODE[row.iso2];
    if (!code) continue;
    if (!parCode.has(code)) {
      parCode.set(code, {
        value: code,
        iso2: row.iso2,
        label: `${isoToFlag(row.iso2)} ${code} (${row.nameFr})`,
      });
    }
  }
  return [...parCode.values()].sort((a, b) => a.label.localeCompare(b.label, "fr"));
})();

/** Tous les indicatifs connus, triés du plus long au plus court pour découper un numéro. */
export const DIAL_CODES_DESC = [...new Set(Object.values(ISO2_TO_DIAL_CODE))].sort(
  (a, b) => b.length - a.length,
);
