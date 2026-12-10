/** Brouillon wizard nouvel employé — sessionStorage uniquement (pas la liste RH). */

export const EMPLOYE_WIZARD_DRAFT_KEY = "gie_rh_employe_wizard_draft";

const STEPS_COUNT = 5;

export function readEmployeWizardDraft() {
 try {
 const raw = sessionStorage.getItem(EMPLOYE_WIZARD_DRAFT_KEY);
 if (!raw) return null;
 const parsed = JSON.parse(raw);
 if (!parsed?.form || typeof parsed.form !== "object") return null;
 const p = parsed.form.personnel || {};
 const label =
 [p.prenoms, p.nom].filter(Boolean).join(" ").trim() ||
 p.email ||
 "Employé en cours";
 return {
 form: parsed.form,
 step: Math.min(Math.max(0, Number(parsed.step) || 0), STEPS_COUNT - 1),
 savedAt: parsed.savedAt || null,
 label,
 };
 } catch {
 return null;
 }
}

export function writeEmployeWizardDraft(form, step) {
 try {
 const safeDocs = { ...(form.documents || {}) };
 ["contrat", "identite", "diplomes", "certificatMedical"].forEach((k) => {
 const v = safeDocs[k];
 if (v && typeof v === "object" && (v.dataUrl || v.file)) {
 safeDocs[k] = {
 name: v.name || "document",
 type: v.type || "",
 size: v.size || 0,
 skipped: true,
 };
 }
 });
 sessionStorage.setItem(
 EMPLOYE_WIZARD_DRAFT_KEY,
 JSON.stringify({
 form: { ...form, documents: safeDocs },
 step,
 savedAt: new Date().toISOString(),
 }),
 );
 } catch {
 /* ignore quota */
 }
}

export function clearEmployeWizardDraft() {
 try {
 sessionStorage.removeItem(EMPLOYE_WIZARD_DRAFT_KEY);
 } catch {
 /* ignore */
 }
}
