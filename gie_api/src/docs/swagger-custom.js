/**
 * Swagger UI — bandeaux de rôle uniquement (le nom du module reste tel quel dans le tag).
 * TAG_ROLE_MAP est injecté depuis swaggerTags.js pour rester aligné.
 */
(function () {
  const TAG_ROLE_MAP = /*GIE_TAG_ROLE_MAP*/ {};

  const ROLE_CLASS = {
    COMMUN: "gie-swagger-role--commun",
    "SUPER-ADMIN": "gie-swagger-role--super-admin",
    RH: "gie-swagger-role--rh",
    EMPLOYÉ: "gie-swagger-role--employee",
  };

  let done = false;
  let attempts = 0;
  const MAX_ATTEMPTS = 40;

  function getTagName(section) {
    const tagLink = section.querySelector(".opblock-tag");
    if (!tagLink) return "";

    const dataTag = tagLink.getAttribute("data-tag");
    if (dataTag) return dataTag.trim();

    const label = tagLink.querySelector(".gie-module-label");
    if (label) return label.textContent.trim();

    const clone = tagLink.cloneNode(true);
    clone.querySelectorAll("small").forEach((el) => el.remove());
    clone.querySelectorAll(".gie-module-label").forEach((el) => el.remove());
    return clone.textContent.replace(/\s+/g, " ").trim();
  }

  function insertMatrixBanner() {
    if (document.querySelector(".gie-swagger-matrix-banner")) return;
    const info = document.querySelector(".swagger-ui .information-container");
    if (!info) return;

    const banner = document.createElement("div");
    banner.className = "gie-swagger-matrix-banner";
    banner.innerHTML =
      "<strong>Matrice des permissions</strong> — " +
      '<a href="/api/permissions/matrix" target="_blank" rel="noopener">/api/permissions/matrix</a>';
    info.appendChild(banner);
  }

  function enhanceTagSections() {
    if (done) return true;

    const sections = document.querySelectorAll(
      ".swagger-ui .opblock-tag-section",
    );
    if (!sections.length) return false;

    document.querySelectorAll(".gie-swagger-role").forEach((el) => el.remove());
    document
      .querySelectorAll(".gie-module-label")
      .forEach((el) => el.remove());

    let lastRole = null;

    sections.forEach((section) => {
      const tagName = getTagName(section);
      const role = TAG_ROLE_MAP[tagName] || "AUTRE";

      if (role !== lastRole) {
        const header = document.createElement("div");
        header.className = `gie-swagger-role ${ROLE_CLASS[role] || ""}`.trim();
        header.innerHTML = `<h2>${role}</h2>`;
        section.parentNode.insertBefore(header, section);
        lastRole = role;
      }
    });

    done = true;
    return true;
  }

  function tick() {
    if (done) return;
    attempts += 1;
    insertMatrixBanner();
    const ok = enhanceTagSections();
    if (!ok && attempts < MAX_ATTEMPTS) {
      window.setTimeout(tick, 250);
    }
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", () => window.setTimeout(tick, 300));
  } else {
    window.setTimeout(tick, 300);
  }
})();
