import React from "react";
import "../../styles/ui-tokens.css";
import "../../styles/components.css";

/**
 * Composant Avatar réutilisable
 * 
 * @param {string} src - URL de l'image
 * @param {string} alt - Texte alternatif
 * @param {string} fallback - Texte à afficher si pas d'image (ex: Initiales)
 * @param {string} size - 'sm' | 'md' | 'lg' | 'xl'
 * @param {string} shape - 'circle' | 'rounded'
 */
const Avatar = ({
    src,
    alt = "Avatar",
    fallback = "?",
    size = "md",
    shape = "circle",
    className = "",
    jsx,
    ...props
}) => {
    const [hasError, setHasError] = React.useState(false);

    const sizePx = {
        sm: "32px",
        md: "40px",
        lg: "56px",
        xl: "80px"
    }[size] || "40px";

    const fontSize = {
        sm: "12px",
        md: "14px",
        lg: "18px",
        xl: "24px"
    }[size] || "14px";

    const borderRadius = shape === "circle" ? "50%" : "var(--radius-md)";

    return (
        <div
            className={`ui-avatar ui-avatar--${size} ${className}`}
            style={{
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                verticalAlign: 'middle',
                overflow: 'hidden',
                userSelect: 'none',
                width: sizePx,
                height: sizePx,
                borderRadius: borderRadius,
                background: 'var(--primary-100)',
                color: 'var(--primary-800)',
                flexShrink: 0
            }}
        >
            {src && !hasError ? (
                <img
                    src={src}
                    alt={alt}
                    style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                    onError={() => setHasError(true)}
                />
            ) : (
                <div
                    style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        width: '100%',
                        height: '100%',
                        fontWeight: 600,
                        fontSize: fontSize,
                        background: 'var(--primary-100)',
                        textTransform: 'uppercase'
                    }}
                >
                    {fallback}
                </div>
            )}
        </div>
    );
};

export default Avatar;
