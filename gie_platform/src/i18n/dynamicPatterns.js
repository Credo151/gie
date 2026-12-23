import { PHRASE_TUPLES } from "./phraseDictionary.js";
import { translateCountryList, translateCountryName } from "./countryTranslator.js";

const LANG_INDEX = { en: 0, es: 1, pt: 2, ar: 3 };

const MONTHS_FULL_FR = [
  "janvier", "février", "mars", "avril", "mai", "juin",
  "juillet", "août", "septembre", "octobre", "novembre", "décembre",
];

const MONTHS_SHORT_FR = [
  "janv.", "févr.", "mars", "avr.", "mai", "juin",
  "juil.", "août", "sept.", "oct.", "nov.", "déc.",
];

const MONTHS_TRANSLATED = {
  en: {
    full: ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"],
    short: ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"],
  },
  es: {
    full: ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"],
    short: ["ene.", "feb.", "mar.", "abr.", "may.", "jun.", "jul.", "ago.", "sept.", "oct.", "nov.", "dic."],
  },
  pt: {
    full: ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"],
    short: ["jan.", "fev.", "mar.", "abr.", "mai.", "jun.", "jul.", "ago.", "set.", "out.", "nov.", "dez."],
  },
  ar: {
    full: ["يناير", "فبراير", "مارس", "أبريل", "مايو", "يونيو", "يوليو", "أغسطس", "سبتمبر", "أكتوبر", "نوفمبر", "ديسمبر"],
    short: ["يناير", "فبراير", "مارس", "أبريل", "مايو", "يونيو", "يوليو", "أغسطس", "سبتمبر", "أكتوبر", "نوفمبر", "ديسمبر"],
  },
};

