import React, { useState, useRef } from "react";
import { Button, Input, Modal } from "../../ui";
import "../../../styles/profile-modal.css";

/**
 * Modal Profil Utilisateur refactorisé avec les composants UI modulaires
 */
export default function ProfileModal({ isOpen, onClose, user, onAvatarChange }) {
    const [avatarPreview, setAvatarPreview] = useState(() => localStorage.getItem('profileAvatar') || null);
    const [showSuccess, setShowSuccess] = useState(false);
    const [isEditing, setIsEditing] = useState(false);
    const [formData, setFormData] = useState({
        nom: user?.fullName?.split(" ")[0] || "",
        prenom: user?.fullName?.split(" ").slice(1).join(" ") || "",
        age: "",
        statut: user?.role || "",
        description: "",
    });
    const fileInputRef = useRef(null);

    const isAdmin = user?.role === 'admin';

    // Ouvrir le sélecteur de fichiers
    const handleAvatarClick = () => {
        if (isEditing && isAdmin) {
            fileInputRef.current?.click();
        }
    };

    // Quand un fichier est sélectionné
    const handleFileChange = (e) => {
        const file = e.target.files?.[0];
        if (!file) return;
        if (!file.type.startsWith("image/")) return;

        const reader = new FileReader();
        reader.onload = (event) => {
            setAvatarPreview(event.target.result);
        };
        reader.readAsDataURL(file);
    };

    // Mise à jour des champs
    const handleChange = (e) => {
        const { name, value } = e.target;
        setFormData((prev) => ({ ...prev, [name]: value }));
    };

    // Enregistrer
    const handleSave = () => {
        if (avatarPreview) {
            localStorage.setItem('profileAvatar', avatarPreview);
            onAvatarChange?.(avatarPreview);
        }
        console.log("Profil enregistré:", formData);
        setShowSuccess(true);
        setIsEditing(false);
    };

    const handleEditToggle = () => setIsEditing(true);

    const handleCloseModal = () => {
        setIsEditing(false);
        onClose();
    };

    const initials = user?.fullName?.[0]?.toUpperCase() || "A";
    const displayAvatar = avatarPreview || user?.avatarUrl;

    // Footer du modal
    const modalFooter = isAdmin && (
        <Button
            variant={isEditing ? "primary" : "outline"}
            onClick={isEditing ? handleSave : handleEditToggle}
            className="w-full"
        >
            {isEditing ? "Enregistrer les informations" : "Modifier les informations"}
        </Button>
    );

    return (
        <Modal
            isOpen={isOpen}
            onClose={handleCloseModal}
            title="Profil de l'utilisateur"
            footer={!showSuccess ? modalFooter : null}
            size="md"
        >
            {/* --- Notification de succès --- */}
            {showSuccess ? (
                <div style={{ textAlign: 'center', padding: '20px' }}>
                    <div style={{ display: 'flex', justifyContent: 'center', marginBottom: '16px' }}>
                        <svg width="48" height="48" viewBox="0 0 48 48" fill="none">
                            <path d="M14 25L21 32L34 18" stroke="#4DBBA0" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" />
                        </svg>
                    </div>
                    <h3 style={{ marginBottom: '24px', color: 'var(--gray-900)' }}>Modifié avec succès</h3>
                    <Button variant="primary" onClick={() => { setShowSuccess(false); handleCloseModal(); }}>
                        Fermer
                    </Button>
                </div>
            ) : (
                <div className="profile-modal-body-container">
                    <div className="profile-modal-grid">
                        {/* Colonne gauche : Avatar */}
                        <div
                            className={`profile-avatar-wrapper ${isEditing && isAdmin ? "editable" : ""}`}
                            onClick={handleAvatarClick}
                        >
                            <input
                                ref={fileInputRef}
                                type="file"
                                accept="image/*"
                                className="profile-avatar-input"
                                onChange={handleFileChange}
                                disabled={!isEditing}
                            />

                            {displayAvatar ? (
                                <img className="profile-avatar-img" src={displayAvatar} alt="Avatar" />
                            ) : (
                                <div className="profile-avatar-placeholder">{initials}</div>
                            )}

                            {isEditing && isAdmin && (
                                <div className="profile-avatar-overlay">
                                    <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                                        <path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z" />
                                        <circle cx="12" cy="13" r="4" />
                                    </svg>
                                    <span>Editer</span>
                                </div>
                            )}
                        </div>

                        {/* Colonne droite : Formulaire */}
                        <div className="profile-form-container">
                            <div className="profile-form-row-custom">
                                <Input
                                    label="Nom"
                                    name="nom"
                                    value={formData.nom}
                                    onChange={handleChange}
                                    disabled={!isEditing}
                                    placeholder="Nom"
                                />
                                <Input
                                    label="Prénom"
                                    name="prenom"
                                    value={formData.prenom}
                                    onChange={handleChange}
                                    disabled={!isEditing}
                                    placeholder="Prénom"
                                />
                            </div>

                            <div className="profile-form-row-custom">
                                <Input
                                    label="Age"
                                    name="age"
                                    value={formData.age}
                                    onChange={handleChange}
                                    disabled={!isEditing}
                                    placeholder="Votre âge"
                                />
                                <Input
                                    label="Statut"
                                    name="statut"
                                    value={formData.statut}
                                    onChange={handleChange}
                                    disabled={!isEditing}
                                    placeholder="Statut"
                                />
                            </div>

                            <Input
                                label="Description"
                                name="description"
                                value={formData.description}
                                onChange={handleChange}
                                disabled={!isEditing}
                                isTextArea={true}
                                placeholder="Décrivez-vous..."
                            />
                        </div>
                    </div>
                </div>
            )}
        </Modal>
    );
}
