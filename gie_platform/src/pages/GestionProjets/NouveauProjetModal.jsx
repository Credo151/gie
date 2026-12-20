import React, { useEffect, useMemo, useRef, useState } from "react";
import SurfaceModal from "../../components/ui/SurfaceModal";
import StatusPill from "../../components/ui/StatusPill";
import { getEmployes } from "../../services/employesService";
import {
  computeProjectStatusFromDates,
  isValidProjectDate,
  PROJECT_DATE_MAX,
  PROJECT_DATE_MIN,
} from "../../services/projetService";
import "../../styles/produits.css";
import "../../styles/gestion-projets.css";

const CHIP_COLORS = ["#E8D4B8", "#C9D8F0", "#D8E8D4", "#E8D0E0", "#F0E0C4"];
const MAX_COVER_BYTES = 1.5 * 1024 * 1024;

function initialsFromName(name) {
  const p = String(name || "")
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (!p.length) return "?";
  if (p.length === 1) return p[0].slice(0, 2).toUpperCase();
  return (p[0][0] + p[p.length - 1][0]).toUpperCase();
}

function employeLabel(emp) {
  return String(emp?.fullName || emp?.name || "").trim() || `Employé #${emp?.id}`;
}

function statusTone(status) {
  if (status === "Terminé") return "inactive";
  if (status === "En attente") return "busy";
  return "active";
}

/**
 * Création / édition projet — dates, statut auto, chef + équipe, cover.
 */