function normalizePhrase(s) {
  return String(s || "")
    .replace(/[\u2019`]/g, "'")
    .replace(/[\u00a0\u202f]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

const NORMALIZED_MAP = (() => {
  const exact = new Map();
  const lower = new Map();
  for (const [fr, tuple] of Object.entries(PHRASE_TUPLES)) {
    const norm = normalizePhrase(fr);
    exact.set(norm, tuple);
    const low = norm.toLowerCase();
    if (!lower.has(low)) lower.set(low, tuple);
  }
  return { exact, lower };
})();

export function translateMonthPeriod(text, lang) {
  if (!text || lang === "fr" || !MONTHS_TRANSLATED[lang]) return text;
  const norm = normalizePhrase(text);
  // Ex. « novembre 2025 » ou « Janvier »
  const m = norm.match(/^([a-zA-Zéûôàèç.]+)(?:\s+(\d{4}))?$/);
  if (!m) return null;
  const word = m[1].toLowerCase();
  const year = m[2];
  const fullIdx = MONTHS_FULL_FR.indexOf(word);
  if (fullIdx >= 0) {
    const tr = MONTHS_TRANSLATED[lang].full[fullIdx];
    const cap = m[1][0] === m[1][0].toUpperCase()
      ? tr.charAt(0).toUpperCase() + tr.slice(1)
      : tr;
    return year ? `${cap} ${year}` : cap;
  }
  const shortIdx = MONTHS_SHORT_FR.indexOf(word);
  if (shortIdx >= 0) {
    const tr = MONTHS_TRANSLATED[lang].short[shortIdx];
    return year ? `${tr} ${year}` : tr;
  }
  return null;
}

function pickLang(lang, variants) {
  return variants[lang] || variants.en;
}

function applyPatterns(norm, lang) {
  let m;

  // « 2026 (HT) · dont 0 EUR encaissés »
  if ((m = norm.match(/^(\d{4})\s*\(HT\)\s*·\s*dont\s+(.+?)\s+encaissés?$/i))) {
    return pickLang(lang, {
      en: `${m[1]} (excl. tax) · incl. ${m[2]} collected`,
      es: `${m[1]} (sin IVA) · incl. ${m[2]} cobrados`,
      pt: `${m[1]} (s/ IVA) · incl. ${m[2]} recebidos`,
      ar: `${m[1]} (بدون ضريبة) · منها ${m[2]} محصّلة`,
    });
  }

  // « 2026 · CA − achats − masse salariale »
  if ((m = norm.match(/^(\d{4})\s*·\s*CA\s*[−-]\s*achats\s*[−-]\s*masse salariale$/i))) {
    return pickLang(lang, {
      en: `${m[1]} · revenue − purchases − payroll`,
      es: `${m[1]} · facturación − compras − masa salarial`,
      pt: `${m[1]} · volume de negócios − compras − massa salarial`,
      ar: `${m[1]} · رقم الأعمال − المشتريات − الأجور`,
    });
  }

  // « 3 personnes dans l'effectif » / « 1 personne dans l'effectif »
  if ((m = norm.match(/^(\d+)\s+personnes?\s+dans l'effectif$/i))) {
    const n = Number(m[1]);
    return pickLang(lang, {
      en: `${m[1]} ${n === 1 ? "person" : "people"} on staff`,
      es: `${m[1]} ${n === 1 ? "persona" : "personas"} en plantilla`,
      pt: `${m[1]} ${n === 1 ? "pessoa" : "pessoas"} no efetivo`,
      ar: `${m[1]} في طاقم العمل`,
    });
  }

  // « novembre 2025 · net 2 771 EUR + ... »
  if ((m = norm.match(/^(.+?)\s*·\s*net\s+(.+)$/i))) {
    const per = translateMonthPeriod(m[1], lang) || m[1];
    return pickLang(lang, {
      en: `${per} · net ${m[2]}`,
      es: `${per} · neto ${m[2]}`,
      pt: `${per} · líquido ${m[2]}`,
      ar: `${per} · الصافي ${m[2]}`,
    });
  }

  // « dernière paie : novembre 2025 »
  if ((m = norm.match(/^dernière paie\s*:\s*(.+)$/i))) {
    const per = translateMonthPeriod(m[1], lang) || m[1];
    return pickLang(lang, {
      en: `last payroll: ${per}`,
      es: `última nómina: ${per}`,
      pt: `último processamento: ${per}`,
      ar: `آخر كشف راتب: ${per}`,
    });
  }

  // « en congé · 2 demandes à valider »
  if ((m = norm.match(/^en congé\s*·\s*(\d+)\s+demandes?\s+à valider$/i))) {
    const n = Number(m[1]);
    return pickLang(lang, {
      en: `on leave · ${m[1]} ${n === 1 ? "request" : "requests"} to approve`,
      es: `de vacaciones · ${m[1]} ${n === 1 ? "solicitud" : "solicitudes"} por validar`,
      pt: `de férias · ${m[1]} ${n === 1 ? "pedido" : "pedidos"} por validar`,
      ar: `في إجازة · ${m[1]} طلبات للاعتماد`,
    });
  }

  // « 3 déjà échus »
  if ((m = norm.match(/^(\d+)\s+déjà\s+échus?$/i))) {
    const n = Number(m[1]);
    return pickLang(lang, {
      en: `${m[1]} already expired`,
      es: `${m[1]} ya ${n === 1 ? "vencido" : "vencidos"}`,
      pt: `${m[1]} já ${n === 1 ? "vencido" : "vencidos"}`,
      ar: `${m[1]} منتهية بالفعل`,
    });
  }

  // « prochain : X le DD/MM/YYYY »
  if ((m = norm.match(/^prochain\s*:\s*(.+?)\s+le\s+(\S+)$/i))) {
    return pickLang(lang, {
      en: `next: ${m[1]} on ${m[2]}`,
      es: `próximo: ${m[1]} el ${m[2]}`,
      pt: `próximo: ${m[1]} em ${m[2]}`,
      ar: `التالي: ${m[1]} في ${m[2]}`,
    });
  }

  // « aucun dans les 60 jours »
  if ((m = norm.match(/^aucun dans les\s+(\d+)\s+jours$/i))) {
    return pickLang(lang, {
      en: `none within ${m[1]} days`,
      es: `ninguno en los próximos ${m[1]} días`,
      pt: `nenhum nos próximos ${m[1]} dias`,
      ar: `لا يوجد خلال ${m[1]} يومًا`,
    });
  }

  // « 1 en attente · 0 terminé »
  if ((m = norm.match(/^(\d+)\s+en attente\s*·\s*(\d+)\s+terminés?$/i))) {
    return pickLang(lang, {
      en: `${m[1]} pending · ${m[2]} completed`,
      es: `${m[1]} pendiente${Number(m[1]) === 1 ? "" : "s"} · ${m[2]} completado${Number(m[2]) === 1 ? "" : "s"}`,
      pt: `${m[1]} pendente${Number(m[1]) === 1 ? "" : "s"} · ${m[2]} concluído${Number(m[2]) === 1 ? "" : "s"}`,
      ar: `${m[1]} قيد الانتظار · ${m[2]} مكتمل`,
    });
  }

  // « 2 nouveaux ce mois-ci »
  if ((m = norm.match(/^(\d+)\s+nouveaux?\s+ce mois-ci$/i))) {
    return pickLang(lang, {
      en: `${m[1]} new this month`,
      es: `${m[1]} nuevo${Number(m[1]) === 1 ? "" : "s"} este mes`,
      pt: `${m[1]} novo${Number(m[1]) === 1 ? "" : "s"} este mês`,
      ar: `${m[1]} جديد هذا الشهر`,
    });
  }

  // « 3 contrats échus ou à échéance sous 60 jours »
  if ((m = norm.match(/^(\d+)\s+contrats?\s+échus?\s+ou à échéance sous\s+(\d+)\s+jours$/i))) {
    const n = Number(m[1]);
    return pickLang(lang, {
      en: `${m[1]} ${n === 1 ? "contract" : "contracts"} expired or expiring within ${m[2]} days`,
      es: `${m[1]} ${n === 1 ? "contrato vencido o por vencer" : "contratos vencidos o por vencer"} en ${m[2]} días`,
      pt: `${m[1]} ${n === 1 ? "contrato vencido ou a vencer" : "contratos vencidos ou a vencer"} em ${m[2]} dias`,
      ar: `${m[1]} عقود منتهية أو تنتهي خلال ${m[2]} يومًا`,
    });
  }

  // « 2 contrats arrivent à échéance sous 60 jours »
  if ((m = norm.match(/^(\d+)\s+contrats?\s+arrivent?\s+à échéance sous\s+(\d+)\s+jours$/i))) {
    const n = Number(m[1]);
    return pickLang(lang, {
      en: `${m[1]} ${n === 1 ? "contract expires" : "contracts expire"} within ${m[2]} days`,
      es: `${m[1]} ${n === 1 ? "contrato vence" : "contratos vencen"} en ${m[2]} días`,
      pt: `${m[1]} ${n === 1 ? "contrato vence" : "contratos vencem"} em ${m[2]} dias`,
      ar: `${m[1]} عقود تنتهي خلال ${m[2]} يومًا`,
    });
  }

  // « 3 bulletins de paie à valider »
  if ((m = norm.match(/^(\d+)\s+bulletins?\s+de paie à valider$/i))) {
    const n = Number(m[1]);
    return pickLang(lang, {
      en: `${m[1]} ${n === 1 ? "payslip" : "payslips"} to validate`,
      es: `${m[1]} ${n === 1 ? "nómina" : "nóminas"} por validar`,
      pt: `${m[1]} ${n === 1 ? "recibo de vencimento" : "recibos de vencimento"} por validar`,
      ar: `${m[1]} كشوف رواتب للاعتماد`,
    });
  }

  // « 2 demandes de congé à valider / traiter »
  if ((m = norm.match(/^(\d+)\s+demandes?\s+de congé à\s+(valider|traiter)$/i))) {
    const n = Number(m[1]);
    return pickLang(lang, {
      en: `${m[1]} leave ${n === 1 ? "request" : "requests"} to review`,
      es: `${m[1]} ${n === 1 ? "solicitud" : "solicitudes"} de permiso por revisar`,
      pt: `${m[1]} ${n === 1 ? "pedido" : "pedidos"} de férias a tratar`,
      ar: `${m[1]} طلبات إجازة للمراجعة`,
    });
  }

  // « 2 demandes sur le périmètre »
  if ((m = norm.match(/^(\d+)\s+demandes?\s+sur le périmètre$/i))) {
    const n = Number(m[1]);
    return pickLang(lang, {
      en: `${m[1]} ${n === 1 ? "request" : "requests"} in scope`,
      es: `${m[1]} ${n === 1 ? "solicitud" : "solicitudes"} en el perímetro`,
      pt: `${m[1]} ${n === 1 ? "pedido" : "pedidos"} no perímetro`,
      ar: `${m[1]} طلبات ضمن النطاق`,
    });
  }

  // « 1 projet en attente »
  if ((m = norm.match(/^(\d+)\s+projets?\s+en attente$/i))) {
    const n = Number(m[1]);
    return pickLang(lang, {
      en: `${m[1]} pending ${n === 1 ? "project" : "projects"}`,
      es: `${m[1]} ${n === 1 ? "proyecto" : "proyectos"} pendiente${n === 1 ? "" : "s"}`,
      pt: `${m[1]} ${n === 1 ? "projeto" : "projetos"} pendente${n === 1 ? "" : "s"}`,
      ar: `${m[1]} مشاريع قيد الانتظار`,
    });
  }

  // « 2 tickets urgents ouverts »
  if ((m = norm.match(/^(\d+)\s+tickets?\s+urgents?\s+ouverts?$/i))) {
    const n = Number(m[1]);
    return pickLang(lang, {
      en: `${m[1]} open urgent ${n === 1 ? "ticket" : "tickets"}`,
      es: `${m[1]} ${n === 1 ? "ticket urgente abierto" : "tickets urgentes abiertos"}`,
      pt: `${m[1]} ${n === 1 ? "ticket urgente aberto" : "tickets urgentes abertos"}`,
      ar: `${m[1]} تذاكر عاجلة مفتوحة`,
    });
  }

  // « 2 congés en attente »
  if ((m = norm.match(/^(\d+)\s+congés?\s+en attente$/i))) {
    const n = Number(m[1]);
    return pickLang(lang, {
      en: `${m[1]} pending ${n === 1 ? "leave" : "leaves"}`,
      es: `${m[1]} ${n === 1 ? "permiso pendiente" : "permisos pendientes"}`,
      pt: `${m[1]} ${n === 1 ? "licença pendente" : "licenças pendentes"}`,
      ar: `${m[1]} إجازات معلّقة`,
    });
  }

  // « · 1 congé »
  if ((m = norm.match(/^·\s*(\d+)\s+congés?$/i))) {
    return pickLang(lang, {
      en: `· ${m[1]} on leave`,
      es: `· ${m[1]} de permiso`,
      pt: `· ${m[1]} de férias`,
      ar: `· ${m[1]} في إجازة`,
    });
  }

  // « État de santé « X » — siège et entreprises mères. »
  if ((m = norm.match(/^État de santé\s*«\s*(.+?)\s*»\s*—\s*siège et (entreprises mères|filiales)(?:\s+en un coup d'œil)?\.?$/i))) {
    const isMothers = m[2].toLowerCase().includes("mères");
    return pickLang(lang, {
      en: `Health status "${m[1]}" — headquarters and ${isMothers ? "parent companies" : "subsidiaries"}.`,
      es: `Estado de salud «${m[1]}» — sede y ${isMothers ? "empresas matrices" : "filiales"}.`,
      pt: `Estado de saúde «${m[1]}» — sede e ${isMothers ? "empresas-mãe" : "filiais"}.`,
      ar: `الحالة العامة «${m[1]}» — المقر الرئيسي و${isMothers ? "الشركات الأم" : "الفروع"}.`,
    });
  }

  // « Filiales rattachées à « X ». »
  if ((m = norm.match(/^Filiales rattachées à\s*«\s*(.+?)\s*»\.?$/i))) {
    return pickLang(lang, {
      en: `Subsidiaries attached to "${m[1]}".`,
      es: `Filiales vinculadas a «${m[1]}».`,
      pt: `Filiais associadas a «${m[1]}».`,
      ar: `الفروع التابعة لـ «${m[1]}».`,
    });
  }

  // « Chiffre d'affaires par mois · 2026 »
  if ((m = norm.match(/^Chiffre d'affaires par mois\s*·\s*(\d{4})$/i))) {
    return pickLang(lang, {
      en: `Monthly revenue · ${m[1]}`,
      es: `Facturación mensual · ${m[1]}`,
      pt: `Volume de negócios mensal · ${m[1]}`,
      ar: `رقم الأعمال الشهري · ${m[1]}`,
    });
  }

  // « CA 2026 »
  if ((m = norm.match(/^CA\s+(\d{4})$/))) {
    return pickLang(lang, {
      en: `Revenue ${m[1]}`,
      es: `Facturación ${m[1]}`,
      pt: `VN ${m[1]}`,
      ar: `رقم الأعمال ${m[1]}`,
    });
  }

  // « Paie · écritures comptables · novembre 2025 »
  if ((m = norm.match(/^Paie\s*·\s*écritures comptables\s*·\s*(.+)$/i))) {
    const per = translateMonthPeriod(m[1], lang) || m[1];
    return pickLang(lang, {
      en: `Payroll · accounting entries · ${per}`,
      es: `Nómina · asientos contables · ${per}`,
      pt: `Salários · lançamentos contabilísticos · ${per}`,
      ar: `الرواتب · القيود المحاسبية · ${per}`,
    });
  }

  // « compte 422 »
  if ((m = norm.match(/^compte\s+(.+)$/i))) {
    return pickLang(lang, {
      en: `account ${m[1]}`,
      es: `cuenta ${m[1]}`,
      pt: `conta ${m[1]}`,
      ar: `حساب ${m[1]}`,
    });
  }

  // « Il y a 5 min / 2 h / 3 j »
  if ((m = norm.match(/^Il y a\s+(\d+)\s*(min|h|j)$/i))) {
    const unit = m[2].toLowerCase();
    return pickLang(lang, {
      en: unit === "min" ? `${m[1]} min ago` : unit === "h" ? `${m[1]}h ago` : `${m[1]}d ago`,
      es: unit === "min" ? `Hace ${m[1]} min` : unit === "h" ? `Hace ${m[1]} h` : `Hace ${m[1]} d`,
      pt: unit === "min" ? `Há ${m[1]} min` : unit === "h" ? `Há ${m[1]} h` : `Há ${m[1]} d`,
      ar: unit === "min" ? `منذ ${m[1]} د` : unit === "h" ? `منذ ${m[1]} س` : `منذ ${m[1]} ي`,
    });
  }

  // « 2 non lues »
  if ((m = norm.match(/^(\d+)\s+non lues?$/i))) {
    return pickLang(lang, {
      en: `${m[1]} unread`,
      es: `${m[1]} sin leer`,
      pt: `${m[1]} não lida${Number(m[1]) === 1 ? "" : "s"}`,
      ar: `${m[1]} غير مقروءة`,
    });
  }

  // « X jours » / « X jour »
  if ((m = norm.match(/^(\d+(?:[.,]\d+)?)\s+jours?$/i))) {
    const n = Number(m[1].replace(",", "."));
    return pickLang(lang, {
      en: `${m[1]} ${n === 1 ? "day" : "days"}`,
      es: `${m[1]} ${n === 1 ? "día" : "días"}`,
      pt: `${m[1]} ${n === 1 ? "dia" : "dias"}`,
      ar: `${m[1]} ${n === 1 ? "يوم" : "أيام"}`,
    });
  }

  // « Page 1 sur 3 »
  if ((m = norm.match(/^Page\s+(\d+)\s+sur\s+(\d+)$/i))) {
    return pickLang(lang, {
      en: `Page ${m[1]} of ${m[2]}`,
      es: `Página ${m[1]} de ${m[2]}`,
      pt: `Página ${m[1]} de ${m[2]}`,
      ar: `صفحة ${m[1]} من ${m[2]}`,
    });
  }

  // « 1–10 sur 25 » / « 1-10 sur 25 »
  if ((m = norm.match(/^(\d+\s*[–-]\s*\d+)\s+sur\s+(\d+)$/i))) {
    return pickLang(lang, {
      en: `${m[1]} of ${m[2]}`,
      es: `${m[1]} de ${m[2]}`,
      pt: `${m[1]} de ${m[2]}`,
      ar: `${m[1]} من ${m[2]}`,
    });
  }

  // « Chargement des X… » / « Chargement de X… »
  if ((m = norm.match(/^Chargement\s+(?:des|de la|du|de l'|de)\s+.+?[.…]?$/i))) {
    return pickLang(lang, {
      en: "Loading…",
      es: "Cargando…",
      pt: "A carregar…",
      ar: "جارٍ التحميل…",
    });
  }

  // « factures émises en décembre »
  if ((m = norm.match(/^factures émises en\s+(.+)$/i))) {
    const mon = translateMonthPeriod(m[1], lang) || m[1];
    return pickLang(lang, {
      en: `invoices issued in ${mon}`,
      es: `facturas emitidas en ${mon}`,
      pt: `faturas emitidas em ${mon}`,
      ar: `فواتير صادرة في ${mon}`,
    });
  }

  // « X filiales actives »
  if ((m = norm.match(/^(\d+)\s+filiales?\s+actives?$/i))) {
    const n = Number(m[1]);
    return pickLang(lang, {
      en: `${m[1]} active ${n === 1 ? "subsidiary" : "subsidiaries"}`,
      es: `${m[1]} ${n === 1 ? "filial activa" : "filiales activas"}`,
      pt: `${m[1]} ${n === 1 ? "filial ativa" : "filiais ativas"}`,
      ar: `${m[1]} فروع نشطة`,
    });
  }

  // « X entreprises mères »
  if ((m = norm.match(/^(\d+)\s+entreprises?\s+mères?$/i))) {
    const n = Number(m[1]);
    return pickLang(lang, {
      en: `${m[1]} parent ${n === 1 ? "company" : "companies"}`,
      es: `${m[1]} ${n === 1 ? "empresa matriz" : "empresas matrices"}`,
      pt: `${m[1]} ${n === 1 ? "empresa-mãe" : "empresas-mãe"}`,
      ar: `${m[1]} شركات أم`,
    });
  }

  // « X bulletins ne sont pas encore validés : les montants peuvent encore changer. »
  if ((m = norm.match(/^(\d+)\s+bulletins?\s+(?:ne sont|n'est)\s+pas encore validés?\s*:\s*les montants peuvent encore changer\.?$/i))) {
    const n = Number(m[1]);
    return pickLang(lang, {
      en: `${m[1]} ${n === 1 ? "payslip is" : "payslips are"} not validated yet: amounts may still change.`,
      es: `${m[1]} ${n === 1 ? "nómina aún no está validada" : "nóminas aún no están validadas"}: los importes pueden cambiar.`,
      pt: `${m[1]} ${n === 1 ? "recibo ainda não foi validado" : "recibos ainda não foram validados"}: os montantes ainda podem mudar.`,
      ar: `${m[1]} كشوف رواتب غير معتمدة بعد: قد تتغير المبالغ.`,
    });
  }

  // « · Inde, Guinée-Bissau, Canada »
  if ((m = norm.match(/^·\s*(.+)$/))) {
    const countries = translateCountryList(m[1], lang);
    if (countries) return `· ${countries}`;
  }

  return null;
}

/**
 * Traduit une chaîne dynamique ou statique française vers `lang` (`en`, `es`, `pt`, `ar`).
 * Si la chaîne n'est pas reconnue (ex. nom d'entreprise, nom propre, montant), elle est renvoyée telle quelle.
 */
export function translateDynamicString(rawText, lang) {
  if (!rawText || lang === "fr" || LANG_INDEX[lang] === undefined) return rawText;
  const str = String(rawText);
  if (!/[a-zA-ZÀ-ÿ]/.test(str)) return rawText;

  const leadMatch = str.match(/^\s*/);
  const trailMatch = str.match(/\s*$/);
  const lead = leadMatch ? leadMatch[0] : "";
  const trail = trailMatch ? trailMatch[0] : "";
  const core = str.slice(lead.length, str.length - trail.length);
  if (!core) return rawText;

  // Gestion d'un « : » final éventuel (ex. « Statut : »)
  let suffix = "";
  let base = core;
  const colonMatch = core.match(/^(.+?)(\s*:\s*)$/);
  if (colonMatch && !NORMALIZED_MAP.exact.has(normalizePhrase(core))) {
    base = colonMatch[1];
    suffix = colonMatch[2];
  }

  const norm = normalizePhrase(base);
  const idx = LANG_INDEX[lang];

  // 1. Correspondance exacte du dictionnaire
  const exactTuple = NORMALIZED_MAP.exact.get(norm);
  if (exactTuple) {
    return `${lead}${exactTuple[idx]}${suffix}${trail}`;
  }

  // 2. Motifs dynamiques (KPIs, dates, compteurs, notifications…)
  const patternResult = applyPatterns(norm, lang);
  if (patternResult) {
    return `${lead}${patternResult}${suffix}${trail}`;
  }

  // 3. Mois seuls ou « mois année » (ex. « janv. », « novembre 2025 »)
  const monthResult = translateMonthPeriod(norm, lang);
  if (monthResult) {
    return `${lead}${monthResult}${suffix}${trail}`;
  }

  // 4. Correspondance insensible à la casse (uniquement pour expressions de 4+ caractères)
  if (norm.length >= 4) {
    const lowerTuple = NORMALIZED_MAP.lower.get(norm.toLowerCase());
    if (lowerTuple) {
      let out = lowerTuple[idx];
      if (norm[0] === norm[0].toLowerCase() && lang !== "ar") {
        out = out.charAt(0).toLowerCase() + out.slice(1);
      }
      return `${lead}${out}${suffix}${trail}`;
    }
  }

  // 5. Pays ou liste de pays (ex. « Inde, Guinée-Bissau, Canada »)
  const countrySingle = translateCountryName(norm, lang);
  if (countrySingle && countrySingle !== norm) {
    return `${lead}${countrySingle}${suffix}${trail}`;
  }
  const countryList = translateCountryList(norm, lang);
  if (countryList) {
    return `${lead}${countryList}${suffix}${trail}`;
  }

  return rawText;
}
