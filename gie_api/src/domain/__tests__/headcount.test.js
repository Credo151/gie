/**
 * Exécution : node --test src/domain/__tests__/headcount.test.js
 */
import assert from "node:assert/strict";
import { describe, test } from "node:test";
import {
  QUOTA_ALERT_LEVEL,
  QUOTA_STATUS,
  alertRank,
  billingPeriod,
  isBillableStatut,
  monthlyPeak,
  normalizeTolerancePct,
  normalizeWarnPct,
  overage,
  quotaAlertLevel,
  quotaAlertMessage,
  quotaLimits,
  quotaStatus,
  warnThreshold,
} from "../headcount.js";

describe("effectif facturable", () => {
  test("Actif, En congé et fiche sans statut comptent ; Inactif non", () => {
    assert.equal(isBillableStatut("Actif"), true);
    assert.equal(isBillableStatut("En congé"), true);
    assert.equal(isBillableStatut(null), true);
    assert.equal(isBillableStatut("Inactif"), false);
  });

  test("période de facturation en UTC", () => {
    assert.equal(billingPeriod(new Date("2026-12-31T23:30:00Z")), "2026-12");
    assert.equal(billingPeriod(new Date("2027-01-01T00:00:00Z")), "2027-01");
  });
});

describe("quota et tolérance", () => {
  test("plafond = quota + tolérance arrondie au supérieur", () => {
    assert.equal(quotaLimits(50, 10).hardLimit, 55);
    assert.equal(quotaLimits(10, 10).hardLimit, 11);
    assert.equal(quotaLimits(5, 10).hardLimit, 6);
    assert.equal(quotaLimits(300, 0).hardLimit, 300);
  });

  test("sans quota : illimité", () => {
    const limits = quotaLimits(null, 10);
    assert.equal(limits.hardLimit, null);
    assert.equal(quotaStatus(10_000, limits), QUOTA_STATUS.UNLIMITED);
    assert.equal(overage(10_000, limits), 0);
  });

  test("statuts : ok, tolérance, dépassé", () => {
    const limits = quotaLimits(50, 10);
    assert.equal(quotaStatus(50, limits), QUOTA_STATUS.OK);
    assert.equal(quotaStatus(51, limits), QUOTA_STATUS.TOLERANCE);
    assert.equal(quotaStatus(55, limits), QUOTA_STATUS.TOLERANCE);
    assert.equal(quotaStatus(56, limits), QUOTA_STATUS.EXCEEDED);
  });

  test("tolérance bornée entre 0 et 100 %, 10 % par défaut", () => {
    assert.equal(normalizeTolerancePct(-5), 0);
    assert.equal(normalizeTolerancePct(250), 100);
    assert.equal(normalizeTolerancePct("abc"), 10);
  });
});

describe("niveaux d'alerte du quota", () => {
  const limits = quotaLimits(50, 10);

  test("seuil d'alerte à 80 % du quota, au moins 1", () => {
    assert.equal(warnThreshold(50, 80), 40);
    assert.equal(warnThreshold(5, 80), 4);
    assert.equal(warnThreshold(1, 80), 1);
    assert.equal(warnThreshold(null, 80), null);
  });

  test("proche, atteint, tolérance, bloqué", () => {
    assert.equal(quotaAlertLevel(39, limits, 80), QUOTA_ALERT_LEVEL.NONE);
    assert.equal(quotaAlertLevel(40, limits, 80), QUOTA_ALERT_LEVEL.NEAR);
    assert.equal(quotaAlertLevel(50, limits, 80), QUOTA_ALERT_LEVEL.REACHED);
    assert.equal(quotaAlertLevel(52, limits, 80), QUOTA_ALERT_LEVEL.TOLERANCE);
    assert.equal(quotaAlertLevel(55, limits, 80), QUOTA_ALERT_LEVEL.BLOCKED);
  });

  test("sans tolérance, le quota atteint bloque ; sans quota, aucune alerte", () => {
    assert.equal(quotaAlertLevel(10, quotaLimits(10, 0), 80), QUOTA_ALERT_LEVEL.BLOCKED);
    assert.equal(quotaAlertLevel(9_999, quotaLimits(null, 10), 80), QUOTA_ALERT_LEVEL.NONE);
  });

  test("gravité croissante et seuil borné entre 1 et 99 %", () => {
    assert.ok(alertRank("near") < alertRank("reached"));
    assert.ok(alertRank("reached") < alertRank("tolerance"));
    assert.ok(alertRank("tolerance") < alertRank("blocked"));
    assert.equal(normalizeWarnPct(0), 1);
    assert.equal(normalizeWarnPct(500), 99);
    assert.equal(normalizeWarnPct("abc"), 80);
  });

  test("chaque niveau a un message invitant à agir", () => {
    const usage = { current: 40, quota: 50, hardLimit: 55, tolerancePct: 10, isGroup: true };
    for (const level of ["near", "reached", "tolerance", "blocked"]) {
      assert.match(quotaAlertMessage(level, usage), /plafond|offre/);
    }
    assert.match(quotaAlertMessage("near", usage), /votre groupe/);
    assert.equal(quotaAlertMessage("none", usage), "");
  });
});

describe("pic mensuel", () => {
  test("supprimer des fiches en fin de mois ne baisse pas le pic", () => {
    assert.equal(monthlyPeak({ peak: 48, openingCount: 40, liveCount: 30 }), 48);
  });

  test("l'effectif d'ouverture compte si aucun mouvement plus haut", () => {
    assert.equal(monthlyPeak({ peak: null, openingCount: 42, liveCount: 42 }), 42);
    assert.equal(monthlyPeak({ peak: 35, openingCount: 42 }), 42);
  });

  test("surplus facturé sur le pic, au-delà du quota", () => {
    const limits = quotaLimits(50, 10);
    assert.equal(overage(53, limits), 3);
    assert.equal(overage(47, limits), 0);
  });
});
