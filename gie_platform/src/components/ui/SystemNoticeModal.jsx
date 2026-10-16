import React from "react";
import SurfaceModal from "./SurfaceModal";

export default function SystemNoticeModal({ open, onClose, title = "Information", message = "", buttonLabel = "OK", ariaLabel }) {
  return (
    <SurfaceModal open={open} onClose={onClose} className="system-notice-modal" ariaLabel={ariaLabel}>
      <div className="system-notice-icon" aria-hidden>
        <svg width="56" height="56" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
          <circle cx="12" cy="12" r="10" stroke="#3B82F6" strokeWidth="1.5" />
          <path d="M12 8v4" stroke="#3B82F6" strokeWidth="1.5" strokeLinecap="round" />
          <path d="M12 16h.01" stroke="#3B82F6" strokeWidth="1.5" strokeLinecap="round" />
        </svg>
      </div>
      <h3 className="system-notice-title">{title}</h3>
      {message ? <p className="system-notice-message">{message}</p> : null}
      <div style={{ textAlign: "center", marginTop: 16 }}>
        <button type="button" className="product-success-btn" onClick={onClose}>
          {buttonLabel}
        </button>
      </div>
    </SurfaceModal>
  );
}