export default function NouveauProjetModal({
  open,
  onClose,
  onSave,
  initial = null,
  title = null,
}) {
  const isEdit = Boolean(initial?.id);
  const coverInputRef = useRef(null);

  const [nomProjet, setNomProjet] = useState("");
  const [dateDebut, setDateDebut] = useState("");
  const [dateFin, setDateFin] = useState("");
  const [chefId, setChefId] = useState("");
  const [equipeIds, setEquipeIds] = useState([]);
  const [equipePick, setEquipePick] = useState("");
  const [coverUrl, setCoverUrl] = useState("");
  const [coverName, setCoverName] = useState("");
  const [description, setDescription] = useState("");
  const [employes, setEmployes] = useState([]);
  const [loadingEmployes, setLoadingEmployes] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const dateError = useMemo(() => {
    if (dateDebut && !isValidProjectDate(dateDebut)) return "Date de début invalide.";
    if (dateFin && !isValidProjectDate(dateFin)) return "Date de fin invalide.";
    if (dateDebut && dateFin && dateFin < dateDebut) {
      return "La date de fin ne peut pas être antérieure à la date de début.";
    }
    return "";
  }, [dateDebut, dateFin]);

  const statut = useMemo(
    () => computeProjectStatusFromDates(dateDebut, dateFin),
    [dateDebut, dateFin],
  );

  const onDateDebutChange = (value) => {
    setDateDebut(value);
    if (value && dateFin && isValidProjectDate(value) && dateFin < value) setDateFin("");
  };

  useEffect(() => {
    if (!open) return;
    setNomProjet(initial?.name || "");
    setDateDebut(initial?.startDate || "");
    setDateFin(initial?.deadline || "");
    setDescription(initial?.desc || "");
    setCoverUrl(initial?.coverUrl || "");
    setCoverName(initial?.coverUrl ? "Cover actuel" : "");
    setEquipePick("");
    setError("");
    setSaving(false);

    const members = Array.isArray(initial?.members) ? initial.members : [];
    const chef = members.find((m) => m.role === "chef") || members[0];
    const team = members.filter((m) => m !== chef);
    setChefId(chef?.employeId || chef?.id || "");
    setEquipeIds(
      team
        .map((m) => String(m.employeId || m.id || ""))
        .filter(Boolean),
    );

    setLoadingEmployes(true);
    getEmployes()
      .then((list) => setEmployes(Array.isArray(list) ? list : []))
      .catch(() => setEmployes([]))
      .finally(() => setLoadingEmployes(false));
  }, [open, initial]);

  const employesById = useMemo(() => {
    const map = new Map();
    for (const emp of employes) {
      map.set(String(emp.id), emp);
    }
    return map;
  }, [employes]);

  const equipeOptions = useMemo(
    () =>
      employes.filter((emp) => {
        const id = String(emp.id);
        return id !== String(chefId) && !equipeIds.includes(id);
      }),
    [employes, chefId, equipeIds],
  );

  const addEquipeMember = (id) => {
    const value = String(id || "").trim();
    if (!value || value === String(chefId) || equipeIds.includes(value)) return;
    setEquipeIds((prev) => [...prev, value]);
    setEquipePick("");
  };

  const removeEquipeMember = (id) => {
    setEquipeIds((prev) => prev.filter((x) => x !== String(id)));
  };

  const onChefChange = (nextChefId) => {
    setChefId(nextChefId);
    if (nextChefId) {
      setEquipeIds((prev) => prev.filter((id) => id !== String(nextChefId)));
    }
  };

  const onCoverChange = (e) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      setError("Le cover doit être une image (JPG, PNG, WebP…).");
      return;
    }
    if (file.size > MAX_COVER_BYTES) {
      setError("Image trop lourde (max. 1,5 Mo).");
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      setCoverUrl(String(reader.result || ""));
      setCoverName(file.name);
      setError("");
    };
    reader.onerror = () => setError("Impossible de lire l’image.");
    reader.readAsDataURL(file);
  };

  const clearCover = () => {
    setCoverUrl("");
    setCoverName("");
  };

  const buildMembersPayload = () => {
    const members = [];
    if (chefId && employesById.has(String(chefId))) {
      const emp = employesById.get(String(chefId));
      members.push({
        id: String(emp.id),
        employeId: String(emp.id),
        name: employeLabel(emp),
        photo: emp.avatarUrl || emp.photo || "",
        role: "chef",
      });
    }
    for (const id of equipeIds) {
      const emp = employesById.get(String(id));
      if (!emp) continue;
      members.push({
        id: String(emp.id),
        employeId: String(emp.id),
        name: employeLabel(emp),
        photo: emp.avatarUrl || emp.photo || "",
        role: "membre",
      });
    }
    return members;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    const name = nomProjet.trim();
    if (!name) {
      setError("Le nom du projet est requis.");
      return;
    }
    if (dateError) {
      setError(dateError);
      return;
    }
    if (!chefId) {
      setError("Choisissez un chef de projet.");
      return;
    }
    setSaving(true);
    setError("");
    try {
      await onSave({
        name,
        startDate: dateDebut.trim(),
        deadline: dateFin.trim(),
        endDate: dateFin.trim(),
        status: statut,
        userStatus: statut,
        description: description.trim(),
        coverUrl: coverUrl.trim(),
        members: buildMembersPayload(),
      });
    } catch (err) {
      setError(err?.message || "Enregistrement impossible.");
      setSaving(false);
      return;
    }
    setSaving(false);
  };

  return (
    <SurfaceModal
      open={open}
      onClose={onClose}
      className="nouvelle-projet-modal"
      ariaLabel={title || (isEdit ? "Modifier le projet" : "Nouveau projet")}
    >
      <div className="nouvelle-projet-modal__header products-modal-header">
        <h2 className="products-modal-title nouvelle-projet-modal__title">
          {title || (isEdit ? "Modifier le projet" : "Nouveau projet")}
        </h2>
        <button
          type="button"
          className="products-modal-close"
          onClick={onClose}
          aria-label="Fermer"
        >
          ✕
        </button>
      </div>

      <form className="nouvelle-projet-modal__form" onSubmit={handleSubmit}>
        <label className="nouvelle-projet-modal__field">
          <span className="nouvelle-projet-modal__label">Nom projet</span>
          <input
            type="text"
            value={nomProjet}
            onChange={(e) => setNomProjet(e.target.value)}
            placeholder="Ex. Refonte site"
            className="nouvelle-projet-modal__input"
            autoComplete="off"
            autoFocus
          />
        </label>

        <div className="nouvelle-projet-modal__row2">
          <label className="nouvelle-projet-modal__field">
            <span className="nouvelle-projet-modal__label">Date début</span>
            <input
              type="date"
              value={dateDebut}
              min={PROJECT_DATE_MIN}
              max={PROJECT_DATE_MAX}
              onChange={(e) => onDateDebutChange(e.target.value)}
              className="nouvelle-projet-modal__input"
              aria-invalid={dateError.startsWith("Date de début") || undefined}
            />
          </label>
          <label className="nouvelle-projet-modal__field">
            <span className="nouvelle-projet-modal__label">Date fin</span>
            <input
              type="date"
              value={dateFin}
              min={dateDebut && isValidProjectDate(dateDebut) ? dateDebut : PROJECT_DATE_MIN}
              max={PROJECT_DATE_MAX}
              onChange={(e) => setDateFin(e.target.value)}
              className="nouvelle-projet-modal__input"
              aria-invalid={(dateError && !dateError.startsWith("Date de début")) || undefined}
            />
          </label>
        </div>
        {dateError ? (
          <p className="nouvelle-projet-modal__date-error" role="alert">{dateError}</p>
        ) : null}

        <div className="nouvelle-projet-modal__field nouvelle-projet-modal__field--statut">
          <span className="nouvelle-projet-modal__label">Statut</span>
          <div className="nouvelle-projet-modal__statut-row">
            {dateError ? (
              <span className="nouvelle-projet-modal__statut-hint">
                Corrigez les dates pour calculer le statut.
              </span>
            ) : (
              <>
                <StatusPill status={statut} tone={statusTone(statut)} />
                <span className="nouvelle-projet-modal__statut-hint">
                  Calculé automatiquement selon la date de début
                  {dateFin ? " et la date de fin" : ""}.
                </span>
              </>
            )}
          </div>
        </div>

        <div className="nouvelle-projet-modal__row2">
          <label className="nouvelle-projet-modal__field">
            <span className="nouvelle-projet-modal__label">Chef de projet</span>
            <select
              className="nouvelle-projet-modal__input crm-select"
              value={chefId}
              onChange={(e) => onChefChange(e.target.value)}
              disabled={loadingEmployes}
            >
              <option value="">
                {loadingEmployes ? "Chargement…" : "— Choisir un employé —"}
              </option>
              {employes.map((emp) => (
                <option key={emp.id} value={String(emp.id)}>
                  {employeLabel(emp)}
                </option>
              ))}
            </select>
          </label>

          <label className="nouvelle-projet-modal__field">
            <span className="nouvelle-projet-modal__label">Équipe projet</span>
            <select
              className="nouvelle-projet-modal__input crm-select"
              value={equipePick}
              onChange={(e) => addEquipeMember(e.target.value)}
              disabled={loadingEmployes || !equipeOptions.length}
            >
              <option value="">
                {loadingEmployes
                  ? "Chargement…"
                  : equipeOptions.length
                    ? "— Ajouter un membre —"
                    : "Aucun autre employé disponible"}
              </option>
              {equipeOptions.map((emp) => (
                <option key={emp.id} value={String(emp.id)}>
                  {employeLabel(emp)}
                </option>
              ))}
            </select>
          </label>
        </div>

        {equipeIds.length > 0 ? (
          <div className="nouvelle-projet-modal__section">
            <div className="nouvelle-projet-modal__chips">
              {equipeIds.map((id, i) => {
                const emp = employesById.get(String(id));
                const name = emp ? employeLabel(emp) : id;
                return (
                  <div key={id} className="nouvelle-projet-modal__chip">
                    <span
                      className="nouvelle-projet-modal__chip-avatar"
                      style={{ background: CHIP_COLORS[i % CHIP_COLORS.length] }}
                    >
                      {initialsFromName(name)}
                    </span>
                    <span
                      className="nouvelle-projet-modal__chip-name"
                      title={name}
                    >
                      {name}
                    </span>
                    <button
                      type="button"
                      className="nouvelle-projet-modal__chip-remove"
                      onClick={() => removeEquipeMember(id)}
                      aria-label={`Retirer ${name}`}
                    >
                      ×
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        ) : null}

        <div className="nouvelle-projet-modal__row2 nouvelle-projet-modal__row2--cover">
          <div className="nouvelle-projet-modal__field">
            <span className="nouvelle-projet-modal__label">Cover</span>
            <div className="nouvelle-projet-modal__cover">
              {coverUrl ? (
                <div
                  className="nouvelle-projet-modal__cover-preview"
                  style={{ backgroundImage: `url(${coverUrl})` }}
                  role="img"
                  aria-label={coverName || "Cover du projet"}
                />
              ) : (
                <div className="nouvelle-projet-modal__cover-empty">
                  Aucune image sélectionnée
                </div>
              )}
              <div className="nouvelle-projet-modal__cover-row">
                <input
                  ref={coverInputRef}
                  type="file"
                  accept="image/*"
                  className="sr-only"
                  onChange={onCoverChange}
                />
                <input
                  type="text"
                  readOnly
                  className="nouvelle-projet-modal__input nouvelle-projet-modal__cover-file"
                  value={coverName || ""}
                  placeholder="Aucune image sélectionnée"
                  onClick={() => coverInputRef.current?.click()}
                  aria-label="Fichier cover"
                />
                <button
                  type="button"
                  className="nouvelle-projet-modal__btn nouvelle-projet-modal__btn--cancel"
                  onClick={() => coverInputRef.current?.click()}
                >
                  Choisir une image
                </button>
                {coverUrl ? (
                  <button
                    type="button"
                    className="nouvelle-projet-modal__btn nouvelle-projet-modal__btn--ghost"
                    onClick={clearCover}
                  >
                    Retirer
                  </button>
                ) : null}
              </div>
            </div>
          </div>

          <label className="nouvelle-projet-modal__field nouvelle-projet-modal__field--grow">
            <span className="nouvelle-projet-modal__label">Description</span>
            <textarea
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Objectifs, périmètre…"
              className="nouvelle-projet-modal__textarea"
              rows={4}
            />
          </label>
        </div>

        {error ? (
          <p className="admin-feedback" style={{ color: "#ed3c14" }}>
            {error}
          </p>
        ) : null}

        <div className="nouvelle-projet-modal__footer">
          <button
            type="button"
            className="nouvelle-projet-modal__btn nouvelle-projet-modal__btn--cancel"
            onClick={onClose}
            disabled={saving}
          >
            Annuler
          </button>
          <button
            type="submit"
            className="nouvelle-projet-modal__btn nouvelle-projet-modal__btn--save"
            disabled={!nomProjet.trim() || saving || Boolean(dateError)}
          >
            {saving ? "Enregistrement…" : "Enregistrer"}
          </button>
        </div>
      </form>
    </SurfaceModal>
  );
}
