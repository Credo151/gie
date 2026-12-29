import { Router } from "express";
import { authenticate, requireEmployee } from "../../middleware/auth.js";
import {
  listEmployeeAssignments,
  updateEmployeeAssignment,
} from "../../services/employeeAssignmentService.js";
import { resolveEmployeeContext } from "./context.js";

const router = Router();

router.use(authenticate, requireEmployee);

router.get("/", async (req, res) => {
  const ctx = await resolveEmployeeContext(req, res);
  if (!ctx) return undefined;
  try {
    return res.json(await listEmployeeAssignments(ctx.companyId, ctx.employeeId));
  } catch (err) {
    return res.status(err.status || 500).json({ message: err.message });
  }
});

router.patch("/:id", async (req, res) => {
  const ctx = await resolveEmployeeContext(req, res);
  if (!ctx) return undefined;
  if (!req.body?.status) {
    return res.status(400).json({ message: "Le statut est requis" });
  }
  try {
    return res.json(
      await updateEmployeeAssignment(
        ctx.companyId,
        ctx.employeeId,
        req.params.id,
        { status: req.body.status },
        { employeeOnlyStatus: true },
      ),
    );
  } catch (err) {
    return res.status(err.status || 500).json({ message: err.message });
  }
});

export default router;
