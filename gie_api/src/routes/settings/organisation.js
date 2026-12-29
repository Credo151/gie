import { Router } from "express";
import { authenticate, requireCompanyStaff } from "../../middleware/auth.js";
import { EMPLOYEE } from "../../constants/roles.js";
import { COMPANY_ADMIN_ROLES } from "../../constants/roles.js";
import {
  FUNCTION_DOMAINS,
  APPOINTMENT_KINDS,
  APPOINTMENT_LABELS,
  defaultActionsForAppointment,
  defaultPermissionsForAppointment,
} from "../../constants/groupAppointments.js";
import {
  createAppointment,
  deleteAppointment,
  getAppointmentByUserId,
  holdingIdForCompany,
  isPdg,
  isSecondaryAdmin,
  listAppointments,
  listCompanyActivity,
  listGroupCountries,
  resetAppointmentPassword,
  setAppointmentStatus,
  updateAppointment,
} from "../../services/groupAppointmentService.js";
import { auditFromRequest } from "../../utils/requestMeta.js";

const router = Router();
router.use(authenticate, requireCompanyStaff);
router.use((req, res, next) => {
  if (req.user?.role === EMPLOYEE) {
    return res.status(403).json({ message: "Accès réservé à l'organisation" });
  }
  return next();
});

function handle(fn) {
  return async (req, res) => {
    try {
      await fn(req, res);
    } catch (err) {
      res.status(err.status || 500).json({ message: err.message });
    }
  };
}

router.get(
  "/catalogue",
  handle(async (req, res) => {
    const holdingId = await holdingIdForCompany(req.user.companyId);
    const appointment = await getAppointmentByUserId(req.user.sub);
    res.json({
      holdingId,
      pdg: await isPdg(req.user),
      secondaryAdmin: await isSecondaryAdmin(req.user),
      appointment,
      kinds: APPOINTMENT_KINDS.map((kind) => ({ kind, label: APPOINTMENT_LABELS[kind] })),
      domains: Object.entries(FUNCTION_DOMAINS)
        .filter(([id]) => id !== "other")
        .map(([id, domain]) => ({
          id,
          label: domain.label,
          title: domain.title,
          rank: domain.rank,
        })),
      countries: holdingId
        ? (await listGroupCountries(holdingId)).filter((country) => {
            if (!appointment || (appointment.kind !== "country" && appointment.kind !== "regional")) {
              return true;
            }
            return appointment.countries.some(
              (allowed) => allowed.toLowerCase() === country.toLowerCase(),
            );
          })
        : [],
      defaults: Object.fromEntries(
        APPOINTMENT_KINDS.map((kind) => [kind, defaultPermissionsForAppointment(kind)]),
      ),
      actionDefaults: Object.fromEntries(
        APPOINTMENT_KINDS.map((kind) => [kind, defaultActionsForAppointment(kind)]),
      ),
      functionalDefaults: Object.fromEntries(
        Object.keys(FUNCTION_DOMAINS).map((domain) => [
          domain,
          defaultPermissionsForAppointment("functional", domain),
        ]),
      ),
    });
  }),
);

router.get(
  "/nominations",
  handle(async (req, res) => {
    const holdingId = await holdingIdForCompany(req.user.companyId);
    if (!holdingId) return res.json([]);
    const appointment = await getAppointmentByUserId(req.user.sub);
    const all = await listAppointments(holdingId);
    if ((await isPdg(req.user)) || (await isSecondaryAdmin(req.user))) {
      // Le siège voit les grands postes qu'il nomme. Les responsables sont gérés
      // par les directeurs de pays ou régionaux, dans leurs propres espaces.
      return res.json(all.filter((item) => item.kind !== "responsable"));
    }
    if (appointment?.kind === "country" || appointment?.kind === "regional") {
      const countries = new Set(appointment.countries.map((country) => country.toLowerCase()));
      return res.json(
        all.filter(
          (item) =>
            item.kind === "responsable" &&
            item.countries.some((country) => countries.has(country.toLowerCase())),
        ),
      );
    }
    return res.status(403).json({ message: "Accès aux nominations refusé" });
  }),
);

router.post(
  "/nominations",
  handle(async (req, res) => {
    res.status(201).json(await createAppointment(req.user, req.body || {}, await auditFromRequest(req)));
  }),
);

router.patch(
  "/nominations/:userId",
  handle(async (req, res) => {
    res.json(await updateAppointment(req.user, req.params.userId, req.body || {}, await auditFromRequest(req)));
  }),
);

router.patch(
  "/nominations/:userId/status",
  handle(async (req, res) => {
    res.json(
      await setAppointmentStatus(
        req.user,
        req.params.userId,
        req.body?.status,
        await auditFromRequest(req),
      ),
    );
  }),
);

router.post(
  "/nominations/:userId/reset-password",
  handle(async (req, res) => {
    res.json(await resetAppointmentPassword(req.user, req.params.userId, await auditFromRequest(req)));
  }),
);

router.delete(
  "/nominations/:userId",
  handle(async (req, res) => {
    await deleteAppointment(req.user, req.params.userId, await auditFromRequest(req));
    res.status(204).end();
  }),
);

router.get(
  "/journal",
  handle(async (req, res) => {
    const appointment = await getAppointmentByUserId(req.user.sub);
    const allowed =
      COMPANY_ADMIN_ROLES.includes(req.user.role) ||
      appointment?.kind === "secondary_admin" ||
      appointment?.kind === "country" ||
      appointment?.kind === "regional";
    if (!allowed) {
      return res.status(403).json({ message: "Journal réservé à l'organisation de l'entreprise" });
    }
    res.json(await listCompanyActivity(req.user, req.query.limit));
  }),
);

export default router;
