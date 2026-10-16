import React from 'react';
import '../../../styles/dashboard.css';

const StatCard = ({ title, value, subtitle, Icon, trendIcon, trendValue, iconBgColor, onClick }) => {
    const Wrapper = onClick ? 'button' : 'div';
    return (
        <Wrapper
            type={onClick ? 'button' : undefined}
            onClick={onClick}
            className="stat-card"
        >
            <div className="stat-card-inner">
                {Icon && (
                    <div className="stat-icon" style={{ background: iconBgColor || '' }}>
                        <Icon />
                    </div>
                )}
                <div className="stat-content">
                    <h3>{title}</h3>
                    <div className="value">{value}</div>
                    <div className="stat-footer">
                        <div className="muted">{subtitle}</div>
                        {trendIcon && (
                            <div className="stat-arrow">
                                {trendIcon}
                            </div>
                        )}
                        {trendValue && <span className="trend-value">{trendValue}</span>}
                    </div>
                </div>
            </div>
        </Wrapper>
    );
};

export default StatCard;
